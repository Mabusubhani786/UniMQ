import { parseBrokerEndpoint } from "../lib/broker-endpoint.ts"
import { formatJsonPayload } from "../lib/format-json-payload.ts"
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import app from "../server/api.ts"
import { initializeDatabase } from "../server/migrate.ts"
import { extractJson, extractJsonPath } from "../server/workbench/json-view.ts"
import {
  structuredPayload,
  comparePayloads,
} from "../server/workbench/structured-payload.ts"
import { passwordVault } from "../server/workbench/password-vault.ts"
import { matchesFilter } from "../server/workbench/input.ts"

test("topic preferences persist independently of appearance settings", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "unimq-preferences-test-"))
  const previous = process.env.UNIMQ_DB_PATH
  process.env.UNIMQ_DB_PATH = join(dir, "app.sqlite")
  t.after(() => {
    if (previous === undefined) delete process.env.UNIMQ_DB_PATH
    else process.env.UNIMQ_DB_PATH = previous
    rmSync(dir, { recursive: true, force: true })
  })
  initializeDatabase(process.env.UNIMQ_DB_PATH)

  const url = "http://127.0.0.1/api/settings"
  const read = async () => (await app.request(url)).json()
  const update = (input: unknown) =>
    app.request(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    })

  assert.deepEqual(await read(), {
    theme: "system",
    autoExpand: 2,
    topicOrder: "default",
  })
  assert.equal((await update({ theme: "dark" })).status, 200)
  const saved = await update({ autoExpand: 0, topicOrder: "messages" })
  assert.equal(saved.status, 200)
  assert.deepEqual(await saved.json(), {
    theme: "dark",
    autoExpand: 0,
    topicOrder: "messages",
  })
  assert.equal((await update({ autoExpand: "all" })).status, 200)
  assert.equal((await update({ theme: "light" })).status, 200)
  assert.equal(
    (await update({ autoExpand: 3, topicOrder: "topics" })).status,
    400
  )
  assert.equal((await update({ topicOrder: "unexpected" })).status, 400)
  assert.equal((await update({})).status, 400)
  assert.deepEqual(await read(), {
    theme: "light",
    autoExpand: "all",
    topicOrder: "messages",
  })
})

