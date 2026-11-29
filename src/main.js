"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseArgs = parseArgs;
exports.getCodexHome = getCodexHome;
exports.createWindow = createWindow;
exports.destroyTray = destroyTray;
exports.registerIpcHandlers = registerIpcHandlers;
const electron_1 = require("electron");
const path = __importStar(require("node:path"));
const activity_1 = require("./main/activity");
const providers_1 = require("./main/providers");
const settings_1 = require("./main/settings");
const validate_pet_1 = require("./main/validate-pet");

const limits_window = require("./main/limits-window.cjs");
const { findCodexExecutable, createCodexLimits } = require("./main/providers/codex-limits.cjs");
const { createOpenCodeLimits } = require("./main/providers/opencode-limits.cjs");
const { listCharacters, importCharacter } = require("./main/character-library.cjs");
const limitsWindows = new WeakMap();
const preferencesWindows = new WeakMap();
const presentPet = new WeakMap();
const linuxPointerForwarders = new WeakMap();
let appTray = null;
const {loginSetting, coordinateStartup} = require("./main/windows-startup.cjs");
const taskAlerts = require("./main/task-alerts.cjs").createTaskAlerts();
let alertsEnabled = false;
let alertRevision = 0;
function parseArgs(argv) {
    const args = {
        pet: null,
        state: null,
        list: false,
        codexHome: null,
        statusFile: null,
        provider: null,
        petSize: null,
        validatePet: null,
        userDataDir: null,
    };
    for (let index = 0; index < argv.length; index += 1) {
        const arg = argv[index];
        if (arg === "--list")
            args.list = true;
        else if (arg === "--validate-pet")
            args.validatePet = argv[++index] ?? null;
        else if (arg.startsWith("--validate-pet="))
            args.validatePet = arg.slice("--validate-pet=".length);
        else if (arg === "--pet")
            args.pet = argv[++index] ?? null;
        else if (arg.startsWith("--pet="))
            args.pet = arg.slice("--pet=".length);
        else if (arg === "--state")
            args.state = argv[++index] ?? "idle";
        else if (arg.startsWith("--state="))
            args.state = arg.slice("--state=".length);
        else if (arg === "--codex-home")
            args.codexHome = argv[++index] ?? null;
        else if (arg.startsWith("--codex-home="))
            args.codexHome = arg.slice("--codex-home=".length);
        else if (arg === "--status-file")
            args.statusFile = argv[++index] ?? null;
        else if (arg.startsWith("--status-file="))
            args.statusFile = arg.slice("--status-file=".length);
        else if (arg === "--provider")
            args.provider = argv[++index] ?? null;
        else if (arg.startsWith("--provider="))
            args.provider = arg.slice("--provider=".length);
        else if (arg === "--pet-size")
            args.petSize = argv[++index] ?? null;
        else if (arg.startsWith("--pet-size="))
            args.petSize = arg.slice("--pet-size=".length);
        else if (arg === "--user-data-dir")
            args.userDataDir = argv[++index] ?? null;
        else if (arg.startsWith("--user-data-dir="))
            args.userDataDir = arg.slice("--user-data-dir=".length);
    }
    return args;
}
function getCodexHome(args) {
    return path.resolve(args.codexHome || process.env.CODEX_HOME || path.join(electron_1.app.getPath("home"), ".codex"));
}
const { chooseLocale, translator } = require("./locale");
let labels = translator("en");
const t = (key, values) => labels.t(key, values);
function useLocale(preference) {
    labels = translator(chooseLocale(preference, ...electron_1.app.getPreferredSystemLanguages()));
}

