# codex-imessage

Local macOS bridge that connects iMessage to the local `codex` CLI.

`codex-imessage` is intended for local, self-hosted use on a Mac that already has access to Messages.app and the Codex CLI.

## What it does

- receives inbound iMessage messages through `imsg rpc`
- maps each chat to a Codex session
- supports explicit session commands:
  - `/new <prompt>`
  - `/reset`
  - `/status`
  - `/mode stream`
  - `/mode final`
  - `/chunk <n>`
  - `/thinking on`
  - `/thinking off`
- sends the Codex result back over iMessage

## Requirements

- macOS with Messages.app signed in
- `imsg` installed and able to access Messages
- local `codex` CLI installed and authenticated
- Node.js 20+

The process context running this service must already have:

- Full Disk Access for Messages database access
- Automation permission to control Messages.app

## Privacy And Safety

- This project reads from the local Messages database and can send replies through Messages.app.
- Use a dedicated local config file and do not commit `config/config.json`.
- Avoid sharing real chat data, local database paths, or Codex transcripts in issues and pull requests.

## Install

```bash
npm install
```

## Configure

Copy the example config and edit the paths:

```bash
mkdir -p config
cp config/config.example.json config/config.json
```

Fields:

- `imessage.cliPath`: path or command name for `imsg`
- `imessage.dbPath`: your local Messages database path
- `service.statePath`: where chat bindings are persisted
- `codex.bin`: path or command name for `codex`
- `codex.cwd`: default working directory for new sessions
- `codex.args`: extra CLI arguments passed to Codex
- `reply.defaultMode`: `final` or `stream`
- `reply.defaultStreamChunkChars`: stream chunk threshold

## Run

```bash
node --import tsx src/index.ts --config config/config.json
```

Help:

```bash
node --import tsx src/index.ts --help
```

## Development

Run the test suite:

```bash
npm test
```

## Chat commands

Start a new Codex session:

```text
/new fix the failing tests in this repo
```

Continue the current session:

```text
add coverage for the parser too
```

Reset the current chat binding:

```text
/reset
```

Switch to streaming replies:

```text
/mode stream
/chunk 120
```

Switch back to final-only replies:

```text
/mode final
```

Show or hide thinking output for the current chat:

```text
/thinking on
/thinking off
```

## Notes

- chat bindings are stored on disk at `service.statePath`
- a `reset` clears the local binding but does not delete Codex history
- per-chat work is serialized through an in-process queue
- reply chunking only affects outbound iMessage delivery
- thinking output is hidden by default and can be enabled per chat

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for development and pull request guidance.

## Security

See [SECURITY.md](./SECURITY.md) for responsible disclosure guidance.
