"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

async function main() {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "aw-location-smoke-"));
    const project = path.join(root, "project");
    const history = path.join(root, "history");
    let loaded = false;
    let polls = 0;
    const requests = [];
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, "http://localhost");
        const directory = url.searchParams.get("location[directory]");
        let result = {data: []};
        if (url.pathname === "/api/debug/location") {
            polls++;
            result = loaded ? [{directory: project}] : [];
        } else if (url.pathname === "/api/session") {
            result.data = [project, history].map((folder, index) => ({
                id: "session-" + index, title: "Fixture", location: {directory: folder}, time: {updated: 1},
            }));
        } else if (["/api/form", "/api/shell", "/api/permission/request"].includes(url.pathname)) {
            requests.push({directory, endpoint: url.pathname});
            result.location = {directory};
        }
        res.writeHead(200, {"Content-Type":"application/json"}).end(JSON.stringify(result));
    });
    let app;
    try {
        await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
        const state = path.join(root, "opencode");
        await fs.mkdir(state);
        await fs.writeFile(path.join(state, "service.json"), JSON.stringify({
            url: "http://127.0.0.1:" + server.address().port, password: "fixture",
        }));
        const env = {...process.env, XDG_STATE_HOME: root, XDG_DATA_HOME: root, AGENTWHISKER_LIBRARY: path.join(root, "library")};
        delete env.ELECTRON_RUN_AS_NODE;
        delete env.AGENT_CONSOLE_PET_PYTHON;
        app = await _electron.launch({executablePath:path.resolve(process.argv[2]), env,
            args:["--user-data-dir=" + path.join(root, "profile"), "--provider=opencode"]});
        const page = await app.firstWindow();
        await page.waitForFunction(() => typeof refreshActivity === "function");
        async function refresh() {
            const previous = polls;
            for (let i=0; i<30 && polls===previous; i++) {
                await page.evaluate(() => refreshActivity());
                await new Promise(resolve => setTimeout(resolve, 200));
            }
            assert(polls > previous, "packaged observer must query the location registry");
        }
        await refresh();
        assert.deepEqual(requests, []);
        loaded = true;
        await refresh();
        assert.deepEqual(new Set(requests.map(row => row.endpoint)), new Set(["/api/form","/api/shell","/api/permission/request"]));
        assert(requests.every(row => row.directory === project));
        loaded = false;
        requests.length = 0;
        for (let i=0; i<10; i++) await refresh();
        assert.deepEqual(requests, []);
        console.log("Packaged OpenCode observer passed: cold history, active location, ten polls after eviction.");
    } finally {
        try { if (app) await app.close(); } finally {
            server.closeAllConnections();
            await new Promise(resolve => server.close(resolve));
            await fs.rm(root, {recursive:true, force:true, maxRetries:5});
        }
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
