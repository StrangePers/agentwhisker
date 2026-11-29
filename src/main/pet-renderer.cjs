"use strict";
const fs = require("node:fs");
const path = require("node:path");

function watchPetRenderer(win, app, load) {
    let unavailable = false;
    let loading;
    let lastAutomaticAttempt = -Infinity;
    let stopping = false;
    const stop = () => { stopping = true; };
    app.once("before-quit", stop);
    win.once("closed", () => {
        stop();
        app.removeListener("before-quit", stop);
    });

    function restore() {
        if (loading) return loading;
        if (!unavailable || stopping) return Promise.resolve();
        unavailable = false;
        loading = load().catch(error => {
            unavailable = true;
            console.error("Could not restore the pet renderer", error);
        }).finally(() => { loading = undefined; });
        return loading;
    }

    win.webContents.on("render-process-gone", (_event, {reason, exitCode}) => {
        if (stopping) return;
        unavailable = true;
        const now = Date.now();
        try {
            fs.writeFileSync(path.join(app.getPath("userData"), "last-renderer-exit.json"),
                JSON.stringify({time:new Date(now).toISOString(), reason, exitCode}) + "\n");
        } catch (error) { console.error("Could not record renderer exit", error); }
        // A repeatedly failing renderer stays recoverable from the tray.
        if (now - lastAutomaticAttempt < 60000) return;
        lastAutomaticAttempt = now;
        void restore();
    });

    return async command => {
        if (stopping) return;
        if (win.isMinimized()) win.restore();
        win.show();
        win.focus();
        await restore();
        if (command && !stopping && !unavailable) win.webContents.send("console:command", command);
    };
}

module.exports = {watchPetRenderer};
