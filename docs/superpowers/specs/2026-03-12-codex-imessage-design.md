# Codex iMessage Bridge Design

## Summary

Build a local macOS bridge that connects iMessage to the local `codex` CLI. A user sends an iMessage to a dedicated account, the bridge receives it through `imsg rpc`, routes it into a chat-scoped Codex session, executes the prompt in the configured working directory, and sends the result back over iMessage.

The design follows the latest `openclaw` legacy iMessage integration pattern for transport:

- spawn `imsg rpc`
- consume JSON-RPC notifications from stdout
- issue JSON-RPC `send` requests for replies

The execution layer is intentionally smaller than OpenClaw. Instead of reproducing its full agent runtime, this project provides a focused chat-to-Codex bridge with durable session bindings, per-chat run queues, and configurable reply delivery.

## Goals

- Receive inbound iMessage text from a configured bot account on the same macOS machine.
- Support explicit session lifecycle with `new <prompt>` and `reset`.
- Bind each iMessage chat to one active Codex session at a time.
- Continue existing Codex sessions on ordinary follow-up messages.
- Queue messages per chat when a prior Codex run is still executing.
- Support reply delivery in two modes:
  - stream mode: send every N characters while the run is producing output
  - final mode: send the final response after the run completes
- Keep the working directory configurable.
- Keep the first version single-account and single-config.

## Non-Goals

- Multi-account iMessage support.
- Group chat authorization or mention gating.
- Attachment ingestion or multimodal prompts in v1.
- Full OpenClaw command surface.
- Cross-machine deployment.
- Persistent long-lived interactive PTY sessions for Codex.

## Constraints And Assumptions

- The bridge runs on the same macOS machine as:
  - Messages.app
  - `imsg`
  - `codex`
- Messages is already signed in to the dedicated account.
- The process context has the macOS permissions required by `imsg` and Messages automation.
- `codex` is available on `PATH`.
- The local Codex CLI supports:
  - `codex exec --json`
  - `codex exec resume <session_id> <prompt> --json`
- The bridge is responsible for serializing runs per chat; the Codex CLI itself is treated as stateless between individual invocations except for persisted session ids.

## External References

- OpenClaw upstream reference commit:
  - `688e3f086395694a65e88457a3fa3ba4e0a3b74f`
- Relevant upstream modules reviewed:
  - `src/imessage/client.ts`
  - `src/imessage/send.ts`
  - `src/imessage/monitor/monitor-provider.ts`
  - `src/imessage/monitor/inbound-processing.ts`
  - `src/imessage/monitor/parse-notification.ts`

## High-Level Architecture

The service is a single Node.js process with five focused modules.

### 1. iMessage RPC client

Responsibilities:

- spawn `imsg rpc`
- parse line-delimited JSON-RPC messages
- expose request/response calls for outbound sends
- forward inbound notifications to the router
- restart the child when it exits unexpectedly

Notes:

- This mirrors the structure of OpenClaw's `IMessageRpcClient`.
- V1 only needs the subset required for inbound notifications and outbound text replies.

### 2. Inbound router

Responsibilities:

- validate the notification payload
- drop reflected/self messages (`is_from_me`)
- normalize the chat identity
- parse command versus ordinary follow-up text
- load and mutate chat binding state
- enqueue work for the chat worker

### 3. Session store

Responsibilities:

- persist chat-to-session bindings
- persist chat-specific reply preferences
- persist in-flight metadata needed across restarts

Storage shape:

- one JSON file on disk for service config-adjacent runtime state
- atomic write strategy: write temp file then rename
- v1 persists bindings and last-known run metadata, but not the live in-memory queue payloads

Minimum record shape per chat:

- `chatKey`
- `chatId`, `chatGuid`, `chatIdentifier` when available
- `codexSessionId`
- `cwd`
- `replyMode`
- `streamChunkChars`
- `createdAt`
- `updatedAt`
- `lastRunStatus`
- `lastRunStartedAt`
- `lastRunFinishedAt`

### 4. Chat worker / queue manager

Responsibilities:

- maintain one FIFO queue per chat
- guarantee only one Codex run per chat at a time
- execute enqueued tasks in order
- keep failures isolated to the affected chat

Queue semantics:

- default policy is `queue`
- ordinary follow-up messages are enqueued behind the current run
- `new <prompt>` updates the binding first, then enqueues the initial prompt for the new session
- `reset` removes the binding but does not kill an already running process in v1

### 5. Codex runner

Responsibilities:

