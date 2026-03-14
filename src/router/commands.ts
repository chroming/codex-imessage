export type ParsedCommand =
  | { kind: "new"; prompt: string }
  | { kind: "reset" }
  | { kind: "status" }
  | { kind: "mode"; mode: "stream" | "final" }
  | { kind: "chunk"; value: number }
  | { kind: "thinking"; enabled: boolean }
  | { kind: "message"; text: string };

export function parseCommand(text: string): ParsedCommand {
  const trimmed = text.trim();
  const normalized = trimmed.startsWith("/") ? trimmed.slice(1) : trimmed;

  if (normalized.startsWith("new ")) {
    return { kind: "new", prompt: normalized.slice(4).trim() };
  }
  if (normalized === "reset") {
    return { kind: "reset" };
  }
  if (normalized === "status") {
    return { kind: "status" };
  }
  if (normalized === "mode stream") {
    return { kind: "mode", mode: "stream" };
  }
  if (normalized === "mode final") {
    return { kind: "mode", mode: "final" };
  }
  if (/^chunk\s+\d+$/.test(normalized)) {
    return { kind: "chunk", value: Number(normalized.split(/\s+/)[1]) };
  }
  if (normalized === "thinking on") {
    return { kind: "thinking", enabled: true };
  }
  if (normalized === "thinking off") {
    return { kind: "thinking", enabled: false };
  }
  return { kind: "message", text: trimmed };
}
