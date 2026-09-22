const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const { connectMqtt, disconnectMqtt, subscribeMqtt, unsubscribeMqtt, publishMqtt, getState, onEvent } = require("./mqtt/mqtt-client");
let mainWindow = null;
let unsubscribeEvent = null;
function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, "preload.cjs"),
        },
    });
    const isDev = process.argv.includes("--dev");
    if (isDev) {
        mainWindow.loadURL("http://localhost:3000");
    }
    else {
        mainWindow.loadFile(path.join(__dirname, "../out/index.html"));
    }
}
app.on("ready", createWindow);
app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
        disconnectMqtt();
        app.quit();
    }
});
app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0)
        createWindow();
});
ipcMain.handle("mqtt:connect", async (_event, config) => {
    const result = connectMqtt(config);
    if (result.success) {
        unsubscribeEvent = onEvent((event) => {
            mainWindow?.webContents.send("mqtt:event", event);
        });
    }
    return result;
});
ipcMain.handle("mqtt:disconnect", async () => {
    disconnectMqtt();
    if (unsubscribeEvent) {
        unsubscribeEvent();
        unsubscribeEvent = null;
    }
    return { success: true };
});
ipcMain.handle("mqtt:subscribe", async (_event, topic) => {
    return subscribeMqtt(topic);
});
ipcMain.handle("mqtt:unsubscribe", async (_event, topic) => {
    return unsubscribeMqtt(topic);
});
ipcMain.handle("mqtt:publish", async (_event, topic, payload, qos, retain) => {
    return publishMqtt(topic, payload, qos, retain);
});
ipcMain.handle("mqtt:getState", async () => {
    return getState();
});