async function createWindow(args) {
    const codexHome = getCodexHome(args);
    const settingsPath = path.join(electron_1.app.getPath("userData"), "settings.json");
    const settings = await (0, settings_1.readSettings)(settingsPath);
    alertsEnabled = process.platform === "win32" && settings.notifyOnAttention;
    useLocale(settings.locale);
    const pets = await listCharacters();
    if (args.validatePet) {
        const result = await (0, validate_pet_1.validatePetPackage)(args.validatePet);
        console.log(JSON.stringify(result, null, 2));
        electron_1.app.exit(result.ok ? 0 : 1);
        return;
    }
    if (args.list) {
        for (const pet of pets)
            console.log(`${pet.id}\t${pet.displayName}\t${pet.spritesheetPath}`);
        electron_1.app.quit();
        return;
    }
    const selectedPetId = args.pet || settings.selectedPetId;
    const selected = pets.find((pet) => pet.id === selectedPetId) || pets.find(pet => pet.id === "kitsu") || null;
    const managedFile = process.env.AGENT_CONSOLE_PET_PYTHON && args.statusFile || "";
    const firstConnection = !args.provider && !args.statusFile && !process.env.AGENT_CONSOLE_PET_PYTHON &&
        !require("node:fs").existsSync(settingsPath);
    const restoreSource = managedFile && settings.customSource;
    const effectiveSettings = await (0, settings_1.updateSettings)(settingsPath, {
        selectedPetId: selected?.id || settings.selectedPetId,
        selectedState: (args.state || "auto"),
        provider: restoreSource ? settings.provider : (args.provider || (args.statusFile ? "json-status" : settings.provider || "desktop")),
        petSize: args.petSize ? Number(args.petSize) : settings.petSize,
        statusFile: restoreSource ? settings.statusFile : args.statusFile || settings.statusFile || "",
    });
    const bounds = settings.windowBounds || {};
    const win = new electron_1.BrowserWindow({
        x: bounds.x,
        y: bounds.y,
        width: bounds.width || 360,
        height: bounds.height || 520,
        minWidth: 220,
        minHeight: 460,
        icon: path.join(__dirname,"assets","agentwhisker.ico"),
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        resizable: true,
        skipTaskbar: process.platform !== "linux",
        hasShadow: false,
        backgroundColor: "#00000000",
        webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });
    win.webContents.on("did-create-window", (child, details) => {
        if (details.frameName === "agentwhisker-preferences") preferencesWindows.set(win.webContents, child);
    });
    win.webContents.setWindowOpenHandler(({url, frameName}) => {
        if (url !== "about:blank" || frameName !== "agentwhisker-preferences") return {action:"deny"};
        return {action:"allow", overrideBrowserWindowOptions:{
            parent:win, width:760, height:535, minWidth:540, minHeight:400, frame:true, transparent:false,
            alwaysOnTop:false, skipTaskbar:false, resizable:true, autoHideMenuBar:true, hasShadow:true,
            backgroundColor:"#26211f", icon:path.join(__dirname,"assets","agentwhisker.ico"),
        }};
    });
    win.setAlwaysOnTop(true, "floating");
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    if (process.platform === "linux") {
        const {createLinuxPointerForwarder} = require("./main/linux-pointer.cjs");
        linuxPointerForwarders.set(win, createLinuxPointerForwarder(win, electron_1.screen));
    }
    let limitsBridge = null;
    const codexExecutable = managedFile ? null : findCodexExecutable();
    const nativeLimits = new Map();
    if (!managedFile) {
        if (codexExecutable) nativeLimits.set("codex", createCodexLimits(codexExecutable, codexHome));
        nativeLimits.set("opencode", createOpenCodeLimits());
    }
    let limitsProvider = effectiveSettings.provider;
    const selectedLimits = () => require("./agent-selection").decode(limitsProvider)
        .map(id => nativeLimits.get(id)).filter(Boolean);
    const refreshNative = () => selectedLimits().map(source => source.refresh()).includes(true);
    const startWithLimits = effectiveSettings.limitsPanelOpen && effectiveSettings.limitsButtonVisibility !== "hidden" &&
        Boolean(managedFile || selectedLimits().length);
    const readSnapshot = managedFile ? () => limits_window.readLimitsSnapshot(electron_1.app.getPath("userData"))
        : () => require("./main/providers/limits-source.cjs").combineLimits(selectedLimits().map(source => source.read()));
    limitsWindows.set(win, limits_window.createLimitsWindow(win, electron_1.screen, startWithLimits,
        patch => (0, settings_1.updateSettings)(settingsPath, patch), {savedBounds:settings.windowBounds, petSize:effectiveSettings.petSize, readSnapshot,
        setSource: value => { limitsProvider = value; }, onRefresh:() => {
            if (!managedFile) return refreshNative();
            if (!limitsBridge || limitsBridge.exitCode !== null || limitsBridge.stdin.destroyed || !limitsBridge.stdin.writable)
                return false;
            limitsBridge.stdin.write("R", () => {});
            return true;
        }}));
    if (startWithLimits) refreshNative();
    const query = {
        appVersion: electron_1.app.getVersion(),
        firstConnection: firstConnection ? "1" : "",
        codexHome,
        locale: labels.locale,
        statusFile: effectiveSettings.statusFile,
        managed: managedFile && !restoreSource ? "1" : "",
        managedFile,
        nativeLimits: [...nativeLimits.keys()].join(","),
        provider: effectiveSettings.provider,
        petSize: String(effectiveSettings.petSize),
        state: effectiveSettings.selectedState,
        pet: selected?.id || "",
    };
    const rendererFile = path.join(__dirname, "renderer.html");
    const showPet = require("./main/pet-renderer.cjs").watchPetRenderer(win, electron_1.app, async () => {
        const current = await (0, settings_1.readSettings)(settingsPath);
        if (win.isDestroyed()) return;
        await win.loadFile(rendererFile, {query:{...query, firstConnection:"", locale:labels.locale,
            managed:managedFile && !current.customSource ? "1" : "", provider:current.provider,
            statusFile:current.statusFile, petSize:String(current.petSize), pet:current.selectedPetId,
            state:current.selectedState}});
    });
    presentPet.set(win, showPet);
    wireTray(win);
    electron_1.app.on("second-instance", () => showPet());
    const childProcess = require("node:child_process");
    const fileSystem = require("node:fs");
    const python = process.env.AGENT_CONSOLE_PET_PYTHON;
    if (python && args.statusFile) {
        const bridge = childProcess.spawn(python, ["-B", "-P", "-m", "agent_console.pet_status", "--parent-stdin", "--status-file", args.statusFile],
            { windowsHide: true, stdio: ["pipe", "ignore", "ignore"] });
        limitsBridge = bridge;
        bridge.stdin.on("error", () => {});
        electron_1.app.once("before-quit", () => { if (bridge.exitCode === null) bridge.stdin.end(); });
    }
    if (!python && process.env.AGENTWHISKER_STATUS_PUBLISHER) {
        const publisher = childProcess.spawn(process.env.AGENTWHISKER_ARCHIVE_PYTHON,
            ["-I", "-B", process.env.AGENTWHISKER_STATUS_PUBLISHER],
            {windowsHide:true,stdio:["pipe","ignore","ignore"]});
        publisher.on("error", () => {});
        publisher.stdin.on("error", () => {});
        electron_1.app.once("before-quit", () => {
            if (publisher.exitCode === null) publisher.stdin.end();
        });
    }
    const requestPath = path.join(electron_1.app.getPath("userData"), "stop-request");
    const showPath = path.join(electron_1.app.getPath("userData"), "show-request");
    const stopTimer = setInterval(() => {
        if (fileSystem.existsSync(showPath)) {
            fileSystem.unlinkSync(showPath);
            void showPet({action:"panel", value:true});
        }
        if (fileSystem.existsSync(requestPath)) {
            fileSystem.unlinkSync(requestPath);
            electron_1.app.quit();
        }
    }, 400);
    electron_1.app.once("before-quit", () => clearInterval(stopTimer));
    win.loadFile(rendererFile, {query}).catch(error => console.error("Could not load pet window", error));
}
function wireTray(win) {
    destroyTray();
    try {
        const iconFile = process.platform === "win32" ? "tray.ico" : "tray.png";
        appTray = new electron_1.Tray(path.join(__dirname, "assets", iconFile));
    }
    catch {
        return;
    }
    appTray.setToolTip("AgentWhisker");
    appTray.on("click", () => presentPet.get(win)());
    updateTrayMenu(win);
    win.once("closed", destroyTray);
    electron_1.app.once("before-quit", destroyTray);
}
function updateTrayMenu(win) {
    if (!appTray || !win || win.isDestroyed()) return;
    appTray.setContextMenu(electron_1.Menu.buildFromTemplate([
        { label: t("showApp"), click: () => presentPet.get(win)() },
        { label: t("allSettings"), click: () => presentPet.get(win)({action:"preferences"}) },
        ...(process.platform === "linux" ? [{ label: t("hideApp"), click: () => hideWindow(win) }] : []),
        { type: "separator" },
        { label: t("quitApp"), click: () => electron_1.app.quit() },
    ]));
}
function destroyTray() {
    if (!appTray)
        return;
    appTray.destroy();
    appTray = null;
}
function openConsole(taskId) {
    if (taskId !== undefined && taskId !== null && !/^[0-9a-f]{32}$/.test(taskId)) {
        return Promise.reject(new Error("Invalid task ID"));
    }
    const archivePython = process.env.AGENTWHISKER_ARCHIVE_PYTHON;
    const archiveLauncher = process.env.AGENTWHISKER_ARCHIVE_LAUNCHER;
    if (archiveLauncher) {
        if (!archivePython || !path.isAbsolute(archivePython) || !path.isAbsolute(archiveLauncher)) {
            return Promise.reject(new Error("RoleShuttle launcher is unavailable"));
        }
        const args = ["-I", "-B", archiveLauncher, taskId ? "archive-open" : "open"];
        if (taskId) args.push(taskId);
        return new Promise((resolve, reject) => {
            require("node:child_process").execFile(archivePython, args, {windowsHide:true, timeout:35000}, error => {
                if (error) reject(new Error("Could not open the RoleShuttle archive"));
                else resolve();
            });
        });
    }
    const python = process.env.AGENT_CONSOLE_PET_PYTHON;
    if (!python) return Promise.reject(new Error("Console runtime is unavailable"));
    const args = ["-B", "-P", "-m", "agent_console.pet_control", "open"];
    if (taskId) args.push("--task", taskId);
    return new Promise((resolve, reject) => {
        require("node:child_process").execFile(python, args, {windowsHide:true, timeout:35000}, error => {
            if (error) reject(new Error(t("consoleOpenFailed")));
            else resolve();
        });
    });
}
function registerIpcHandlers(startupArgs = {}) {
    const roleShuttleFile = process.env.AGENTWHISKER_ROLESHUTTLE_STATUS_FILE
        || path.join(require("node:os").homedir(), ".roleshuttle", "agentwhisker-status.json");
    const {readStageResult, resultPage} = require("./main/stage-result.cjs");
    electron_1.ipcMain.handle("stage:open-result", async (event, id) => {
        const parent = electron_1.BrowserWindow.fromWebContents(event.sender);
        if (!parent || !limitsWindows.has(parent)) throw new Error("Pet window unavailable");
        const result = await readStageResult(roleShuttleFile, id);
        if (parent.isDestroyed()) return;
        const viewer = new electron_1.BrowserWindow({parent, width: 640, height: 460, show: false,
            autoHideMenuBar: true, webPreferences: {sandbox: true, contextIsolation: true, nodeIntegration: false}});
        viewer.webContents.setWindowOpenHandler(() => ({action: "deny"}));
        viewer.webContents.on("will-navigate", event => event.preventDefault());
        try {
            await viewer.loadURL(resultPage("RoleShuttle", result));
            if (!viewer.isDestroyed()) viewer.show();
        } catch {
            if (!viewer.isDestroyed()) viewer.destroy();
            throw new Error("RoleShuttle result is unavailable");
        }
    });
    electron_1.ipcMain.handle("limits:read", async (event, ...args) => {
        if (args.length) throw new TypeError("readLimits accepts no arguments");
        return limitsForEvent(event).readSnapshot();
    });
    const limitsForEvent = event => {
        const win = electron_1.BrowserWindow.fromWebContents(event.sender);
        if (!win || win.isDestroyed() || !limitsWindows.has(win)) throw new Error("Pet window unavailable");
        return limitsWindows.get(win);
    };
    electron_1.ipcMain.handle("limits:refresh", (event, ...args) => {
        if (args.length) throw new TypeError("Limits refresh accepts no arguments");
        return limitsForEvent(event).requestRefresh();
    });
    electron_1.ipcMain.handle("limits:set-open", (event, value) => limitsForEvent(event).setOpen(value));
    electron_1.ipcMain.handle("limits:get-layout", event => limitsForEvent(event).getLayout());
    electron_1.ipcMain.handle("settings:set-panel-open", (event, value) => limitsForEvent(event).setSettingsOpen(value));
    electron_1.ipcMain.handle("console:open", (_event, taskId) => openConsole(taskId));
    electron_1.ipcMain.handle("console:menu", async (event, state) => {
        const win = electron_1.BrowserWindow.fromWebContents(event.sender);
        if (!win || win.isDestroyed()) return;
        const settingsPath = path.join(electron_1.app.getPath("userData"), "settings.json");
        const settings = await (0, settings_1.readSettings)(settingsPath);
        const send = command => { if (!win.isDestroyed()) win.webContents.send("console:command", command); };
        const menu = electron_1.Menu.buildFromTemplate([
            { label: t("taskPanel"), type: "checkbox", checked: state?.panelOpen === true,
              click: item => send({action:"panel", value:item.checked}) },
            { label: t("usageLimits"), visible:state?.limitsAvailable === true, type: "checkbox", checked: settings.limitsPanelOpen === true,
              click: item => send({action:"limits", value:item.checked}) },
            { type: "separator" },
            { label: t("quickSettings"), click: () => send({action:"settings"}) },
            { label: t("allSettings"), click: () => send({action:"preferences"}) },
            { type: "separator" },
            { label: t("hideApp"), click: () => hideWindow(win) },
        ]);
        win.setIgnoreMouseEvents(false);
        await new Promise(resolve => menu.popup({window:win, callback:resolve}));
    });
    electron_1.ipcMain.on("console:hide", event => {
        const win = electron_1.BrowserWindow.fromWebContents(event.sender);
        if (win && !win.isDestroyed()) { win.setSkipTaskbar(false); hideWindow(win); }
    });
    electron_1.ipcMain.on("console:quit", () => electron_1.app.quit());
    electron_1.ipcMain.handle("pets:list", () => listCharacters());
    electron_1.ipcMain.handle("pets:import", async event => {
        const win = electron_1.BrowserWindow.fromWebContents(event.sender);
        const result = await electron_1.dialog.showOpenDialog(win, {
            title:t("installCharacter"), properties:["openFile"],
            filters:[{name:t("packFilter"),extensions:["whiskerpack","folkpack","pippack","wisppack"]}]
        });
        if (result.canceled || !result.filePaths.length) return null;
        return importCharacter(result.filePaths[0]);
    });
    electron_1.ipcMain.handle("providers:list", async () => (0, providers_1.listProviders)());
    const {projectFolder} = require("./main/project-folder.cjs");
    electron_1.ipcMain.handle("login:get", () => loginSetting(electron_1.app));
    electron_1.ipcMain.handle("login:set", (_event, value) => loginSetting(electron_1.app, value));
    electron_1.ipcMain.handle("activity:read", async (_event, options) => {
        const revision = alertRevision;
        const roleHome = process.env.ROLESHUTTLE_HOME || path.join(require("node:os").homedir(), ".roleshuttle");
        const roleShuttleFile = process.env.AGENTWHISKER_ROLESHUTTLE_STATUS_FILE || path.join(roleHome, "agentwhisker-status.json");
        const consoleFile = process.env.AGENT_CONSOLE_PET_PYTHON && startupArgs.statusFile;
        const activity = await (0, activity_1.readActivity)({...options, roleHome, roleShuttleFile, consoleFile});
        if (activity.source === "codex" || activity.source === "codex-opencode" || activity.source === "multi") {
            await Promise.all(activity.sessions.map(async session => {
                session.canOpenFolder = (activity.source === "codex" || session.origin === "codex") && Boolean(await projectFolder(session));
            }));
        }
        if (alertsEnabled && appTray && revision === alertRevision) {
            const isManaged = Boolean(process.env.AGENT_CONSOLE_PET_PYTHON && startupArgs.statusFile &&
                options.provider === "json-status" && options.statusFile === startupArgs.statusFile);
            const key = JSON.stringify([activity.source, options.codexHome, activity.statusFile]);
            const changes = taskAlerts.observe(key, activity, isManaged);
            if (changes.length) appTray.displayBalloon({title:"AgentWhisker", noSound:true, respectQuietTime:true,
                content:changes.map(item => t(item.state) + " — " + (item.title || "AgentWhisker")).join("\n")});
        }
        return activity;
    });
    electron_1.ipcMain.handle("project:open-folder", async (_event, sessionId) => {
        if (typeof sessionId !== "string" || !sessionId) return false;
        const activity = await (0, activity_1.readActivity)({provider:"codex", codexHome:getCodexHome(startupArgs)});
        const session = activity.sessions.find(item => item.id === sessionId);
        const folder = session && await projectFolder(session);
        return Boolean(folder) && (await electron_1.shell.openPath(folder)) === "";
    });
    electron_1.ipcMain.handle("status:choose-file", async event => {
        const win = electron_1.BrowserWindow.fromWebContents(event.sender);
        const result = await electron_1.dialog.showOpenDialog(win, {properties:["openFile"], filters:[{name:"JSON", extensions:["json"]}]});
        return result.canceled ? null : result.filePaths[0];
    });
    electron_1.ipcMain.handle("sources:discover", (_event, codexHome) =>
        require("./main/providers/discover.cjs").discoverSources(codexHome));
    electron_1.ipcMain.handle("preferences:focus", event => {
        const child = preferencesWindows.get(event.sender);
        if (!child || child.isDestroyed()) return;
        if (child.isMinimized()) child.restore();
        child.show();
        child.moveTop();
        child.focus();
    });
    electron_1.ipcMain.handle("settings:get", async () => (0, settings_1.readSettings)(path.join(electron_1.app.getPath("userData"), "settings.json")));
    electron_1.ipcMain.handle("settings:update", async (event, patch) => {
        if (patch && Object.hasOwn(patch, "provider")) limitsForEvent(event).setSource((0, providers_1.normalizeProvider)(patch.provider));
        const saved = await (0, settings_1.updateSettings)(path.join(electron_1.app.getPath("userData"), "settings.json"), patch);
        if (patch && ["notifyOnAttention", "provider", "statusFile"].some(key => Object.hasOwn(patch, key))) {
            alertsEnabled = process.platform === "win32" && saved.notifyOnAttention;
            alertRevision++;
            taskAlerts.reset();
        }
        if (patch && Object.hasOwn(patch, "locale")) {
            useLocale(saved.locale);
            updateTrayMenu(electron_1.BrowserWindow.fromWebContents(event.sender));
            return { ...saved, effectiveLocale: labels.locale };
        }
        return saved;
    });
    electron_1.ipcMain.on("window:set-ignore-mouse-events", (event, ignore, options) => {
        const win = electron_1.BrowserWindow.fromWebContents(event.sender);
        if (!win || win.isDestroyed())
            return;
        win.setIgnoreMouseEvents(Boolean(ignore), ignore ? options : undefined);
        linuxPointerForwarders.get(win)?.(Boolean(ignore && options?.forward));
    });
    const grabs = new WeakMap();
    electron_1.ipcMain.on("window:drag", (event, phase, x, y) => {
        const win = electron_1.BrowserWindow.fromWebContents(event.sender);
        if (!win || win.isDestroyed()) return;
        if (phase === "end") { grabs.delete(win); return; }
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        if (phase === "start") {
            const origin = limitsForEvent(event).getBaseBounds();
            grabs.set(win, {x:origin.x - x, y:origin.y - y});
        } else if (phase === "move" && grabs.has(win)) {
            const offset = grabs.get(win);
            limitsForEvent(event).setBasePosition(Math.round(x + offset.x), Math.round(y + offset.y));
        }
    });
    electron_1.ipcMain.on("window:move-by", (event, deltaX, deltaY) => {
        const win = electron_1.BrowserWindow.fromWebContents(event.sender);
        if (!win || win.isDestroyed())
            return;
        const windowLayout = limitsForEvent(event);
        const {x, y} = windowLayout.getBaseBounds();
        const dx = Number(deltaX || 0), dy = Number(deltaY || 0);
        if (Number.isFinite(dx) && Number.isFinite(dy)) windowLayout.setBasePosition(Math.round(x + dx), Math.round(y + dy));
    });
}
function hideWindow(win) {
    if (process.platform === "linux") win.minimize();
    else win.hide();
}

if (process.versions.electron && process.type === "browser") {
    if (process.platform === "linux" && !electron_1.app.commandLine.hasSwitch("ozone-platform")) {
        electron_1.app.commandLine.appendSwitch("ozone-platform", "x11");
    }
    const startupArgs = parseArgs(process.argv.slice(process.defaultApp ? 2 : 1));
    if (startupArgs.userDataDir)
        electron_1.app.setPath("userData", path.resolve(startupArgs.userDataDir));
    if (!electron_1.app.requestSingleInstanceLock()) { electron_1.app.quit(); } else {
    registerIpcHandlers(startupArgs);
    electron_1.app.whenReady().then(async () => {
        const role = process.env.AGENT_CONSOLE_PET_PYTHON && startupArgs.statusFile ? "console" :
            process.argv.includes("--login-start") ? "login" : null;
        const show = await coordinateStartup(electron_1.app, role, () => {
            for (const window of electron_1.BrowserWindow.getAllWindows()) window.hide();
        });
        if (show) await createWindow(startupArgs);
        else electron_1.app.quit();
    }).catch(error => { console.error(error); electron_1.app.exit(1); });
    electron_1.app.on("window-all-closed", () => electron_1.app.quit());
    }
}
