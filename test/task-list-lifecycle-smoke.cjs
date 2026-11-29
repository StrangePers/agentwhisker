"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {_electron} = require(process.env.PLAYWRIGHT_MODULE || "playwright");

async function main() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "aw-list-lifecycle-"));
  const status = path.join(root, "activity.json");
  const profile = path.join(root, "profile");
  const task = {id:"a".repeat(32), title:"First task"};
  async function publish(state, extra = {}) {
    const data = {state, items:[{...task, state}], ...extra};
    await fs.writeFile(status + ".tmp", JSON.stringify(data));
    await fs.rename(status + ".tmp", status);
  }
  const env = {...process.env, AGENTWHISKER_LIBRARY:path.join(root, "library")};
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.AGENT_CONSOLE_PET_PYTHON;
  const launch = () => _electron.launch({executablePath:path.resolve(process.argv[2]), env,
    args:["--user-data-dir=" + profile, "--status-file=" + status]});
  let app;
  try {
    await publish("running");
    app = await launch();
    let page = await app.firstWindow();
    await page.waitForFunction(() => shape && busyTasks);
    await page.locator("#threadBadge").click();
    const visible = () => page.locator("#threadPopover").getAttribute("aria-hidden").then(value => value === "false");
    async function update(state, extra) {
      await publish(state, extra);
      await page.evaluate(() => refreshActivity());
    }
    async function stillOpen() {
      await new Promise(resolve => setTimeout(resolve, 4500));
      assert(await visible());
    }
    await update("review");
    await update("running");
    await stillOpen();
    await update("review");
    await page.locator("#completedTasks summary").click();
    await stillOpen();
    await page.locator("#completedTasks summary").click();
    await update("waiting");
    await stillOpen();
    await update("idle", {offline:true});
    await stillOpen();
    await update("review");
    await page.waitForFunction(() => !popoverOpen, null, {timeout:18000});
    const chatId = await app.evaluate(async ({BrowserWindow}) => {
      const chat = new BrowserWindow({width:240, height:120});
      await chat.loadURL("data:text/html,<input autofocus>");
      chat.focus();
      return chat.id;
    });
    await publish("running", {items:[{id:"b".repeat(32), title:"New task", state:"running"}]});
    await page.waitForFunction(() => popoverOpen, null, {timeout:18000});
    assert(await app.evaluate(({BrowserWindow}, id) => BrowserWindow.fromId(id).isFocused(), chatId));
    await app.evaluate(({BrowserWindow}, id) => BrowserWindow.fromId(id).destroy(), chatId);
    await page.locator("#collapseTasks").click();
    await update("review");
    await update("running");
    assert.equal(await visible(), false);

    await page.evaluate(() => openPreferences("appearance"));
    const settings = app.windows().find(win => win !== page);
    const toggle = settings.locator("#autoCollapseTasks");
    assert(await toggle.isChecked());
    await toggle.uncheck();
    await settings.waitForFunction(() => !document.getElementById("autoCollapseTasks").disabled);
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await page.waitForFunction(() => shape && busyTasks);
    await page.locator("#threadBadge").click();
    await update("review");
    await stillOpen();
    assert.equal(JSON.parse(await fs.readFile(path.join(profile, "settings.json"))).autoCollapseTasks, false);
    console.log("Task list: history, waiting, offline, automatic return without focus, manual close and persistent opt-out passed");
  } finally {
    try { await app?.close(); } finally { await fs.rm(root,{recursive:true,force:true}); }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
