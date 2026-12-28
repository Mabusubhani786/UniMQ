import { execFileSync } from "node:child_process"
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, realpathSync, rmSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join, relative, resolve } from "node:path"

const [nodeMajor, nodeMinor] = process.versions.node.split(".").map(Number)
if (process.platform === "darwin" && (nodeMajor !== 22 || nodeMinor < 18))
  throw new Error("For a Monterey-compatible installer, use Node.js 22.18 or newer in the 22.x series and run this command again.")

const target = execFileSync("rustc", ["--print", "host-tuple"], { encoding: "utf8" }).trim()
const rustArchitecture = { arm64: "aarch64", x64: "x86_64" }[process.arch]
if (!rustArchitecture || !target.startsWith(`${rustArchitecture}-`))
  throw new Error("Use Node.js and Rust for the same desktop architecture.")

const nodeDir = dirname(process.execPath)
const license = [
  process.env.UNIMQ_NODE_LICENSE,
  join(nodeDir, "LICENSE"),
  join(nodeDir, "LICENSE.txt"),
  join(nodeDir, "..", "LICENSE"),
].find(path => path && existsSync(path))
if (!license)
  throw new Error("Set UNIMQ_NODE_LICENSE to the license file from your Node.js distribution.")

execFileSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
  env: { ...process.env, UNIMQ_DESKTOP_BUILD: "1" },
  stdio: "inherit",
})

const server = ".desktop/server"
const standalone = resolve(".next/standalone")
const serverEntries = ["server.js", "package.json", "node_modules", ".next"]
rmSync(".desktop", { recursive: true, force: true })
mkdirSync(server, { recursive: true })
// Tauri bundles regular files, so materialize Next.js's native module aliases.
const aliases = new Set(readdirSync(standalone, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isSymbolicLink() && serverEntries.includes(relative(
    standalone, join(entry.parentPath, entry.name)
  ).split(/[\\/]/)[0]))
  .map(entry => join(entry.parentPath, entry.name)))
for (const entry of serverEntries)
  cpSync(join(standalone, entry), join(server, entry), {
    recursive: true,
    filter: source => !aliases.has(source),
  })
for (const alias of aliases) {
  const destination = join(server, relative(standalone, alias))
  mkdirSync(dirname(destination), { recursive: true })
  cpSync(realpathSync(alias), destination, { recursive: true })
}
cpSync(".next/static", join(server, ".next/static"), { recursive: true })
cpSync("public", join(server, "public"), { recursive: true })
mkdirSync(join(server, "app/database"), { recursive: true })
copyFileSync("app/database/UniMQ_Schema_v1.0.sql", join(server, "app/database/UniMQ_Schema_v1.0.sql"))
copyFileSync("scripts/desktop-server.mjs", join(server, "desktop-server.mjs"))
copyFileSync(license, join(server, "NODE-LICENSE.txt"))

const require = createRequire(resolve(server, "desktop-server.mjs"))
const SQLite = require(resolve(server, "node_modules/better-sqlite3"))
new SQLite(":memory:").close()
require(resolve(server, "node_modules/@napi-rs/keyring"))

const binary = join(".desktop", `unimq-node-${target}${process.platform === "win32" ? ".exe" : ""}`)
copyFileSync(process.execPath, binary)
if (process.platform !== "win32") chmodSync(binary, 0o755)