- create a new Codex session using `codex exec --json`
- extract the returned session/thread id from JSON events
- continue a prior session using `codex exec resume <session_id> <prompt> --json`
- translate Codex event streams into reply chunks and final status
- spawn Codex processes with the desired working directory via the process `cwd`, not by relying on a resume-specific CLI flag

Observed Codex CLI behavior used by this design:

- new runs emit `{"type":"thread.started","thread_id":"..."}`
- non-interactive runs emit JSONL event records when `--json` is enabled
- completed assistant messages are available as `item.completed` records with an `agent_message`
- human-readable diagnostics may still appear on `stderr`; only `stdout` should be treated as the machine-readable event channel

## Chat Identity Model

Each inbound iMessage must resolve to a stable `chatKey`.

Resolution order:

1. `chat_id:<number>` when `chat_id` exists
2. `chat_guid:<guid>` when `chat_guid` exists
3. `chat_identifier:<identifier>` when `chat_identifier` exists
4. hard failure if none exist

Rationale:

- `openclaw` supports several target forms because iMessage identifiers vary by thread type
- the bridge needs one deterministic key for binding and queue ownership

## Command Protocol

Only explicit text commands control session lifecycle.

### `new <prompt>`

Behavior:

- require non-empty prompt
- create a new Codex session binding for the current chat
- use the configured default `cwd`
- optionally allow a future override syntax, but not in v1
- immediately acknowledge that a new session is starting
- enqueue the prompt as the first run for that session
- once `thread.started` arrives, persist the session id and optionally send a second acknowledgement with the short id

Result:

- old binding is replaced
- old local binding state is discarded
- prior Codex session files remain on disk; the bridge simply stops using them

### Ordinary text

Behavior:

- if a binding exists, enqueue the text as a continuation prompt to that session
- if no binding exists, reply with guidance: `current chat has no active session; send 'new <task>'`

### `reset`

Behavior:

- remove the active binding for the current chat
- reply with confirmation
- do not terminate already running Codex work in v1

### `status`

Behavior:

- report whether the chat currently has a session binding
- include current reply mode, chunk size, cwd, and queue depth
- include whether a run is currently active

### `mode stream`

Behavior:

- set the current chat's reply mode to stream

### `mode final`

Behavior:

- set the current chat's reply mode to final

### `chunk <n>`

Behavior:

- update the stream chunk threshold for the current chat
- validate integer bounds
- recommended v1 bounds: `50 <= n <= 2000`

## Execution Flow

### New session flow

1. inbound iMessage notification arrives
2. router validates message payload and drops self echoes
3. router parses `new <prompt>`
4. session store writes a fresh binding record with empty run state and no `codexSessionId` yet
5. reply sender emits a `starting new session` acknowledgement message
6. chat worker enqueues the first run
7. worker launches `codex exec --json <prompt>` with the configured `cwd`
8. runner captures `thread.started.thread_id` and updates the binding with the Codex session id
9. reply sender may emit a second acknowledgement containing the short session id
10. runner observes output events and forwards them to the reply streamer
11. final completion or error status is persisted to the session store

### Existing session flow

1. inbound ordinary text arrives
2. router resolves existing binding
3. worker enqueues follow-up work
4. worker launches `codex exec resume <session_id> <prompt> --json` with the child process `cwd` set from the binding
5. runner streams or buffers output according to chat settings
6. worker marks the run complete and advances the queue

## Reply Delivery Design

Reply delivery is chat-scoped and configurable.

### Stream mode

Behavior:

- accumulate visible output characters from Codex events
- emit one iMessage every `streamChunkChars`
- preserve any trailing partial buffer and flush it on completion

Rules:

- only user-visible text is streamed
- internal command traces or raw JSON events are never forwarded to iMessage
- stderr is treated as diagnostic text and only sent if it contributes to the final user-visible failure summary

### Final mode

Behavior:

- buffer visible output for the run
- send it only after the run completes
- split oversized messages into multiple iMessages using a conservative chunking strategy

### Optional progress notices

Configurable defaults:

- `sendStartNotice`: whether to send `started` acknowledgements
- `longRunNoticeSeconds`: if exceeded without completion, send `still running`

## Codex Event Mapping

The runner must separate transport events from user-visible content.

Event handling rules for v1:

- `thread.started`
  - capture `thread_id` as the session id for new sessions
- `item.completed` with `item.type === "agent_message"`
  - append `item.text` to the visible output buffer
- `item.completed` with `item.type === "command_execution"`
  - do not forward raw shell output to iMessage
  - keep for logs only
