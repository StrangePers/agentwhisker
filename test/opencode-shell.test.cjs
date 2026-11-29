"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {readOpenCodeActivity} = require("../src/main/providers/opencode");
const {groupTasks} = require("../src/task-groups");

test("local shells respect location, session identity, input requests and process exit", async t => {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), "aw-shell-registry-"));
    const other = path.join(temp, "other");
    const cold = path.join(temp, "historical");
    const polled = new Set();
    let running = true, waiting = false;
    let shellAvailable = true;
    let formAvailable = true, listed = true;
    const session = {id:"session-a", title:"Check package", location:{directory:other}, time:{updated:Date.now()}};
    const parent = {id:"parent", title:"Parent", location:{directory:other}, time:{updated:Date.now()}};
    const server = http.createServer((req,res) => {
        const url = new URL(req.url,"http://localhost");
        const directory = url.searchParams.get("location[directory]") || temp;
        if (url.pathname === "/api/debug/location") {
            res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify([{directory:temp},{directory:other}]));
            return;
        }
        if (url.pathname !== "/api/session") polled.add(directory);
        let data = [];
        if (url.pathname === "/api/session") data = listed ? [session, parent, {id:"old", location:{directory:cold},time:{updated:1}}] : [];
        if (url.pathname === "/api/form" && directory === other && !formAvailable) {
            res.writeHead(503).end();
            return;
        }
        if (url.pathname === "/api/form" && directory === other && waiting) data = [
            {id:"form-a", sessionID:session.id, title:"Package settings",
                fields:[{title:"Package", description:"Which package should be checked?"}]},
            {id:"unrelated", sessionID:"session-b", questions:[{question:"Wrong session"}]},
        ];
        if (url.pathname === "/api/permission/request" && directory === other && waiting) {
            data = [{id:"permission-a", sessionID:session.id, permission:"read", patterns:["README.md"]}];
        }
        if (url.pathname === "/api/shell" && !shellAvailable) {
            res.writeHead(404).end();
            return;
        }
        if (url.pathname === "/api/shell" && running) {
            const info = {cwd:directory,status:"running",time:{started:session.time.updated},command:"private command"};
            data = directory === other ? ["1","2"].map(id=>({...info,id,metadata:{sessionID:session.id}})) :
                [{...info,id:"standalone",metadata:{}}];
        }
        res.writeHead(200,{"content-type":"application/json"});
        res.end(JSON.stringify({location:{directory},data}));
    });
    await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
    t.after(async () => { server.closeAllConnections(); await new Promise(done=>server.close(done)); await fs.rm(temp,{recursive:true,force:true}); });
    const serviceFile = path.join(temp,"service.json");
    await fs.writeFile(serviceFile,JSON.stringify({url:"http://127.0.0.1:"+server.address().port,password:"test"}));
    const read = now=>readOpenCodeActivity({now,serviceFile,bridgeFile:path.join(temp,"no-bridge")});
    const active = await read();
    assert.deepEqual(polled, new Set([temp, other]));
    assert.equal(active.sessions.length,2);
    assert.deepEqual(new Set(active.sessions.map(s=>s.id)),new Set(["shell:standalone",session.id]));
    assert(active.sessions.every(s=>s.state==="running"));
    assert(!JSON.stringify(active).includes("private command"));
    session.parentID = parent.id;
    session.time.updated -= 7 * 24 * 60 * 60_000;
    shellAvailable = false;
    waiting = true;
    const pending = await read();
    assert.equal(pending.active.state,"waiting");
    assert.equal(pending.active.lastActivityAt, new Date(session.time.updated).toISOString());
    assert.deepEqual(pending.active.openCodeRequests, [
        {id:"form-a", kind:"form", title:"Package settings",
            questions:[{heading:"Package", text:"Which package should be checked?"}], patterns:[]},
        {id:"permission-a", kind:"permission", title:"read", questions:[], patterns:["README.md"]},
    ]);
    const [group] = groupTasks(pending.sessions);
    assert.equal(group.id, parent.id);
    assert.equal(group.waiting, 1);
    assert.equal(group.children[0].id, session.id);
    listed = false;
    assert.equal(groupTasks((await read()).sessions)[0].waiting, 1);
    formAvailable = false;
    assert.deepEqual((await read()).active.openCodeRequests, pending.active.openCodeRequests);
    const later = new Date(Date.now() + 60_000);
    const duringOutage = await read(later);
    assert.deepEqual(duringOutage.active.openCodeRequests.map(request => request.kind), ["permission"]);
    formAvailable = true;
    assert.equal((await read(later)).active.openCodeRequests.length, 2);
    waiting = running = false;
    assert.deepEqual((await read()).sessions,[]);
});
