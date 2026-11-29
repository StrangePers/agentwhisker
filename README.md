<p align="center"><img src="docs/media/agentwhisker.png" width="96" height="96" alt=""></p>

<h1 align="center">AgentWhisker</h1>

<p align="center">See what your coding agents are doing through Kitsu’s animations.</p>

<p align="center"><a href="#downloads-and-compatibility">Downloads</a> · <a href="https://strangepers.github.io/agentwhisker/">Project website</a></p>
<p align="center"><a href="https://strangepers.github.io/agentwhisker/?lang=en">English</a> · <a href="docs/quickstart.es.md">Español</a> · <a href="docs/quickstart.zh-CN.md">简体中文</a> · <a href="docs/quickstart.hi.md">हिन्दी</a></p>

![Kitsu beside an expanded task group and a sample OpenCode question on Windows](docs/media/task-panel-v0.1.14.jpg)

Kitsu rests when your agent is idle, types while it works, waits when a decision is needed, and reacts to errors. She lives in a transparent window on your desktop. Click through the background to keep working in the windows beneath her.

Connect **Codex, Claude Code, OpenCode, or Qwen Code** directly from the gear menu. [Connect your agent](#connect-codex-claude-code-opencode-or-qwen-code).

On Windows, open **Source → Track agents** and check each agent you want Kitsu to follow. If you previously selected **Codex + OpenCode**, both stay selected. The bubble counts active tasks across your sources. A parent with confirmed subtasks occupies one row. Expand it to see the subtasks, with those waiting for a reply first. The parent row shows how many subtasks need a reply. Separate sessions show their source and, when available, their project. Expand **Recent results** to see finished work and patches ready for review.

Codex tracking also recognizes a forked chat whose journal begins with its parent’s metadata. When RoleShuttle-Hybrid reports a task ID, Kitsu can group workers in that task’s worktree under one entry. A separate Codex chat still adds one to the count.

## Meet Kitsu

![Kitsu’s four animations shown side by side: idle, running, waiting for a decision, and error](docs/media/kitsu-states.gif)

**Windows settings.** Open the gear beside Kitsu to change her size, idle animation, or task bubble. Open **All settings** for agent selection, appearance, notifications, and the installed version. Kitsu keeps her position when you open settings or restart on a scaled Windows display.

[Watch the pose and counter transitions](docs/media/pose-and-counter.mp4?v=0.1.14-r2) · [Watch task groups and OpenCode requests](docs/media/task-list.mp4?v=0.1.14-r2)

## Downloads and compatibility

| Platform | Channel | Download or build |
|---|---|---|
| Windows x64 | Stable | [Portable ZIP from GitHub Releases](../../releases/latest) |
| Linux x64 with X11 | Stable | [`tar.gz` from GitHub Releases](../../releases/tag/v0.1.13-linux-x11) |
| macOS on Apple Silicon | Preview | [ZIP containing the `.app` from GitHub Releases](../../releases/tag/v0.1.3-preview.1) |

### Get started on Windows

1. Download the portable **Windows x64** ZIP from the [stable release](../../releases/latest).
2. Extract the whole archive and open **AgentWhisker.exe**.
3. On first launch, click your agent in Kitsu’s settings. Start a session to see her respond. You can also choose a source manually or keep Kitsu on your desktop. To change sources later, open **All settings → Agents**.

The tray menu shows Kitsu, opens all settings, or quits AgentWhisker. **Idle animation** runs continuously by default. Switch it to **Only on events** to keep Kitsu still between tasks. The free download includes Kitsu. Additional characters can be imported from a `.whiskerpack` file in settings.

<details>
<summary>Preview quick settings and the full settings window</summary>

| Quick settings | All settings |
| --- | --- |
| ![Size and idle controls](docs/media/quick-settings.png) | ![Appearance in the standalone settings window](docs/media/full-settings.png) |

</details>

## Windows sign-in and notifications

Starting with [v0.1.6 for Windows](../../releases/tag/v0.1.6), open Kitsu’s settings to start AgentWhisker at sign-in or show quiet notifications when a task needs a reply or fails. Both switches start off. After moving the portable folder, enable sign-in again from its new location. If Agent Console starts the same copy, its companion takes over from the sign-in instance.

## Languages

AgentWhisker is available in English, Spanish, Simplified Chinese, and Hindi. It follows your system language by default and uses English when no supported system language is available. Choose **Language** in the companion settings to override it. Task titles and messages from connected sources stay in their original language.

## Connect Codex, Claude Code, OpenCode, or Qwen Code

Start your coding agent under the same user account as AgentWhisker. Hover over Kitsu, open the gear menu, expand **Source**, and check your agents. AgentWhisker reads the agent's local session state. The source descriptions below reflect the tested Windows release.

| Source | What AgentWhisker reads |
|---|---|
| Codex | Local session records from `CODEX_HOME` or `~/.codex` |
| RoleShuttle | Reads the companion status file in the RoleShuttle profile. Hybrid snapshots with task IDs support worktree grouping. |
| Claude Code | Top-level project session records from `CLAUDE_CONFIG_DIR` or `~/.claude` |
| OpenCode | The local OpenCode service when it is running, or the local session database in read-only mode |
| Qwen Code | Compatible local project session records from `QWEN_RUNTIME_DIR`, `QWEN_HOME`, or `~/.qwen` |

OpenCode's running service exposes pending questions and permission requests. A confirmed request stays in the active count while it remains open, even after a long wait. Expand the request on its session row to read the question or permission details, then respond in OpenCode. The timestamp, when available, shows the last session activity. The transcript sources can show a question when the agent records its input request. Start a session in the agent to populate its source. T3Code remains experimental.

Windows 0.1.17 polls OpenCode requests and shells only in loaded local directories. Viewing past sessions no longer starts their MCP servers. To check a release ZIP with Playwright installed, run `npm run smoke:win -- --zip <path-to-zip>` on Windows.

The expanded task list stays open when you switch to another window. In 0.1.16, when the last active task finishes, the panel collapses after four seconds and reopens when work resumes. An open results section stays visible for reading. Closing the list yourself keeps it closed until you open it again. To keep the list open while idle, turn off **Collapse the list when all tasks finish** under **All settings → Appearance**.

When a Codex task lists **Open project folder** in Kitsu’s task bubble, click its row to open the session’s working directory. The action requires an available local folder. Agent Console tasks can open their chat.

## Subscription limits

Starting with [v0.1.3](../../releases/tag/v0.1.3), choose **Codex** or **OpenCode** under **Source**, then open the limits panel next to Kitsu.

- **Codex** reads limits through the installed Codex CLI when you are signed in with ChatGPT.
- **OpenCode Go** reads the allowance for the workspace connected to the running OpenCode service.

The panel shows the window with the least remaining usage for each provider. Expand the list to see the other windows. Saved values are marked when they become outdated. Set **Limits button** to **Hide** to keep the control off the desktop. Agent Console can supply its own limits and credits.

The gear opens settings beside Kitsu. Near the edge of a screen, the panel can open on the other side.

## Connect a JSON status file

AgentWhisker starts in standalone mode. Pick a JSON status file in settings or pass its path on launch.

```powershell
.\AgentWhisker.exe --status-file=C:\example\status.json
```

A status file can contain `{"state":"running","title":"Building the project"}`. Use `idle`, `running`, `waiting`, or `failed` to set Kitsu’s pose. `review` marks a finished task as Done while Kitsu returns to Idle. Unrecognized and expired statuses use the Idle pose and show an explanation in the task list. For a standalone status file, refresh active entries at least every five minutes while they are current. AgentWhisker uses `updatedAt` when provided and the file modification time otherwise.

With [RoleShuttle](https://github.com/StrangePers/RoleShuttle), your chat can delegate work to an implementer and a reviewer while Kitsu shows the current task state on your desktop. Run `roleshuttle companion --state running` and select the JSON path it prints in AgentWhisker’s settings. When the chat needs your answer, the controller can write `--state waiting` to the same file. [Connection guide](https://github.com/StrangePers/RoleShuttle/blob/v0.1.0a15%2Bgoclosewhisker.1/docs/integrations.md#agentwhisker).

## Build and test

Build on Windows x64 with Node.js 22.13 or newer.

```powershell
npm ci
npm test
npm start
npm run build:win
```

The Windows build is in `dist/AgentWhisker-win32-x64`. For an offline build, pass a pre-extracted Windows x64 Electron distribution matching the version in `package.json`.

```powershell
node scripts/build-win.cjs C:\Tools\electron-win32-x64
```

The desktop smoke tests use temporary profiles. Install Playwright separately and set `PLAYWRIGHT_MODULE` if Node cannot locate the module.

```powershell
$appExe = '.\dist\AgentWhisker-win32-x64\AgentWhisker.exe'
node test/desktop-smoke.cjs $appExe
node test/tasks-smoke.cjs $appExe
```

Build on a native Linux x64 or Apple Silicon host with Node.js 22.13 or newer.

```sh
npm ci --ignore-scripts
npm test
npm run build:desktop
```

- **Linux x64**. Launch `dist/AgentWhisker-linux-x64/AgentWhisker` in an X11 session with a compositor. A tray icon requires desktop tray support. This build targets x64 X11.
- **macOS Apple Silicon**. Run `dist/AgentWhisker-darwin-arm64/AgentWhisker.app` on the Mac that built it. Preview archives are ad hoc signed. A public build with standard Gatekeeper approval requires Developer ID signing and notarization. Intel Macs are outside this preview.

On a configured signing Mac, set `AGENTWHISKER_MAC_SIGN_IDENTITY` to the
Developer ID Application identity and `AGENTWHISKER_MAC_NOTARY_PROFILE` to
the existing notarytool keychain profile. Run `npm run build:desktop` to sign,
notarize, and verify the app with Gatekeeper.

The [desktop previews workflow](../../actions/workflows/desktop-previews.yml) builds and checks each archive on its target OS. The JSON status file provides a way to test all four states without a connected agent.

## Agent Console

Agent Console can launch the companion and supply live task and usage status via its local bridge. The [Windows connection script](integrations/Connect-AgentConsole.ps1) links the installed app resources to the selected Console release. The two launch modes share the character library and keep their own window and source settings. Use `node test/console-smoke.cjs $appExe` to check the bridge with a local Console installation.

## Licenses

Software is distributed under [MIT](LICENSE), with inherited and upstream credits in [NOTICE.md](NOTICE.md). Kitsu, other character artwork, and derived media have [separate artwork terms](ARTWORK.md).
