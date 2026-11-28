"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const {sources, maxAgeMs, states, statusDirectory} = require("../../integrations/agent-status.cjs");
const {mapActivityToPetState} = require("./codex");

async function readAgentStatus(source, {now = new Date()} = {}) {
    const dir = statusDirectory(source);
    const entries = await fs.readdir(dir, {withFileTypes: true}).catch(error => {
        if (error.code === "ENOENT") return [];
        throw error;
    });
    const snapshots = await Promise.all(entries.filter(entry => entry.isFile() && /^[0-9a-f]{64}\.json$/.test(entry.name)).map(async entry => {
        try {
            const data = JSON.parse(await fs.readFile(path.join(dir, entry.name), "utf8"));
            const age = now.getTime() - (await fs.stat(path.join(dir, entry.name))).mtimeMs;
            return states.has(data.state) && Number.isFinite(Date.parse(data.updatedAt)) &&
                age >= -5_000 && age < maxAgeMs ? {
                id: entry.name.slice(0, -5),
                title: sources[source],
                state: data.state,
                petState: mapActivityToPetState(data.state),
                updatedAt: data.updatedAt,
            } : null;
        } catch {
            return null;
        }
    }));
    const fresh = snapshots.filter(Boolean);
    const sessions = fresh.filter(item => item.state !== "idle").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const active = sessions.find(item => item.state === "waiting") || sessions.find(item => item.state === "failed") || sessions[0];
    const offline = !fresh.length;
    return {
        source, sessions, active, offline,
        connection: fresh.length ? (sessions.length ? "active" : "connectedIdle") :
            (entries.length ? "sourceDown" : "awaitingAgentEvent"),
        ...(offline ? {error: entries.length ? "Agent connection lost" : "Waiting for first agent event"} : {}),
        updatedAt: now.toISOString(),
        state: active?.state || "idle",
        petState: active?.petState || "idle",
    };
}

module.exports = {readAgentStatus};
