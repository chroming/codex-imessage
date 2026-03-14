# Thinking Toggle Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a per-chat `/thinking on|off` toggle that defaults to off, persists across resets, and conditionally includes parsed reasoning text in outbound iMessage replies.

**Architecture:** Extend the existing router/session binding flow with an `includeThinking` preference, then extend the Codex parser/runner boundary to return `thinkingText` alongside `visibleText`. Reply delivery remains centralized in the dispatcher and decides whether to send only visible output or reasoning plus visible output based on the persisted chat setting.

**Tech Stack:** TypeScript, Vitest, Node.js streams, existing Codex JSONL runner

---

## Chunk 1: Command And State Plumbing

### Task 1: Add thinking commands to the router parser

**Files:**
- Modify: `src/router/commands.ts`
- Test: `test/router/commands.test.ts`

- [ ] **Step 1: Write the failing test**

Add assertions for:

```ts
expect(parseCommand("/thinking on")).toEqual({ kind: "thinking", enabled: true });
expect(parseCommand("/thinking off")).toEqual({ kind: "thinking", enabled: false });
expect(parseCommand("thinking on")).toEqual({ kind: "thinking", enabled: true });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run test/router/commands.test.ts`
Expected: FAIL because `thinking` is not a recognized command kind yet

- [ ] **Step 3: Write minimal implementation**

Update `ParsedCommand` and `parseCommand()` to recognize `thinking on|off` in both slash and legacy bare forms.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- --run test/router/commands.test.ts`
Expected: PASS

### Task 2: Persist the per-chat thinking preference

**Files:**
- Modify: `src/sessions/types.ts`
- Modify: `src/router/dispatcher.ts`
- Modify: `src/runtime/service.ts`
- Modify: `src/runtime/bootstrap.ts`
- Test: `test/runtime/service.test.ts`

- [ ] **Step 1: Write the failing test**

Add service tests that prove:

- `/thinking on` works before the first session exists
- the subsequent reply includes thinking when available
- `/reset` preserves the setting for the next run
- `/thinking off` suppresses thinking again

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run test/runtime/service.test.ts`
Expected: FAIL because bindings do not store or act on `includeThinking`

- [ ] **Step 3: Write minimal implementation**

Add `includeThinking: boolean` to `ChatBinding`, initialize it to `false` for new bindings, preserve it across resets, handle the new command in the dispatcher, and teach reply delivery to conditionally prepend `thinkingText`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- --run test/runtime/service.test.ts`
Expected: PASS

## Chunk 2: Codex Output Parsing

### Task 3: Extend the parser state with reasoning text

**Files:**
- Modify: `src/codex/types.ts`
- Modify: `src/codex/event-parser.ts`
- Test: `test/codex/event-parser.test.ts`

- [ ] **Step 1: Write the failing test**

Add parser coverage for supported reasoning event shapes, for example:

```ts
consumeCodexEventLine(
  state,
  "{\"type\":\"item.completed\",\"item\":{\"type\":\"reasoning\",\"text\":\"Thinking...\"}}",
);
```

and verify that unrelated events are ignored while `visibleText` behavior remains unchanged.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run test/codex/event-parser.test.ts`
Expected: FAIL because parse state does not expose `thinkingText`

- [ ] **Step 3: Write minimal implementation**

Extend the parse state with `thinkingText` and recognize only explicitly supported reasoning item shapes. Unknown shapes must remain no-ops.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- --run test/codex/event-parser.test.ts`
Expected: PASS

### Task 4: Return thinking text from the runner

**Files:**
- Modify: `src/codex/runner.ts`
- Test: `test/codex/runner.test.ts`

- [ ] **Step 1: Write the failing test**

Add a runner test that emits both reasoning and assistant message JSON lines and verifies the resolved result includes both `thinkingText` and `visibleText`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run test/codex/runner.test.ts`
Expected: FAIL because `RunCodexResult` does not yet include `thinkingText`

- [ ] **Step 3: Write minimal implementation**

Return `thinkingText` from `runCodexProcess()`, `runCodexNew()`, and `runCodexResume()` while preserving existing `threadId` and `visibleText` behavior.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- --run test/codex/runner.test.ts`
Expected: PASS

## Chunk 3: Docs And Full Verification

### Task 5: Document the new command and default behavior

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Update docs**

Document:

- `/thinking on`
- `/thinking off`
- default behavior hides thinking
- `thinking on` sends reasoning before the final answer when available

### Task 6: Run full verification

**Files:**
- Verify: whole repo

- [ ] **Step 1: Run tests**

Run: `npm test`
Expected: PASS

- [ ] **Step 2: Run build**

Run: `npm run build`
Expected: PASS
