import { spawn as nodeSpawn } from "node:child_process";
import { createInterface } from "node:readline";
import { consumeCodexEventLine, createCodexParseState } from "./event-parser";
import type { RunCodexResult } from "./types";

type SpawnedProcess = {
  stdout: NodeJS.ReadableStream;
  stderr: NodeJS.ReadableStream;
  stdin: NodeJS.WritableStream;
  on(event: "close", listener: (code: number | null) => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
};

type SpawnFn = (
  command: string,
  args: string[],
  options: { cwd: string; stdio: ["pipe", "pipe", "pipe"] },
) => SpawnedProcess;

type RunCodexNewParams = {
  prompt: string;
  cwd: string;
  codexBin: string;
  extraArgs: string[];
  spawn?: SpawnFn;
};

type RunCodexResumeParams = {
  sessionId: string;
  prompt: string;
  cwd: string;
  codexBin: string;
  extraArgs: string[];
  spawn?: SpawnFn;
};

async function runCodexProcess(params: {
  command: string;
  args: string[];
  cwd: string;
  spawn?: SpawnFn;
}): Promise<RunCodexResult> {
  const spawn = params.spawn ?? nodeSpawn;
  const child = spawn(params.command, params.args, {
    cwd: params.cwd,
    stdio: ["pipe", "pipe", "pipe"],
  });
  const state = createCodexParseState();
  const stdout = createInterface({ input: child.stdout });

  stdout.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return;
    }
    consumeCodexEventLine(state, trimmed);
  });

  return await new Promise<RunCodexResult>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) => {
      stdout.close();
      if (code !== 0) {
        reject(new Error(`codex exited with code ${code ?? "unknown"}`));
        return;
      }
      resolve({
        threadId: state.threadId,
        thinkingText: state.thinkingText,
        visibleText: state.visibleText,
      });
    });
  });
}

export async function runCodexNew(params: RunCodexNewParams): Promise<RunCodexResult> {
  return await runCodexProcess({
    command: params.codexBin,
    args: ["exec", "--json", ...params.extraArgs, params.prompt],
    cwd: params.cwd,
    spawn: params.spawn,
  });
}

export async function runCodexResume(params: RunCodexResumeParams): Promise<RunCodexResult> {
  return await runCodexProcess({
    command: params.codexBin,
    args: ["exec", "resume", "--json", ...params.extraArgs, params.sessionId, params.prompt],
    cwd: params.cwd,
    spawn: params.spawn,
  });
}
