import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { Aedes } from "aedes"
import { connectAsync } from "mqtt"
import app from "../server/api.ts"
import { initializeDatabase } from "../server/migrate.ts"
import { passwordVault } from "../server/workbench/password-vault.ts"
import { withDatabase } from "../server/workbench/profiles.ts"

test(
  "broker E2E saves the selected target, isolates live topics, and publishes messages",
  { timeout: 45000 },
  async (t) => {
    const external = process.env.UNIMQ_TEST_BROKER_PORT
    const protocol = process.env.UNIMQ_TEST_BROKER_PROTOCOL ?? "3.1.1"
    assert(protocol === "3.1.1" || protocol === "5.0")
    const caFile = process.env.UNIMQ_TEST_CA_FILE
    const clientCert = process.env.UNIMQ_TEST_CLIENT_CERT_FILE
    const clientKey = process.env.UNIMQ_TEST_CLIENT_KEY_FILE
    assert(
      Boolean(clientCert) === Boolean(clientKey),
      "Supply the client certificate and key together"
    )
    if (caFile || clientCert || protocol === "5.0")
      assert(external, "Configure a compatible external loopback broker")
    const caBundle = caFile && readFileSync(caFile, "utf8")
    const cert = clientCert && readFileSync(clientCert, "utf8")
    const key = clientKey && readFileSync(clientKey, "utf8")
    let port = Number(external)
    if (external === undefined) {
      const instance = await Aedes.createBroker()
      instance.authenticate = (client, username, password, done) => {
        done(
          null,
          !client.id.startsWith("unimq-") ||
            (username === "fixture-operator" &&
              password?.toString() === "fixture-password")
        )
      }
      const server = createServer(instance.handle)
      t.after(async () => {
        await new Promise<void>((resolve) => instance.close(resolve))
        if (server.listening)
          await new Promise<void>((resolve) => server.close(() => resolve()))
      })
      server.listen(0, "127.0.0.1")
      await once(server, "listening")
      const address = server.address()
      assert(address && typeof address !== "string")
      port = address.port
    }
    assert(
      Number.isInteger(port) && port > 0 && port <= 65535,
      "Set UNIMQ_TEST_BROKER_PORT to a disposable loopback MQTT broker"
    )
    const directory = mkdtempSync(join(tmpdir(), "unimq-broker-test-"))
    const previous = process.env.UNIMQ_DB_PATH
    process.env.UNIMQ_DB_PATH = join(directory, "app.sqlite")
    const profiles: string[] = []
    const namespace = `unimq-e2e/${randomUUID()}`
    const topic = `${namespace}/data//Sample`
    const emitted = Buffer.from([0, 255, 10, 34])
    const request = (path: string, method = "GET", payload?: unknown) =>
      app.request(`http://127.0.0.1/api${path}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      })
    async function json(
      path: string,
      status: number,
      method?: string,
      payload?: unknown
    ) {
      const response = await request(path, method, payload)
      const value = await response.json()
      assert.equal(response.status, status, JSON.stringify(value))
      return value
    }
    try {
      initializeDatabase(process.env.UNIMQ_DB_PATH)
      const peer = await connectAsync(
        `${caBundle ? "mqtts" : "mqtt"}://127.0.0.1:${port}`,
        {
          protocolVersion: protocol === "5.0" ? 5 : 4,
          ca: caBundle,
          cert,
          key,
          reconnectPeriod: 0,
          connectTimeout: 5000,
        }
      )
      try {
        const profile = {
          name: "A",
          host: "127.0.0.1",
          transport: caBundle ? "tls" : "tcp",
          protocol,
          caBundle,
          port,
          username: external === undefined ? "fixture-operator" : undefined,
        }
        for (const name of ["A", "B"]) {
          const result = await json("/profiles/save-connect", 201, "POST", {
            profile: { ...profile, name },
            rememberPassword: false,
            credentials: caBundle
              ? { cert, key }
              : {
                  allowPlaintext: true,
                  password:
                    external === undefined ? "fixture-password" : undefined,
                },
          })
          profiles.push(`/profiles/${result.profile.id}`)
          assert.equal(result.error, null)
          assert.equal(result.profile.revision, 1)
          assert.equal(result.profile.hasSavedPassword, false)
          assert.equal(result.connection.state, "connected")
        }
        if (caBundle) {
          const invalid = await json("/profiles/save-connect", 201, "POST", {
            profile: {
              ...profile,
              name: "Untrusted broker",
              caBundle: undefined,
            },
            credentials: { cert, key },
          })
          profiles.push(`/profiles/${invalid.profile.id}`)
          assert(invalid.error)
          assert.notEqual(invalid.connection.state, "connected")
        }
        const [a, b] = profiles
        assert(a && b)
        assert.notEqual(a, b)
        const subscription = await json(`${b}/subscriptions`, 201, "POST", {
          filter: `${namespace}/data/#`,
          qos: 1,
        })
        assert.equal(subscription.records[0].state, "active")
        assert.equal(subscription.records[0].grantedQos, 1)
        await peer.subscribeAsync(topic, { qos: 1 })
        const independentlyReceived: Buffer[] = []
        peer.on("message", (receivedTopic, payload) => {
          if (receivedTopic === topic) independentlyReceived.push(payload)
        })
        const publication = {
          requestId: randomUUID(),
          topic,
          qos: 1,
          retain: false,
          payload: emitted.toString("base64"),
          encoding: "base64",
        }
        const updates = await request(`${b}/live/events`)
        assert.equal(updates.status, 200)
        assert.match(
          updates.headers.get("content-type") ?? "",
          /^text\/event-stream/
        )
        const reader = updates.body?.getReader()
        assert(reader)
        t.after(() => reader.cancel())
        const decoder = new TextDecoder()
        const readUpdate = async () => {
          const event = await reader.read()
          assert.equal(event.done, false)
          return JSON.parse(decoder.decode(event.value).slice("data: ".length))
        }
        assert.deepEqual((await readUpdate()).topics, [])
        const next = readUpdate()
        assert.equal(await Promise.race([next, delay(400, "idle")]), "idle")
        const first = await json(`${b}/publishes`, 202, "POST", publication)
        assert.equal(first.state, "acknowledged")
        assert.deepEqual(
          await json(`${b}/publishes`, 202, "POST", publication),
          first
        )
        for (let i = 0; i < 100 && !independentlyReceived.length; i++)
          await delay(20)
        assert.deepEqual(independentlyReceived, [emitted])
        const liveTopics = await next
        await reader.cancel()
        const received = liveTopics.topics.find(
          (row: { topic: string }) => row.topic === topic
        )
        assert(received)
        const inspected = await json(`${b}/live?selected=${received.id}`, 200)
        assert.deepEqual(
          Buffer.from(inspected.selected.payload.base64, "base64"),
          emitted
        )
        const xmlTopic = `${namespace}/data/xml`
        const xmlPayload = "<reading>23</reading>"
        const xml = await json(`${b}/publishes`, 202, "POST", {
          requestId: randomUUID(),
          topic: xmlTopic,
          qos: 2,
          retain: true,
          payload: xmlPayload,
          encoding: "xml",
        })
        assert.equal(xml.state, "acknowledged")
        let xmlObservation
        for (let i = 0; i < 50 && !xmlObservation; i++) {
          const snapshot = await json(`${b}/live`, 200)
          xmlObservation = snapshot.topics.find(
            (row: { topic: string }) => row.topic === xmlTopic
          )
          if (!xmlObservation) await delay(20)
        }
        assert.ok(xmlObservation)
        const inspectedXml = await json(
          `${b}/live?selected=${xmlObservation.id}`,
          200
        )
        assert.equal(inspectedXml.selected.payload.text, xmlPayload)
        const retainedXml = once(peer, "message")
        await peer.subscribeAsync(xmlTopic, { qos: 2 })
        const [retainedTopic, retainedPayload, retainedPacket] =
          await retainedXml
        assert.equal(retainedTopic, xmlTopic)
        assert.equal(retainedPayload.toString(), xmlPayload)
        assert.equal(retainedPacket.retain, true)
        await peer.unsubscribeAsync(xmlTopic)
        await peer.publishAsync(xmlTopic, "", { qos: 2, retain: true })
        assert.deepEqual((await json(`${a}/live`, 200)).topics, [])
        for (const retired of [
          `${b}/history`,
          `${b}/searches`,
          `${b}/retention`,
          `${b}/export`,
          `${b}/stream`,
          `${b}/live/stream`,
          "/diagnostics",
          "/diagnostics/report",
        ])
          assert.equal((await request(retired)).status, 404, retired)
        withDatabase((db) => {
          for (const table of ["message_observations", "diagnostic_events"]) {
            assert.equal(
              db
                .prepare<[], { total: number }>(
                  `SELECT COUNT(*) AS total FROM ${table}`
                )
                .get()?.total,
              0
            )
          }
        }, true)
        const profileId = b.slice("/profiles/".length)
        const workspace = await json("/workspaces", 201, "POST", {
          name: "Restart fixture",
          profiles: [profileId],
          activeProfile: profileId,
        })
        await json(`/workspaces/${workspace.id}/open`, 200, "POST")
        const freshProcess = execFileSync(
          process.execPath,
          [
            "--input-type=module",
            "-e",
            `
          import app from ${JSON.stringify(new URL("../server/api.ts", import.meta.url).href)};
          const request = async path => (await app.request('http://127.0.0.1/api' + path)).json();
          const [workspaces, profile, live] = await Promise.all([
            request('/workspaces'), request(${JSON.stringify(b)}), request(${JSON.stringify(`${b}/live`)}),
          ]);
          process.stdout.write(JSON.stringify([workspaces.active.id, profile.connection.state, live.topics.length]));
        `,
          ],
          { encoding: "utf8", timeout: 10000 }
        )
        assert.deepEqual(JSON.parse(freshProcess), [
          workspace.id,
          "disconnected",
          0,
        ])
        for (const feature of ["/embedded-broker", "/routing", "/scheduler"])
          assert.equal((await request(feature)).status, 404)
        if (external === undefined) {
          const settings = await json("/workspaces", 201, "POST", {
            name: "Connections only",
            profiles: [],
          })
          const input = {
            workspaceId: settings.id,
            profile: { ...profile, name: "Scoped broker", host: "localhost" },
            credentials: { allowPlaintext: true },
          }
          const rejected = await json(
            "/profiles/save-connect",
            201,
            "POST",
            input
          )
          const path = `/profiles/${rejected.profile.id}`
          profiles.push(path)
          assert.match(rejected.error, /broker rejected authentication/i)
          const secrets = new Map<string, string>()
          t.mock.method(
            passwordVault,
            "save",
            (handle: string, password: string) =>
              void secrets.set(handle, password)
          )
          t.mock.method(passwordVault, "read", (handle: string) => {
            const password = secrets.get(handle)
            assert(password)
            return password
          })
          t.mock.method(passwordVault, "remove", (handle: string) => {
            secrets.delete(handle)
          })
          const connected = await json("/profiles/save-connect", 200, "POST", {
            ...input,
            target: {
              id: rejected.profile.id,
              revision: rejected.profile.revision,
            },
            credentials: { allowPlaintext: true, password: "fixture-password" },
          })
          assert.equal(connected.profile.id, rejected.profile.id)
          assert.equal(connected.connection.state, "connected")
          assert.equal(connected.connection.generationId, null)
          assert.deepEqual(
            (await json(`/workspaces/${settings.id}`, 200)).profiles,
            [connected.profile.id]
          )
          assert.equal(connected.profile.hasSavedPassword, true)
          assert.equal(
            JSON.stringify(connected).includes("fixture-password"),
            false
          )
          await json(`${path}/connection`, 200, "DELETE")
          assert.equal(connected.profile.allowPlaintext, true)
          const reopened = await json(`${path}/connect`, 200, "POST", {})
          assert.equal(reopened.state, "connected")
          await json(`${path}/connection`, 200, "DELETE")
          const candidate = await json(`${path}/connect`, 200, "POST", {
            allowPlaintext: true,
            password: "fixture-password",
          })
          assert.equal(candidate.state, "connected")
          const savedAgain = await json(path, 200)
          assert.equal(savedAgain.hasSavedPassword, true)
          assert.equal(savedAgain.allowPlaintext, true)
          assert.equal(savedAgain.revision, connected.profile.revision + 1)
          assert.equal(
            JSON.stringify(savedAgain).includes("fixture-password"),
            false
          )
          await json(`${path}/connection`, 200, "DELETE")
          assert.equal(
            (
              await json(`${path}/connect`, 200, "POST", {
                allowPlaintext: true,
              })
            ).state,
            "connected"
          )
          const liveFilter = `${namespace}/workspace/#`
          const liveTopic = `${namespace}/workspace/value`
          const retained = '{"value":9007199254740993}'
          await peer.publishAsync(liveTopic, retained, { qos: 1, retain: true })
          assert.equal(
            (await request(`${path}/live/start`, "POST")).status,
            204
          )
          assert.equal(
            (await request(`${path}/live/start`, "POST")).status,
            204
          )
          assert.equal(
            (
              await request(`${path}/live`, "POST", {
                filter: liveFilter,
                action: "subscribe",
              })
            ).status,
            204
          )
          let live = await json(`${path}/live`, 200)
          const normalTopic = (row: { topic: string }) =>
            row.topic === liveTopic
          const systemTopic = (row: { topic: string }) =>
            row.topic.startsWith("$SYS/")
          for (let attempt = 0; attempt < 50; attempt++) {
            if (
              live.topics.some(normalTopic) &&
              (external || live.topics.some(systemTopic))
            )
              break
            await delay(20)
            live = await json(`${path}/live`, 200)
          }
          assert.deepEqual(live.filters, ["#", "$SYS/#", liveFilter])
          if (!external) assert.ok(live.topics.some(systemTopic))
          const topicId = live.topics.find(normalTopic)?.id
          assert.ok(topicId)
          const selected = await json(`${path}/live?selected=${topicId}`, 200)
          assert.equal(selected.selected.payload.text, retained)
          assert.equal(selected.selected.retained, true)
          assert.equal(selected.selected.previousPayload, null)
          assert.equal(
            (
              await request(`${path}/live`, "POST", {
                filter: liveFilter,
                action: "unsubscribe",
              })
            ).status,
            204
          )
          const beforeBurst = await json(`${path}/live`, 200)
          assert.deepEqual(beforeBurst.filters, ["#", "$SYS/#"])
          await peer.publishAsync(liveTopic, "updated", { qos: 1 })
          for (let attempt = 0; attempt < 50; attempt++) {
            live = await json(`${path}/live?selected=${topicId}`, 200)
            if (live.selected?.payload.text === "updated") break
            await delay(20)
          }
          assert.equal(
            live.topics.filter(
              (row: { topic: string }) => row.topic === liveTopic
            ).length,
            1
          )
          assert.equal(live.selected.payload.text, "updated")
          assert.equal(live.topics.find(normalTopic)?.summary, "updated")
          const sequenceBeforeBurst = live.sequence
          const generationBeforeBurst = live.generationId
          const liveUrl = `${path}/live?selected=${live.selected.id}`
          const pausedUrl = `${liveUrl}&bufferAfter=${sequenceBeforeBurst}`
          const pausedBeforeBurst = await json(pausedUrl, 200)
          assert.ok(pausedBeforeBurst.bufferUsage > 0)
          assert.deepEqual(pausedBeforeBurst.pausedBuffer, {
            after: sequenceBeforeBurst,
            percent: 0,
          })
          const exportPath = `${path}/live/exports/${randomUUID()}`
          const capture = await request(exportPath, "POST")
          assert.equal(capture.status, 200)
          const captured = capture.json()
          for (let index = 0; index < 54; index++)
            await peer.publishAsync(liveTopic, `{"value":${index}}`, { qos: 1 })
          const otherTopic = `${namespace}/workspace/other`
          await peer.publishAsync(otherTopic, emitted, { qos: 1 })
          for (let attempt = 0; attempt < 50; attempt++) {
            live = await json(liveUrl, 200)
            if (
              live.selected.payload.text === '{"value":53}' &&
              live.topics.some(
                (record: { topic: string }) => record.topic === otherTopic
              )
            )
              break
            await delay(20)
          }
          assert.deepEqual(
            live.selected.recent.map(
              ({ summary }: { summary: string }) => summary
            ),
            Array.from({ length: 50 }, (_, index) => `{"value":${53 - index}}`)
          )
          assert.equal(live.topics.find(normalTopic)?.summary, '{"value":53}')
          assert.deepEqual(live.selected.previousPayload, {
            text: '{"value":52}',
            json: '{"value":52}',
          })
          assert.equal(live.generationId, generationBeforeBurst)
          assert.equal(live.sequence - sequenceBeforeBurst, 55)
          assert.ok(live.bufferUsage > 0 && live.bufferUsage <= 100)
          const pausedAfterBurst = await json(pausedUrl, 200)
          assert.equal(pausedAfterBurst.pausedBuffer.after, sequenceBeforeBurst)
          assert.ok(pausedAfterBurst.pausedBuffer.percent > 0)
          assert.ok(
            pausedAfterBurst.pausedBuffer.percent <=
              pausedAfterBurst.bufferUsage
          )
          assert.equal(live.selected.recent.at(-1).summary, '{"value":4}')
          const earlier = await json(
            `${liveUrl}&message=${live.selected.recent.at(-1).sequence}`,
            200
          )
          assert.equal(earlier.selected.tree.children[0].text, "4")
          assert.equal(earlier.selected.live.tree.children[0].text, "53")
          assert.deepEqual(
            earlier.selected.previousPayload,
            live.selected.previousPayload
          )
          assert.equal((await request(exportPath, "DELETE")).status, 204)
          const records = await captured
          assert.equal(records.length, 55)
          assert.equal(records.at(-1).topic, otherTopic)
          assert.deepEqual(
            Buffer.from(records.at(-1).payload.data, "base64"),
            emitted
          )
          const largeJson = `{"padding":"${"x".repeat(96 * 1024)}","end":{"value":1.0}}`
          await peer.publishAsync(liveTopic, largeJson, { qos: 1 })
          for (let attempt = 0; attempt < 50; attempt++) {
            live = await json(liveUrl, 200)
            if (live.selected.payload.json === largeJson) break
            await delay(20)
          }
          assert.equal(live.selected.truncated, false)
          assert.equal(live.selected.payload.json, largeJson)
          assert.equal(
            Buffer.from(live.selected.payload.base64, "base64").toString(),
            largeJson
          )
          assert.equal(live.selected.tree.children[1].children[0].text, "1.0")
          const largeSequence = live.selected.sequence
          await peer.publishAsync(liveTopic, '{"value":"next"}', { qos: 1 })
          for (let attempt = 0; attempt < 50; attempt++) {
            live = await json(`${liveUrl}&message=${largeSequence}`, 200)
            if (live.selected.live?.payload.text === '{"value":"next"}') break
            await delay(20)
          }
          assert.equal(live.selected.live.payload.text, '{"value":"next"}')
          assert.equal(live.selected.payload.json, largeJson)
          assert.equal(live.selected.tree.children[1].children[0].text, "1.0")

          assert.equal(live.canPublish, true)
          const publishTopic = `${namespace}/workspace/publish`
          await peer.subscribeAsync(publishTopic)
          const received: string[] = []
          const capturePublish = (topic: string, payload: Buffer) => {
            if (topic === publishTopic) received.push(payload.toString())
          }
          peer.on("message", capturePublish)
          try {
            const publication = {
              requestId: randomUUID(),
              topic: publishTopic,
              payload: '{"value":42}',
              encoding: "json",
              qos: 1,
              retain: false,
            }
            const sent = await json(`${path}/publishes`, 202, "POST", publication)
            assert.equal(sent.state, "acknowledged")
            assert.deepEqual(
              await json(`${path}/publishes`, 202, "POST", publication),
              sent
            )
            assert.equal(
              (await request(`${path}/publishes`, "POST", {
                ...publication,
                payload: "{}",
              })).status,
              409
            )
            for (let attempt = 0; attempt < 50 && !received.length; attempt++)
              await delay(20)
            assert.deepEqual(received, [publication.payload])
          } finally {
            peer.off("message", capturePublish)
          }

          assert.equal(
            (await json(`${path}/connection`, 200, "DELETE")).state,
            "disconnected"
          )
          assert.deepEqual(await json(`${path}/live`, 200), {
            connected: false,
            generationId: null,
            sequence: 0,
            bufferUsage: 0,
            canStart: false,
            started: false,
            filters: [],
            topics: [],
            canPublish: false,
            selected: null,
          })
          withDatabase((db) => {
            for (const table of [
              "connection_generations",
              "message_observations",
              "diagnostic_events",
              "subscription_intents",
              "publish_operations",
            ]) {
              assert.equal(
                db
                  .prepare<[string], { total: number }>(
                    `SELECT COUNT(*) AS total FROM ${table} WHERE profile_id=?`
                  )
                  .get(connected.profile.id)?.total,
                0
              )
            }
          }, true)
        }
      } finally {
        await Promise.all(
          profiles.map((profile) => request(`${profile}/connection`, "DELETE"))
        )
        await peer.endAsync(true)
      }
    } finally {
      if (previous === undefined) delete process.env.UNIMQ_DB_PATH
      else process.env.UNIMQ_DB_PATH = previous
      rmSync(directory, { recursive: true, force: true })
    }
  }
)
