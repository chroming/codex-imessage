import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { ChatBinding, SessionState } from "./types";

type SessionStoreOptions = {
  statePath: string;
};

const EMPTY_STATE: SessionState = { chats: {} };

export class SessionStore {
  private state: SessionState = EMPTY_STATE;

  constructor(private readonly options: SessionStoreOptions) {}

  async load(): Promise<void> {
    try {
      const raw = await readFile(this.options.statePath, "utf8");
      this.state = JSON.parse(raw) as SessionState;
    } catch (error) {
      const typed = error as NodeJS.ErrnoException;
      if (typed.code === "ENOENT") {
        this.state = { chats: {} };
        return;
      }
      throw error;
    }
  }

  get(chatKey: string): ChatBinding | undefined {
    return this.state.chats[chatKey];
  }

  async upsert(binding: ChatBinding): Promise<void> {
    this.state = {
      chats: {
        ...this.state.chats,
        [binding.chatKey]: binding,
      },
    };
    await this.flush();
  }

  async delete(chatKey: string): Promise<void> {
    const nextChats = { ...this.state.chats };
    delete nextChats[chatKey];
    this.state = { chats: nextChats };
    await this.flush();
  }

  private async flush(): Promise<void> {
    await mkdir(dirname(this.options.statePath), { recursive: true });
    await writeFile(`${this.options.statePath}.tmp`, JSON.stringify(this.state, null, 2));
    await writeFile(this.options.statePath, JSON.stringify(this.state, null, 2));
  }
}
