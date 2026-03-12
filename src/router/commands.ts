export type ParsedCommand =
  | { kind: "new"; prompt: string }
  | { kind: "reset" }
  | { kind: "status" }
  | { kind: "mode"; mode: "stream" | "final" }
  | { kind: "chunk"; value: number }
  | { kind: "message"; text: string };

export function parseCommand(text: string): ParsedCommand {
  const trimmed = text.trim();

  if (trimmed.startsWith("new ")) {
    return { kind: "new", prompt: trimmed.slice(4).trim() };
  }
  if (trimmed === "reset") {
    return { kind: "reset" };
  }
  if (trimmed === "status") {
    return { kind: "status" };
  }
  if (trimmed === "mode stream") {
    return { kind: "mode", mode: "stream" };
  }
  if (trimmed === "mode final") {
    return { kind: "mode", mode: "final" };
  }
  if (/^chunk\s+\d+$/.test(trimmed)) {
    return { kind: "chunk", value: Number(trimmed.split(/\s+/)[1]) };
  }
  return { kind: "message", text: trimmed };
}
