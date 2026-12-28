use std::{
    fs::{self, File, OpenOptions},
    io::{BufRead, BufReader, Write},
    net::TcpListener,
    process::{Child, Command, Stdio},
    sync::{Mutex, mpsc},
    thread,
    time::Duration,
};
use tauri::{App, AppHandle, Manager, WebviewWindow};

struct LocalServer(Mutex<Child>);

impl LocalServer {
    fn stop(&self) {
        if let Ok(mut child) = self.0.lock() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

impl Drop for LocalServer {
    fn drop(&mut self) {
        self.stop();
    }
}

pub fn start(app: &App) -> Result<(), Box<dyn std::error::Error>> {
    let window = app
        .get_webview_window("main")
        .ok_or("The main UniMQ window could not be found")?;
    let executable = std::env::current_exe()?.with_file_name(if cfg!(windows) {
        "unimq-node.exe"
    } else {
        "unimq-node"
    });
    let server = app.path().resource_dir()?.join("server");
    let data = app.path().app_local_data_dir()?;
    let mut data_dir = fs::DirBuilder::new();
    data_dir.recursive(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        data_dir.mode(0o700);
    }
    data_dir.create(&data)?;
    let log_path = data.join("desktop-server.log");
    File::create(&log_path)?;
    let mut log = OpenOptions::new().append(true).open(log_path)?;
    let stderr = log.try_clone()?;

    // Reuse the origin so WebView preferences survive a restart.
    let port_file = data.join("desktop-port");
    let previous_port = fs::read_to_string(&port_file)
        .ok()
        .and_then(|value| value.trim().parse::<u16>().ok())
        .unwrap_or(0);
    let listener = TcpListener::bind(("127.0.0.1", previous_port))
        .or_else(|_| TcpListener::bind(("127.0.0.1", 0)))?;
    let port = listener.local_addr()?.port();
    let mut command = Command::new(executable);
    command
        .arg(server.join("desktop-server.mjs"))
        .current_dir(&server)
        .env("HOSTNAME", "127.0.0.1")
        .env("PORT", port.to_string())
        .env("UNIMQ_DB_PATH", data.join("unimq.sqlite"))
        .env("UNIMQ_DESKTOP_SERVER", "1")
        .env("NEXT_TELEMETRY_DISABLED", "1")
        .env_remove("NODE_OPTIONS")
        .env_remove("NODE_PATH")
        .env_remove("VERCEL")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::from(stderr));
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    drop(listener);
    let mut child = command.spawn()?;
    let stdout = child.stdout.take().expect("Node stdout is piped");
    app.manage(LocalServer(Mutex::new(child)));

    let (ready, startup) = mpsc::channel();
    thread::spawn(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            let _ = writeln!(log, "{line}");
            if line == "UniMQ desktop server initialized" {
                let _ = ready.send(());
            }
        }
    });

    let app = app.handle().clone();
    thread::spawn(move || {
        if startup.recv_timeout(Duration::from_secs(45)).is_ok() {
            let _ = fs::write(port_file, port.to_string());
            let url = format!("http://127.0.0.1:{port}/connections")
                .parse()
                .expect("loopback URL is valid");
            if window.navigate(url).is_ok() {
                return;
            }
        }
        stop(&app);
        show_startup_error(&window);
    });
    Ok(())
}

fn show_startup_error(window: &WebviewWindow) {
    let _ = window.eval(
        "const status = document.getElementById('status');+         if (status) status.textContent = 'UniMQ could not start. See desktop-server.log in the app data folder.';",
    );
}

pub fn stop(app: &AppHandle) {
    if let Some(server) = app.try_state::<LocalServer>() {
        server.stop();
    }
}
