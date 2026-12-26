import { spawnSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import {
  cpSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  renameSync, rmSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const host = { darwin: "macos", win32: "windows", linux: "linux" }[process.platform]
const targets = {
  macos: { builder: "UNIMQ_MACOS_BUILDER", packages: [["dmg", ".dmg"]] },
  linux: {
    builder: "UNIMQ_LINUX_BUILDER",
    packages: [["deb", ".deb"], ["appimage", ".AppImage"]],
  },
  windows: { builder: "UNIMQ_WINDOWS_BUILDER", packages: [["nsis", "-setup.exe"]] },
}

const workerOutput = ".unimq-installer-files"
const sources = [
  "app", "components", "hooks", "lib", "public", "server",
  "package.json", "package-lock.json", "tsconfig.json", "postcss.config.mjs",
  "desktop-renderer/.browserslistrc", "desktop-renderer/app",
  "desktop-renderer/next.config.ts", "desktop-renderer/postcss.config.mjs",
  "desktop-renderer/tsconfig.json", "native-core/Cargo.lock",
  "native-core/Cargo.toml", "native-core/src", "src-tauri/Cargo.lock",
  "src-tauri/Cargo.toml", "src-tauri/build.rs", "src-tauri/capabilities",
  "src-tauri/icons", "src-tauri/permissions", "src-tauri/src",
  "src-tauri/tauri.conf.json", "src-tauri/tauri.macos.conf.json",
  "src-tauri/tauri.linux.conf.json", "src-tauri/tauri.windows.conf.json",
  "scripts/desktop-all.mjs",
]

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, CI: "true" },
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${command} failed (${result.signal ?? result.status}).`)
  }
}

function npm(args) {
  if (process.platform === "win32") {
    run("cmd.exe", ["/d", "/c", "npm", ...args])
  } else {
    run("npm", args)
  }
}

function collect(platform, destination) {
  const version = JSON.parse(readFileSync(join(root, "src-tauri/tauri.conf.json"), "utf8")).version
  const bundle = join(root, "src-tauri", "target", "release", "bundle")
  mkdirSync(destination, { recursive: true })
  for (const [type, extension] of targets[platform].packages) {
    const directory = join(bundle, type)
    const files = readdirSync(directory, { withFileTypes: true }).filter((entry) =>
      entry.isFile() && entry.name.includes(`_${version}_`) && entry.name.endsWith(extension)
    )
    if (!files.length) throw new Error(`No ${extension} installer found in ${directory}.`)
    for (const file of files) cpSync(join(directory, file.name), join(destination, file.name))
  }
}

function packSources(scratch) {
  const source = join(scratch, "source")
  mkdirSync(source)
  for (const item of sources) {
    const destination = join(source, item)
    mkdirSync(join(destination, ".."), { recursive: true })
    cpSync(join(root, item), destination, {
      recursive: true,
      filter: (path) =>
        !lstatSync(path).isSymbolicLink() &&
        !/^(?:\.env.*|\.DS_Store|\.data|node_modules|target|\.next|\.git|\.vercel)$/i.test(basename(path)) &&
        !/\.(?:sqlite3?|db|pem|key|p12|pfx)$/i.test(basename(path)),
    })
  }
  const archive = join(scratch, "source.tar")
  run("tar", ["-cf", archive, "-C", source, "."])
  return archive
}

const sshOptions = ["-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes"]

function buildRemote(platform, builder, archive, destination) {
  const directory = `.unimq-build-${randomUUID()}`
  const ssh = (command) => run("ssh", [...sshOptions, builder, command])
  ssh(`mkdir ${directory}`)
  try {
    run("scp", [...sshOptions, archive, `${builder}:${directory}/source.tar`])
    ssh(`tar -xf ${directory}/source.tar -C ${directory}`)
    ssh(`node ${directory}/scripts/desktop-all.mjs --worker ${platform}`)
    run("scp", [...sshOptions, "-r", `${builder}:${directory}/${workerOutput}`, destination])
    const files = readdirSync(destination, { withFileTypes: true })
    for (const [, extension] of targets[platform].packages) {
      if (!files.some((file) => file.isFile() && file.name.endsWith(extension))) {
        throw new Error(`The ${platform} builder returned no ${extension} installer.`)
      }
    }
  } finally {
    try {
      ssh(`node -e "require('node:fs').rmSync(process.argv[1], { recursive: true, force: true })" ${directory}`)
    } catch {
      console.warn(`Temporary sources remain on the ${platform} builder at ${directory}.`)
    }
  }
}

function main(args) {
  if (!host) throw new Error(`Unsupported build host: ${process.platform}.`)
  if (args[0] === "--worker" && args.length === 2) {
    if (args[1] !== host) throw new Error(`Builder is ${host}, expected ${args[1]}.`)
    npm(["ci"])
    npm(["run", "build:desktop"])
    collect(host, join(root, workerOutput))
    return
  }

  const localOnly = args.length === 1 && args[0] === "--local"
  if (args.length && !localOnly) throw new Error("Usage: npm run desktop:all [-- --local]")

  const remote = localOnly ? [] : Object.keys(targets).filter((target) => target !== host)
  for (const platform of remote) {
    const variable = targets[platform].builder
    if (!/^(?:[a-zA-Z0-9._-]+@)?[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(process.env[variable] ?? "")) {
      throw new Error(`Set ${variable} to a trusted ${platform} SSH alias or user@host.`)
    }
  }

  const output = join(root, "desktop-dist")
  mkdirSync(output, { recursive: true })
  const staging = mkdtempSync(join(output, ".build-"))
  const scratch = mkdtempSync(join(tmpdir(), "unimq-source-"))
  try {
    const archive = remote.length ? packSources(scratch) : undefined
    console.log(`Building ${host} locally.`)
    npm(["run", "build:desktop"])
    collect(host, join(staging, host))
    for (const platform of remote) {
      console.log(`Building ${platform} on its native builder.`)
      buildRemote(platform, process.env[targets[platform].builder], archive, join(staging, platform))
    }
    const folder = join(output, `${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}`)
    renameSync(staging, folder)
    console.log(`Installers: ${folder}`)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
    rmSync(staging, { recursive: true, force: true })
  }
}

try {
  main(process.argv.slice(2))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
