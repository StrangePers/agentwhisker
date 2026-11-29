"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {_electron} = require(process.env.PLAYWRIGHT_MODULE || "playwright");

async function run() {
    const profile = await fs.mkdtemp(path.join(os.tmpdir(), "aw-renderer-recovery-"));
    const env = {...process.env, AGENTWHISKER_LIBRARY:path.join(profile, "library")};
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.AGENT_CONSOLE_PET_PYTHON;
    const app = await _electron.launch({executablePath:path.resolve(process.argv[2]), env,
        args:["--user-data-dir="+profile, "--provider=desktop"]});
    try {
        const page = await app.firstWindow();
        await page.waitForFunction(() => typeof shape !== "undefined" && shape);
        // Capture the installed native tray and its menu when the locale refreshes.
        await app.evaluate(({Tray, BrowserWindow}) => {
            globalThis.petWindow = BrowserWindow.getAllWindows()[0];
            const set = Tray.prototype.setContextMenu;
            Tray.prototype.setContextMenu = function(menu) {
                globalThis.petTray = this;
                globalThis.petMenu = menu;
                return set.call(this,menu);
            };
        });
        await page.evaluate(() => window.codexPets.updateSettings({locale:"en"}));
        const pid = () => app.evaluate(() => globalThis.petWindow.webContents.getOSProcessId());
        const crash = () => app.evaluate(async () => {
            const wc = globalThis.petWindow.webContents;
            const gone = new Promise(resolve => wc.once("render-process-gone", () => resolve()));
            wc.forcefullyCrashRenderer();
            await gone;
        });
        async function waitForPet(previous) {
            for (let i=0; i<100; i++) {
                const current = await pid();
                if (current && current !== previous) {
                    const ready = await app.evaluate(() => globalThis.petWindow.webContents.executeJavaScript(
                        "typeof shape !== 'undefined' && !!shape && selectedPetId === 'kitsu'")).catch(()=>false);
                    if (ready) return current;
                }
                await new Promise(resolve=>setTimeout(resolve,100));
            }
            throw Error("Pet was not drawn by the replacement renderer");
        }
        const first = await pid();
        await crash();
        const second = await waitForPet(first);
        await crash();
        await new Promise(resolve=>setTimeout(resolve,800));
        // There must be no automatic reload loop after the second crash.
        assert.equal(await pid(), 0);
        await app.evaluate(() => globalThis.petTray.emit("click"));
        const third = await waitForPet(second);
        await crash();
        await app.evaluate(() => globalThis.petMenu.items[0].click());
        await waitForPet(third);
        const event = JSON.parse(await fs.readFile(path.join(profile,"last-renderer-exit.json")));
        assert(event.reason && Number.isInteger(event.exitCode));
        console.log("Pet drawn after automatic recovery, tray click and Show menu; exit reason recorded:",event.reason);
    } finally {
        try {await app.close();} finally {await fs.rm(profile,{recursive:true,force:true});}
    }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