test("local profile operations persist revisions and reject cross-origin writes", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "unimq-workbench-test-"))
  const previous = process.env.UNIMQ_DB_PATH
  process.env.UNIMQ_DB_PATH = join(dir, "app.sqlite")
  t.after(() => {
    if (previous === undefined) delete process.env.UNIMQ_DB_PATH
    else process.env.UNIMQ_DB_PATH = previous
    rmSync(dir, { recursive: true, force: true })
  })
  initializeDatabase(process.env.UNIMQ_DB_PATH)

  const profile = {
    name: "Test",
    host: "127.0.0.1",
    port: 1883,
    transport: "tcp",
    protocol: "3.1.1",
  }
  function request(
    path: string,
    method = "GET",
    payload?: unknown,
    origin?: string
  ) {
    return app.request(`http://127.0.0.1/api${path}`, {
      method,
      body: JSON.stringify(payload),
      headers: {
        "Content-Type": "application/json",
        ...(origin ? { Origin: origin } : {}),
      },
    })
  }
  assert.equal(
    (await request("/profiles", "POST", profile, "https://example.com")).status,
    403
  )
  assert.deepEqual(await (await request("/profiles")).json(), { records: [] })

  const inserted = await request("/profiles", "POST", profile)
  assert.equal(inserted.status, 201)
  const { id, revision } = await inserted.json()
  assert.equal(revision, 1)
  const path = `/profiles/${id}`
  assert.equal(
    (await request(path, "PUT", { ...profile, name: "Updated", revision: 1 }))
      .status,
    200
  )
  assert.equal(
    (await request(path, "PUT", { ...profile, revision: 1 })).status,
    409
  )
  const saveConnect = (payload: unknown) =>
    request("/profiles/save-connect", "POST", payload)
  assert.equal(
    (
      await saveConnect({
        profile,
        credentials: {},
        target: { id, revision: 1 },
      })
    ).status,
    409
  )
  assert.equal(
    (await saveConnect({ profile: { ...profile, port: 0 }, credentials: {} }))
      .status,
    400
  )
  assert.equal((await (await request("/profiles")).json()).records.length, 1)

  const blocked = await saveConnect({
    profile: { ...profile, name: "Save even when connection fails" },
    credentials: {},
  })
  assert.equal(blocked.status, 201)
  const saved = await blocked.json()
  assert.notEqual(saved.profile.id, id)
  assert.equal(saved.profile.revision, 1)
  assert.equal(saved.connection.state, "disconnected")
  assert.match(saved.error, /unencrypted|plaintext/i)
  assert.equal((await request(`/profiles/${saved.profile.id}`)).status, 200)
  const savedPath = `/profiles/${saved.profile.id}`
  const approved = await request(savedPath, "PUT", {
    ...profile,
    revision: 1,
    allowPlaintext: true,
  })
  assert.equal(approved.status, 200)
  assert.equal((await (await request(savedPath)).json()).allowPlaintext, true)
  const changed = await request(savedPath, "PUT", {
    ...profile,
    revision: 2,
    port: profile.port + 1,
  })
  assert.equal(changed.status, 200)
  assert.equal((await changed.json()).allowPlaintext, false)
  assert.equal(
    (
      await request(path + "/connect", "POST", {
        password: "invalid-for-plaintext",
      })
    ).status,
    400
  )
  const shape = {
    type: "object",
    properties: { temperature: { type: "number" } },
    required: ["temperature"],
  }
  const schemaResponse = await request(path + "/schemas", "POST", {
    name: "Telemetry shape",
    schema: JSON.stringify(shape),
  })
  assert.equal(schemaResponse.status, 201)
  const schema = await schemaResponse.json()
  assert.deepEqual(
    (await (await request(path + "/schemas/" + schema.id)).json()).schema,
    shape
  )
  assert.equal(
    (
      await request(path + "/schemas", "POST", {
        name: "Unsupported",
        schema: '{"type":"string","format":"date"}',
      })
    ).status,
    400
  )
  assert.equal((await request(path + "/backup")).status, 404)
  const original = await (await request(path)).json()
  const clone = await request(path + "/duplicate", "POST")
  assert.equal(clone.status, 201)
  assert.notEqual((await clone.json()).clientId, original.clientId)
  const imported = await request("/profiles/import", "POST", {
    version: 1,
    profile: {
      name: "Imported fixture",
      host: "localhost",
      port: 1883,
      transport: "tcp",
      protocol: "3.1.1",
      clientId: original.clientId,
    },
  })
  assert.equal(imported.status, 201)
  assert.notEqual((await imported.json()).clientId, original.clientId)
  const workspace = await request("/workspaces", "POST", {
    name: "Factory lab",
    profiles: [id],
    activeProfile: id,
  })
  assert.equal(workspace.status, 201)
  const workspaceId = (await workspace.json()).id
  const open = await request(`/workspaces/${workspaceId}/open`, "POST")
  assert.equal(open.status, 200)
  assert.deepEqual(await open.json(), {
    id: workspaceId,
    name: "Factory lab",
    activeProfile: id,
  })
  assert.equal((await request("/workspaces/missing/open", "POST")).status, 404)
  assert.equal(
    (await (await request("/workspaces")).json()).active.activeProfile,
    id
  )
  assert.equal(
    (await (await request(path)).json()).connection.state,
    "disconnected"
  )
  assert.equal(
    (await request("/settings/shortcuts", "PUT", { palette: "Mod+Shift+J" }))
      .status,
    200
  )
  const preset = await request(path + "/subscription-presets", "POST", {
    name: "Telemetry",
    filters: [{ filter: "factory/+/temperature", qos: 1 }],
  })
  assert.equal(preset.status, 201)
  assert.equal(
    (await (await request(path + "/subscription-presets")).json()).records[0]
      .filters,
    1
  )
  assert.equal((await request(path + "/retention")).status, 404)

  const workspacePath = `/workspaces/${workspaceId}`
  assert.equal((await request(workspacePath, "DELETE")).status, 204)
  assert.deepEqual(await (await request("/workspaces")).json(), {
    records: [],
    active: null,
  })
  assert.equal((await request(workspacePath, "DELETE")).status, 404)
  assert.equal((await request(path)).status, 200)

  assert.equal((await request(path, "DELETE")).status, 204)
  assert.equal((await request(path)).status, 404)
})

