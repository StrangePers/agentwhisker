# Connect Kilo Code and Kimi Code CLI

The exporters write local session state and timestamps under
`~/.agentwhisker/status/`. Session IDs are hashed. Select the matching sources
in **All settings → Agents** in AgentWhisker.

The exporters are in `resources/app/src/integrations` on Windows,
`resources/integrations` on Linux, and `AgentWhisker.app/Contents/Resources/integrations`
on macOS.

## Kilo Code

Add the packaged module to the `plugin` array in your existing Kilo configuration.
Use its actual file URL. For example, on Windows:

```json
{
  "plugin": ["file:///C:/path/to/resources/app/src/integrations/kilo-status.mjs"]
}
```

Keep existing plugins in the array. Restart Kilo CLI or VS Code and start a
session. See [Kilo plugin configuration](https://kilo.ai/docs/automate/extending/plugins).

## Kimi Code CLI

Append the following hook to the user configuration from
[Hooks](https://moonshotai.github.io/kimi-code/en/customization/hooks).
Use the actual absolute path to the packaged script and keep existing hooks.

```toml
[[hooks]]
event = "SessionStart"
command = 'node "C:\path\to\resources\app\src\integrations\kimi-status.cjs"'
timeout = 5
```

Add a separate entry using the same command for each of these events:
`SessionEnd`, `SessionHeartbeat`, `TurnStarted`, `PermissionRequest`,
`PermissionResult`, `Stop`, `StopFailure`, `Interrupt`.
The command requires Node.js in the Kimi process environment. Start a new
session after saving the config. On macOS or Linux use the corresponding
absolute path inside the packaged application.

## Verify the connection

Send a request in the agent. AgentWhisker shows the session while it is working
or waiting. Completing a session clears its live row. If an agent exits
abruptly, its row expires after about two and a half minutes.
