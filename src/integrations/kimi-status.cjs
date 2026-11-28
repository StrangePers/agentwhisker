"use strict";

const fs = require("node:fs");
const {writeStatus} = require("./agent-status.cjs");

const eventStates = {
    SessionStart: "idle",
    SessionEnd: "idle",
    SessionHeartbeat: "idle",
    TurnStarted: "running",
    PermissionRequest: "waiting",
    PermissionResult: "running",
    Stop: "idle",
    StopFailure: "failed",
    Interrupt: "idle",
};

async function main() {
    const event = JSON.parse(fs.readFileSync(0, "utf8"));
    const name = event.hook_event_name;
    if (Object.hasOwn(eventStates, name)) {
        await writeStatus("kimi-code", event.session_id, eventStates[name], {heartbeat: name === "SessionHeartbeat"});
    }
}

main().catch(() => { process.exitCode = 1; });
