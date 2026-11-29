"use strict";
const path = require("node:path");
const {readJsonStatusActivity} = require("./json-status");
const {mapActivityToPetState} = require("./codex");

async function readRoleShuttleActivity(options) {
    const activity = await readJsonStatusActivity(options.roleShuttleFile, {...options, managed:true});
    if (!options.roleHome || activity.error || activity.offline) return activity;
    // Older publishers use the snapshot heartbeat as the update time for every review.
    let db;
    try {
        const {DatabaseSync} = require("node:sqlite");
        db = new DatabaseSync(path.join(options.roleHome, "local-tasks.sqlite3"), {readOnly:true});
        const get = db.prepare("SELECT record FROM tasks WHERE id = ?");
        for (const session of activity.sessions) {
            if (session.taskSource !== "roleshuttle" || !/^[0-9a-f]{32}$/.test(session.id)) continue;
            const row = get.get(session.id);
            if (!row) continue;
            const record = JSON.parse(row.record);
            const {contract = {}} = record;
            session.projectName ||= contract.project_id;
            session.phase ||= record.phase;
            if (record.status === "needs_review" && record.phase === "model_unsettled" &&
                record.active === false && record.owner_decision_pending !== true &&
                session.state === "waiting") {
                session.reconciliationRequired = true;
                session.state = "unknown";
                session.petState = "idle";
                session.updatedAt = record.updated_at || session.updatedAt;
            }
            if (record.status === "review" && record.phase === "patch_applied" && record.active === false &&
                record.owner_decision_pending !== true && record.requires_reconciliation !== true &&
                session.state === "waiting") {
                session.state = "review";
                session.petState = mapActivityToPetState(session.state);
                session.updatedAt = record.updated_at || session.updatedAt;
            }
        }
        const rank = {waiting:0, running:1, failed:2, review:3, idle:4};
        activity.sessions.sort((a, b) => (rank[a.state] ?? 5) - (rank[b.state] ?? 5));
        activity.active = activity.sessions[0] || activity.active;
        activity.state = activity.active.state;
        activity.petState = activity.active.petState;
    } catch {
        // A bridge can run with a remote or unavailable local task store.
    } finally {
        db?.close();
    }
    return activity;
}

module.exports = {readRoleShuttleActivity};
