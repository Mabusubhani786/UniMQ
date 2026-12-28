import { execFileSync, spawnSync } from "node:child_process"
import { resolve } from "node:path"

const [command, ...args] = process.argv.slice(2)
const cliArgs = command ? [command, ...args] : []
if (command === "build" || command === "bundle") {
  const bundleIndex = args.findIndex(arg => /^(--bundles|-b)(=|$)/.test(arg))
  if (bundleIndex !== -1) {
    const inlineBundles = args[bundleIndex].split("=")[1]
    const remaining = args.slice(bundleIndex + 1)
    const nextFlag = remaining.findIndex(arg => arg.startsWith("-"))
    const bundles = (inlineBundles ?? remaining.slice(
      0, nextFlag === -1 ? undefined : nextFlag
    ).join(",")).split(",")
    if (process.platform !== "linux" &&
      bundles.some(bundle => ["appimage", "deb", "rpm"].includes(bundle))) {
      console.error("Linux installers must be built inside a Linux machine or VM. Open its terminal, confirm uname -s prints Linux, and run this command from its unimq-app directory.")
      process.exit(1)
    }
    if (process.platform !== "win32" &&
      bundles.some(bundle => ["msi", "nsis"].includes(bundle))) {
      console.error("Windows installers must be built inside a Windows machine or VM. Run this command from its unimq-app directory.")
      process.exit(1)
    }
  }
  cliArgs.splice(1, 0, "--config", "src-tauri/tauri.release.conf.json")
}

if (command === "build") {
  const host = execFileSync("rustc", ["--print", "host-tuple"], { encoding: "utf8" }).trim()
  const targetOption = args.findIndex(arg => arg === "--target" || arg === "-t")
  const target = (targetOption === -1
    ? args.find(arg => arg.startsWith("--target="))?.split("=")[1]
    : args[targetOption + 1]) ?? process.env.CARGO_BUILD_TARGET
  if (target && target !== host)
    throw new Error("Build on a native runner for each OS and CPU. The bundled Node.js runtime and SQLite binding are platform-specific.")
}

const result = spawnSync(process.execPath, [
  resolve("node_modules/@tauri-apps/cli/tauri.js"),
  ...cliArgs,
], { stdio: "inherit" })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
