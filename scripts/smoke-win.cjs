"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { parseArgs } = require("node:util");
const { withScratch } = require("./scratch.cjs");

const root = path.join(__dirname, "..");
const buildFolder = "AgentWhisker-win32-x64";
const suites = new Set(["desktop", "tasks", "locale", "console", "opencode-location", "task-list-lifecycle", "renderer-recovery"]);

async function main() {
  const { values } = parseArgs({ options: {
    zip: { type: "string" },
    electron: { type: "string" },
    packs: { type: "string" },
    suite: { type: "string", multiple: true },
  } });
  if (process.platform !== "win32") throw new Error("Windows x64 smoke requires Windows");
  if (values.zip !== undefined && values.electron !== undefined) {
    throw new Error("Use --zip or --electron for this run");
  }
  const selected = values.suite || ["desktop", "tasks", "opencode-location"];
  if (selected.some(suite => !suites.has(suite))) {
    throw new Error("Supported smoke suites: " + [...suites].join(", "));
  }
  const zip = values.zip === undefined ? undefined : path.resolve(values.zip);
  const electron = values.electron === undefined ? [] : [path.resolve(values.electron)];
  const packs = values.packs === undefined ? [] : [path.resolve(values.packs)];
  if (zip && (path.extname(zip).toLowerCase() !== ".zip" || !fs.statSync(zip).isFile())) {
    throw new Error("--zip must point to a Windows release ZIP");
  }

  await withScratch("agentwhisker-win-check-", async directory => {
    const output = path.join(directory, "package");
    const env = { ...process.env, TMP: directory, TEMP: directory, TMPDIR: directory,
      NODE_DISABLE_COMPILE_CACHE: "1" };
    const run = (program, args, extra = {}) => execFileSync(program, args, {
      cwd: root, stdio: "inherit", env: { ...env, ...extra },
    });

    if (zip) {
      run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
        "Expand-Archive -LiteralPath $env:AW_CHECK_ZIP -DestinationPath $env:AW_CHECK_OUTPUT -ErrorAction Stop"],
      { AW_CHECK_ZIP: zip, AW_CHECK_OUTPUT: output });
    } else {
      run(process.execPath, [path.join(__dirname, "build-win.cjs"), ...electron],
        { AGENTWHISKER_DIST_DIR: output });
    }

    const exe = [path.join(output, buildFolder), output]
      .map(folder => path.join(folder, "AgentWhisker.exe"))
      .find(file => fs.existsSync(file) && fs.lstatSync(file).isFile());
    if (!exe || fs.realpathSync(exe) !== exe) {
      throw new Error("The package must contain a regular AgentWhisker.exe in the check directory");
    }

    for (const suite of selected) {
      run(process.execPath, [path.join(root, "test", `${suite}-smoke.cjs`), exe,
        ...(suite === "desktop" ? packs : [])]);
    }
  });
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
