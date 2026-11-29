"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const {DatabaseSync} = require("node:sqlite");
const {readRoleShuttleActivity} = require("../src/main/providers/roleshuttle.cjs");

test("unsettled RoleShuttle results are not prompts for the owner", async () => {
    const home = await fs.mkdtemp(path.join(os.tmpdir(), "aw-reconciliation-"));
    try {
        const now = new Date();
        const older = new Date(+now - 60000).toISOString();
        const ids = ["a".repeat(32), "b".repeat(32)];
        const status = path.join(home, "status.json");
        const db = new DatabaseSync(path.join(home, "local-tasks.sqlite3"));
        try {
            db.exec("CREATE TABLE tasks (id TEXT PRIMARY KEY, record TEXT)");
            const insert = db.prepare("INSERT INTO tasks VALUES (?, ?)");
            ids.forEach((id, i) => insert.run(id, JSON.stringify({
                status:"needs_review", phase:"model_unsettled", active:false,
                owner_decision_pending: i === 1, updated_at:older,
            })));
        } finally { db.close(); }
        await fs.writeFile(status, JSON.stringify({state:"waiting", updatedAt:now.toISOString(),
            items:ids.map(id => ({id, source:"roleshuttle", state:"waiting", updatedAt:now.toISOString()}))}));
        const activity = await readRoleShuttleActivity({roleHome:home, roleShuttleFile:status, now});
        const [realPrompt, reconciliation] = activity.sessions;
        assert.equal(realPrompt.id, ids[1]);
        assert.equal(realPrompt.state, "waiting");
        assert.equal(reconciliation.id, ids[0]);
        assert.equal(reconciliation.state, "unknown");
        assert.equal(reconciliation.petState, "idle");
        assert.equal(reconciliation.reconciliationRequired, true);
        assert.equal(reconciliation.updatedAt, older);
    } finally { await fs.rm(home,{recursive:true,force:true}); }
});