- `turn.completed`
  - mark success
- process exit with non-zero code
  - mark failure
  - send a compact failure summary

This intentionally optimizes for clean iMessage replies instead of mirroring the full Codex transcript format.

Transport notes:

- parse JSON events from `stdout` only
- treat `stderr` as diagnostics, not as part of the event stream
- tolerate malformed or non-JSON `stderr` lines without failing the run parser

## Configuration Model

V1 uses a single local config file, for example `config/config.json` or `config/config.toml`. Exact file format is an implementation choice, but the schema must cover:

- `imessage.cliPath`
- `imessage.dbPath`
- `service.statePath`
- `codex.bin`
- `codex.cwd`
- `codex.args`
- `reply.defaultMode`
- `reply.defaultStreamChunkChars`
- `reply.maxMessageChars`
- `reply.sendStartNotice`
- `reply.longRunNoticeSeconds`
- `logging.level`

Recommended v1 behavior:

- keep config explicit and small
- fail fast at startup when required paths are missing
- run startup preflight checks for `imsg` availability, configured `dbPath`, `codex` availability, and configured `cwd`

## Process And Failure Handling

### `imsg` failures

- if `imsg rpc` exits, log the failure and restart with backoff
- pending outbound sends during downtime fail fast and surface in logs
- inbound processing resumes after reconnect

### `codex` failures

- missing binary, invalid session id, invalid cwd, auth errors, or process crashes produce a concise iMessage error
- the failing run is marked complete with `failed`
- the queue continues to the next item

### Store corruption

- if the state file cannot be parsed, move it aside with a timestamp suffix and start from an empty state
- log a high-severity warning

### Restart behavior

- bindings survive restarts because they are persisted
- active child processes do not survive restarts
- queued yet-unprocessed messages are not replayed in v1
- after restart, the next inbound chat message resumes from the stored binding if a `codexSessionId` exists

## Logging

Structured logs are sufficient for v1.

Every run should log:

- `chatKey`
- `queueDepth`
- `codexSessionId`
- `cwd`
- `commandKind` (`new`, `continue`, `reset`, `status`, `mode`, `chunk`)
- `runStartedAt`
- `runFinishedAt`
- `status`

Sensitive content policy:

- do not log full prompt bodies by default
- do not log full assistant output by default

## Security Considerations

- only local machine execution is supported in v1
- only one dedicated iMessage account is assumed
- commands are explicit, reducing accidental task execution
- `cwd` must be validated against an existing directory before run dispatch
- shell command construction must use argument arrays, never inline shell interpolation
- the bridge must never forward arbitrary Codex JSON events directly to iMessage

## Test Strategy

Tests should cover behavior, not only parsing.

### Unit tests

- iMessage notification parsing
- chat key resolution
- command parsing
- state store load/save and corruption recovery
- queue scheduling semantics
- Codex JSON event to visible-text mapping
- stream chunking and final chunking

### Integration-style tests with mocks

- inbound `new <prompt>` creates binding and schedules a new run
- ordinary follow-up resumes the stored session id
- `reset` clears the binding
- queued follow-up runs execute after the first completes
- stream mode emits chunked sends
- final mode emits only the final reply
- `thread.started` updates the stored session id
- Codex process failure returns a clean error message
- `imsg rpc` reconnect path re-subscribes and continues processing

## Proposed Directory Layout

```text
src/
  config/
    schema.ts
    load.ts
  codex/
    event-parser.ts
    runner.ts
  imessage/
    client.ts
    notification.ts
    send.ts
  router/
    commands.ts
    dispatcher.ts
  runtime/
    service.ts
  sessions/
    queue.ts
    store.ts
    types.ts
  utils/
    logger.ts
test/
  codex/
  imessage/
  router/
  runtime/
  sessions/
```

## Open Questions Deferred From V1

- Should `reset` eventually stop an active run?
- Should `new` support per-message `cwd` overrides?
- Should attachments be converted into prompt inputs?
- Should there be an operator-only allowlist for authorized senders?
- Should chat state be exposed through a small local admin CLI?

## Recommended V1 Delivery

Implement the smallest reliable vertical slice:

1. startup config validation
2. `imsg rpc` client
3. session store
4. `new`, ordinary continuation, and `reset`
5. single-chat queueing
6. `codex exec --json` and `codex exec resume --json`
7. final reply mode
8. stream reply mode
9. `status`, `mode`, and `chunk`

This ordering gets the end-to-end loop working early, then adds operator conveniences after the core path is proven.
