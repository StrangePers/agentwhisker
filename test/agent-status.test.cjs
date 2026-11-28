"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {test, mock} = require("node:test");
const {writeStatus, statusDirectory, maxAgeMs} = require("../src/integrations/agent-status.cjs");
const {readProviderActivity} = require("../src/main/providers");

test("bridge sources keep sessions separate, preserve waiting on heartbeat and expire stale tasks", async () => {
    const home = await fs.mkdtemp(path.join(os.tmpdir(), "whisker-agent-bridge-"));
    mock.method(os, "homedir", () => home);
    try {
        assert.equal((await readProviderActivity({provider: "kimi-code"})).error, "Waiting for first agent event");
        await Promise.all([
            writeStatus("kilo-code", "same-id", "running"),
            writeStatus("kilo-code", "second-id", "running"),
            writeStatus("kimi-code", "same-id", "waiting"),
        ]);
        await writeStatus("kimi-code", "same-id", "idle", {heartbeat: true});
        const provider = "agents:kilo-code,kimi-code";
        let activity = await readProviderActivity({provider});
        assert.equal(activity.sessions.length, 3);
        assert.equal(activity.active.origin, "kimi-code");
        assert.equal(activity.state, "waiting");
        await writeStatus("kimi-code", "same-id", "running");
        assert.equal((await readProviderActivity({provider})).state, "running");
        await writeStatus("kimi-code", "same-id", "idle");
        assert.equal((await readProviderActivity({provider})).sessions.length, 2);
        const directory = statusDirectory("kilo-code");
        const expired = new Date(Date.now() - maxAgeMs - 1000);
        for (const name of await fs.readdir(directory)) {
            await fs.utimes(path.join(directory, name), expired, expired);
        }
        activity = await readProviderActivity({provider});
        assert.equal(activity.sessions.length, 0);
        assert.deepEqual(activity.unavailable, ["kilo-code"]);
        assert.equal((await readProviderActivity({provider: "kilo-code"})).error, "Agent connection lost");
    } finally {
        mock.restoreAll();
        await fs.rm(home, {recursive: true, force: true});
    }
});
test("Kimi command and Kilo plugin publish only status from their native event envelopes", async () => {
    const {spawnSync} = require("node:child_process");
    const home = await fs.mkdtemp(path.join(os.tmpdir(), "whisker-native-events-"));
    const hook = require.resolve("../src/integrations/kimi-status.cjs");
    mock.method(os, "homedir", () => home);
    try {
        const publishKimi = hook_event_name => {
            const result = spawnSync(process.execPath, [hook], {
                input: JSON.stringify({hook_event_name, session_id: "kimi", prompt: "private"}),
                env: {...process.env, HOME: home, USERPROFILE: home},
            });
            assert.equal(result.status, 0, result.stderr?.toString());
            assert.equal(result.stdout.length, 0);
        };
        const {default: plugin} = await import("../src/integrations/kilo-status.mjs");
        const hooks = await plugin.server();
        const kilo = (type, properties) => hooks.event({event: {type, properties: {sessionID:"kilo", ...properties}}});
        publishKimi("TurnStarted");
        publishKimi("PermissionRequest");
        await kilo("session.status", {status:{type:"busy"}});
        await kilo("question.asked", {id:"question"});
        const kimi = {provider:"kimi-code"};
        const source = {provider:"kilo-code"};
        assert.equal((await readProviderActivity(kimi)).state,"waiting");
        assert.equal((await readProviderActivity(source)).state,"waiting");
        await kilo("question.replied", {requestID:"question"});
        assert.equal((await readProviderActivity(source)).state,"running");
        publishKimi("StopFailure");
        assert.equal((await readProviderActivity(kimi)).state,"failed");
        publishKimi("SessionEnd");
        await kilo("session.idle",{});
        assert.equal((await readProviderActivity(kimi)).sessions.length,0);
        assert.equal((await readProviderActivity(source)).sessions.length,0);
        for (const name of await fs.readdir(statusDirectory("kimi-code"))) {
            const snapshot = JSON.parse(await fs.readFile(path.join(statusDirectory("kimi-code"),name),"utf8"));
            assert.deepEqual(Object.keys(snapshot),["state","updatedAt"]);
        }
    } finally {
        mock.restoreAll();
        await fs.rm(home, {recursive: true, force: true});
    }
});
