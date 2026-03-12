export class ChatQueueManager {
  private readonly tails = new Map<string, Promise<void>>();

  enqueue<T>(chatKey: string, job: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(chatKey) ?? Promise.resolve();
    const current = previous.then(job, job);
    this.tails.set(
      chatKey,
      current.then(
        () => undefined,
        () => undefined,
      ),
    );
    return current;
  }
}
