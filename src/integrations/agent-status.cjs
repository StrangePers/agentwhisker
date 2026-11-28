"use strict";

const {mkdir, writeFile, rename, rm, utimes} = require("node:fs/promises");
const {createHash, randomUUID} = require("node:crypto");
const path = require("node:path");
const os = require("node:os");

const sources = {"kilo-code": "Kilo Code", "kimi-code": "Kimi Code CLI"};
const maxAgeMs = 150_000;
const states = new Set(["idle", "running", "waiting", "failed"]);

function statusDirectory(source) {
    if (!Object.hasOwn(sources, source)) throw new Error("Unknown agent");
    return path.join(os.homedir(), ".agentwhisker", "status", source);
}

async function writeStatus(source, session, state, {heartbeat = false} = {}) {
    if (typeof session !== "string" || !session || !states.has(state)) return;
    const dir = statusDirectory(source);
    const id = createHash("sha256").update(session).digest("hex");
    const target = path.join(dir, id + ".json");
    const temporary = path.join(dir, id + "." + randomUUID() + ".tmp");
    await mkdir(dir, {recursive: true, mode: 0o700});
    if (heartbeat) {
        try {
            const now = new Date();
            await utimes(target, now, now);
            return;
        } catch (error) {
            if (error.code === "ENOENT") return;
            throw error;
        }
    }
    try {
        await writeFile(temporary, JSON.stringify({state, updatedAt: new Date().toISOString()}), {mode: 0o600});
        await rename(temporary, target);
    } finally {
        await rm(temporary, {force: true});
    }
}

module.exports = {sources, maxAgeMs, states, statusDirectory, writeStatus};