test("Save keeps only a vault reference and drops it when the broker changes", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "unimq-password-test-"))
  const previous = process.env.UNIMQ_DB_PATH
  process.env.UNIMQ_DB_PATH = join(dir, "app.sqlite")
  t.after(() => {
    if (previous === undefined) delete process.env.UNIMQ_DB_PATH
    else process.env.UNIMQ_DB_PATH = previous
    rmSync(dir, { recursive: true, force: true })
  })
  initializeDatabase(process.env.UNIMQ_DB_PATH)
  const stored = new Map<string, string>()
  t.mock.method(
    passwordVault,
    "save",
    (handle: string, password: string) => void stored.set(handle, password)
  )
  t.mock.method(passwordVault, "remove", (handle: string) => {
    stored.delete(handle)
  })
  const config = {
    name: "Saved broker",
    host: "127.0.0.1",
    port: 1883,
    transport: "tcp",
    protocol: "3.1.1",
    username: "test-operator",
  }
  const password = "test-keychain-only-password"
  const write = (path: string, method: string, data: unknown) =>
    app.request(`http://127.0.0.1/api${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    })
  const saved = await write("/profiles", "POST", { ...config, password })
  assert.equal(saved.status, 201)
  const profile = await saved.json()
  assert.equal(profile.hasSavedPassword, true)
  assert.equal(JSON.stringify(profile).includes(password), false)
  assert.deepEqual([...stored.values()], [password])
  const path = `/profiles/${profile.id}`
  const renaming = await write(path, "PUT", {
    ...config,
    name: "New name",
    revision: 1,
  })
  assert.equal(renaming.status, 200)
  assert.equal((await renaming.json()).hasSavedPassword, true)
  const moved = await write(path, "PUT", { ...config, port: 1884, revision: 2 })
  assert.equal(moved.status, 200)
  assert.equal((await moved.json()).hasSavedPassword, false)
  assert.equal(stored.size, 0)
})

test("JSON Pointer extracts exact literals, recognizes empty keys, and rejects duplicate matches", () => {
  assert.equal(
    extractJson('{"":{"x/y":[false,9007199254740993]}}', "//x~1y/1"),
    "9007199254740993"
  )
  assert.equal(extractJson('{"value":false}', "/value"), "false")
  assert.throws(
    () => extractJson('{"value":1,"value":2}', "/value"),
    /duplicate/
  )
  assert.throws(() => extractJson('{"value":1}', "/value~2"), /JSON Pointer/)
})

test("JSONPath extracts exact literals and bounds the supported selectors", () => {
  const source =
    '{"items":[{"value":false},{"value":9007199254740993}],"odd key":{"0":null}}'
  assert.deepEqual(extractJsonPath(source, "$.items[*].value"), [
    "false",
    "9007199254740993",
  ])
  assert.deepEqual(extractJsonPath(source, '$["odd key"]["0"]'), ["null"])
  assert.deepEqual(extractJsonPath(source, '$["odd key"][0]'), [])
  assert.throws(() => extractJsonPath(source, "$..value"), /JSONPath/)
  assert.throws(
    () => extractJsonPath('{"value":1,"value":2}', "$.value"),
    /duplicate/
  )
  assert.throws(
    () => extractJsonPath(JSON.stringify(Array(257).fill(false)), "$[*]"),
    /256 matches/
  )
})

test("MQTT wildcard matching preserves empty levels and system-topic isolation", () => {
  assert.equal(matchesFilter("a", "a/#"), true)
  assert.equal(matchesFilter("a//b", "a/+/b"), true)
  assert.equal(matchesFilter("a/b", "a/+/b"), false)
  assert.equal(matchesFilter("$SYS/clients", "#"), false)
  assert.equal(matchesFilter("$SYS/clients", "$SYS/#"), true)
})

test("structured payload previews preserve literals and accept bounded data-only formats", () => {
  assert.equal(
    structuredPayload(Buffer.from('{"x":9007199254740993}'), "json").tree
      ?.children?.[0]?.text,
    "9007199254740993"
  )
  assert.equal(
    structuredPayload(Buffer.from("<sensor>42</sensor>"), "xml").tree
      ?.children?.[0]?.label,
    "sensor"
  )
  assert.equal(
    structuredPayload(Buffer.from("enabled: false"), "yaml").tree?.children?.[0]
      ?.text,
    "false"
  )
  assert.deepEqual(
    structuredPayload(Buffer.from('name,value\n"lab, one",42\n'), "csv").rows,
    [
      ["name", "value"],
      ["lab, one", "42"],
    ]
  )
  assert.throws(
    () => structuredPayload(Buffer.from("<!DOCTYPE sensor><sensor/>"), "xml"),
    /document types/
  )
  assert.throws(
    () =>
      structuredPayload(Buffer.from("a: &anchor hello\nb: *anchor"), "yaml"),
    /aliases/
  )
  assert.deepEqual(
    comparePayloads(Buffer.from([0, 1, 255]), Buffer.from([0, 2, 255])),
    {
      equal: false,
      start: 1,
      left: { bytes: 3, changed: 1, sampleHex: "01" },
      right: { bytes: 3, changed: 1, sampleHex: "02" },
    }
  )
})

test("structured JSON previews preserve exact values and duplicate keys", () => {
  const source = '{"value":9007199254740993,"nested":[{},[]],"value":"a,b\\"c"}'
  const formatted = formatJsonPayload(source)
  assert.equal(
    formatted,
    [
      "{",
      '  "value": 9007199254740993,',
      '  "nested": [',
      "    {},",
      "    []",
      "  ],",
      '  "value": "a,b\\"c"',
      "}",
    ].join("\n")
  )
})

test("broker URLs provide transport defaults and keep credentials out of the endpoint", () => {
  assert.deepEqual(parseBrokerEndpoint("mqtts://[::1]"), {
    host: "::1",
    port: 8883,
    transport: "tls",
    websocketPath: undefined,
  })
  assert.deepEqual(parseBrokerEndpoint("ws://broker.example.com:9001/path"), {
    host: "broker.example.com",
    port: 9001,
    transport: "ws",
    websocketPath: "/path",
  })
  assert.equal(parseBrokerEndpoint("wss://broker.example.com").port, 443)
  assert.equal(parseBrokerEndpoint("mqtt://broker.example.com").port, 1883)
  for (const url of [
    "http://broker.example.com",
    "mqtt://user:password@example.com",
    "mqtt://example.com/path",
    "wss://example.com/path?password=example",
    "mqtt://example.com:0",
  ]) {
    assert.throws(() => parseBrokerEndpoint(url))
  }
})
