# Thinking Toggle Design

## Summary

Add a per-chat `/thinking on|off` command that controls whether Codex reasoning text is sent back over iMessage. The default remains off. When thinking is off, the bridge behaves as it does today and sends only the final visible answer. When thinking is on, the bridge sends both reasoning text and the final visible answer, while still respecting the existing reply mode and chunking settings.

## Current State

The current bridge only parses `agent_message` items into `visibleText` and sends that text back to iMessage. There is no separate reasoning/thinking path in the parser, runner result type, session binding, or router delivery flow.

Implication:

- default behavior already hides thinking
- `/thinking on` requires new parser support, not just a router command

## Goals

- Keep thinking output disabled by default.
- Let each iMessage chat opt into reasoning output with `/thinking on`.
- Persist the setting per chat, like reply mode and chunk size.
- Continue to honor `/mode stream` and `/chunk <n>` for the final visible answer.
- When thinking is enabled, send both reasoning text and final visible answer.

## Non-Goals

- Changing Codex CLI output format.
- Making thinking visibility a global-only setting.
- Building a separate transport channel for reasoning.
- Streaming partial reasoning in real time before the Codex process exits.

## Approaches Considered

### 1. Full end-to-end support

Add a persisted chat preference, extend Codex event parsing to collect reasoning text separately from visible answer text, and update reply delivery to include reasoning conditionally.

Pros:

- matches the desired UX
- keeps behavior consistent across chats and restarts
- isolates parser, runner, and router responsibilities cleanly

Cons:

- depends on Codex `--json` exposing reasoning-related events in a stable enough shape
- requires cross-cutting test updates

### 2. Router-only toggle placeholder

Add `/thinking on|off` and persist the setting, but do not change the parser or runner.

Pros:

- small change

Cons:

- the feature appears broken because nothing extra is ever sent
- does not meet the stated goal

### 3. Global config switch

Expose thinking visibility only in static config.

Pros:

- smallest implementation surface

Cons:

- does not support per-chat control
- does not satisfy the requested on-demand toggle

## Decision

Use approach 1.

The design should extend the existing architecture at the natural boundaries:

- command parsing owns `/thinking on|off`
- chat binding owns persisted preference state
- Codex parser owns separation between reasoning text and visible answer text
- router delivery owns conditional inclusion of reasoning in outbound messages

## Detailed Design

### Command surface

Add two new slash commands:

- `/thinking on`
- `/thinking off`

Behavior:

- commands work even when the chat has no active Codex session yet
- the setting is stored immediately in the chat binding
- the router replies with a short confirmation message

Backward compatibility:

- bare `thinking on` and `thinking off` can remain accepted, following the current compatibility approach for slash commands

### Session state

Extend `ChatBinding` with a persisted boolean field:

- `includeThinking: boolean`

Default value:

- `false` for newly created bindings

Reset behavior:

- keep the current per-chat preference preservation model
- `/reset` clears the active session id but preserves `replyMode`, `streamChunkChars`, `cwd`, and `includeThinking`

Rationale:

- this matches the recently introduced behavior where preference commands can be set before the first session exists
- it avoids surprising loss of chat-level settings

### Codex parser and runner

Extend the parse state and run result to track two independent buffers:

- `thinkingText`
- `visibleText`

The parser continues to accumulate final assistant text exactly as it does today. In addition, it recognizes reasoning-related JSON events, if present, and appends their text into `thinkingText`.

Implementation constraint:

- reasoning support must be driven by observed event shapes in tests
- if a line does not match a known reasoning event, it is ignored
- unknown events must not break existing visible-text parsing

Failure mode:

- if reasoning events are absent, `thinkingText` remains empty and `/thinking on` simply sends the final visible answer

This is acceptable because the bridge should degrade safely when Codex does not emit reasoning in the expected format.

### Reply delivery

Current behavior:

- only `visibleText` is sent
- `stream` mode chunks the text with `chunkReply`
- `final` mode sends one message

New behavior:

- when `includeThinking` is `false`, keep current behavior exactly
- when `includeThinking` is `true`, build an outbound sequence of:
  - thinking text, if non-empty
  - visible answer text, if non-empty

Delivery rules:

- `final` mode sends each section as a single message
- `stream` mode chunks each section independently using the existing chunk size
- thinking and visible answer stay in order

Message framing:

- prefix the reasoning section with a short label such as `Thinking:` only if needed for readability
- avoid heavy formatting; iMessage replies should stay compact

### Testing

Add or update tests in four areas:

1. command parsing
   - `/thinking on`
   - `/thinking off`
   - optional bare-command compatibility
2. runtime service / dispatcher
   - can set thinking before the first session exists
   - persists per chat
   - respects thinking off by sending only visible answer
   - respects thinking on by sending reasoning first and visible answer second
   - keeps stream chunking behavior for visible answer
3. Codex event parser
   - continues to capture visible assistant text
   - captures reasoning text from supported event shapes
   - ignores unrelated JSON events safely
4. runner integration
   - exposes `thinkingText` in `RunCodexResult`

## Risks

- The main uncertainty is the exact reasoning event shape emitted by `codex exec --json`.
- If the CLI does not expose reasoning text in machine-readable events, the toggle can still be stored and respected, but there will be no extra content to send.
- Because current execution is completion-based rather than live-streaming from the child process to iMessage, "thinking on" means "include captured reasoning in the final outbound sequence", not true live incremental reasoning.

## Implementation Outline

1. Extend command parsing and tests for `/thinking on|off`.
2. Add `includeThinking` to session types and binding creation paths.
3. Extend Codex parse state and runner result types with `thinkingText`.
4. Add parser tests for observed reasoning event shapes.
5. Update reply delivery to conditionally include reasoning text.
6. Update README command documentation and defaults.

## Open Question

Before implementation, the first concrete task should verify the actual `codex exec --json` reasoning event shape used by this environment. The parser should target only the shapes we can reproduce in tests.
