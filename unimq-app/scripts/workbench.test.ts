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
import { matchesFilter } from "../server/workbench/input.ts"
import { captureFile, recoverCapture } from "../components/live/capture-file.ts"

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
  assert.equal(
    (
      await request(path + "/connect", "POST", {
        password: "invalid-for-plaintext",
      })
    ).status,
    400
  )
  assert.equal((await request(path + "/history")).status, 200)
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
  assert.equal(
    (await request(path + "/export?format=csv")).headers.get("content-type"),
    "text/csv; charset=utf-8"
  )
  const backupResponse = await request(path + "/backup")
  assert.equal(backupResponse.status, 200)
  const backup = await backupResponse.json()
  assert.equal(backup.version, 1)
  assert.equal(backup.profile.name, "Updated")
  assert.equal(backup.profile.password, undefined)
  const clone = await request(path + "/duplicate", "POST")
  assert.equal(clone.status, 201)
  assert.notEqual((await clone.json()).clientId, backup.profile.clientId)
  const imported = await request("/profiles/import", "POST", backup)
  assert.equal(imported.status, 201)
  assert.notEqual((await imported.json()).clientId, backup.profile.clientId)
  assert.equal((await request(path + "/history?regex=\\d%2B")).status, 200)
  assert.equal((await request(path + "/history?regex=%5B")).status, 400)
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
  const retention = {
    maxCount: 1000,
    maxBytes: 1048576,
    perTopicCount: 50,
    perTopicBytes: 262144,
    maxAgeMs: 3600000,
  }
  assert.equal(
    (await request(path + "/retention", "PUT", retention)).status,
    200
  )
  assert.deepEqual(await (await request(path + "/retention")).json(), {
    mode: "persistent",
    ...retention,
  })

  assert.equal((await request(path, "DELETE")).status, 204)
  assert.equal((await request(path)).status, 404)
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

test("capture rotation keeps whole records and recovery preserves the intact prefix", async () => {
  const committed: string[] = []
  const decode = new TextDecoder()
  const encode = new TextEncoder()
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window")
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      async showDirectoryPicker() {
        return {
          async getFileHandle() {
            let contents = ""
            return {
              async createWritable() {
                return {
                  async write(bytes: Uint8Array) {
                    contents += decode.decode(bytes)
                  },
                  async close() {
                    committed.push(contents)
                  },
                  async abort() {
                    contents = ""
                  },
                }
              },
            }
          },
        }
      },
    },
  })
  try {
    const capture = await captureFile(5)
    await capture.write(encode.encode("1\n"))
    await capture.write(encode.encode("2\n"))
    await capture.write(encode.encode("3\n"))
    assert.deepEqual(committed, ["1\n2\n"])
    await assert.rejects(
      capture.write(encode.encode("12345\n")),
      /complete record/
    )
    assert.equal(await capture.finish(), "6 bytes saved in 2 files")
    assert.deepEqual(committed, ["1\n2\n", "3\n"])
  } finally {
    if (previousWindow)
      Object.defineProperty(globalThis, "window", previousWindow)
    else Reflect.deleteProperty(globalThis, "window")
  }
  const intact = '{"type":"message","topic":"t","base64":"YQ=="}\n'
  const recovered = await recoverCapture(new Blob([intact, "{"]))
  assert.equal(await recovered.content.text(), intact)
  assert.equal(recovered.records, 1)
  assert.equal(recovered.excluded, 1)
  assert.equal(recovered.hasEnd, false)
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
