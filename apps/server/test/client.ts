import { exports } from 'cloudflare:workers';
import type { ClientMessage, PlayerView, ServerMessage } from '@inside-job/protocol';
import { ServerMessageSchema } from '@inside-job/protocol';

export async function createRoom(): Promise<{ code: string; playerToken: string }> {
  const res = await exports.default.fetch('http://x/api/rooms', { method: 'POST' });
  if (res.status !== 201) throw new Error(`create failed: ${res.status}`);
  return res.json();
}

/** A test WebSocket client that records every server message, raw and parsed. */
export class TestClient {
  raw: string[] = [];
  messages: ServerMessage[] = [];
  closed: { code: number } | null = null;
  private waiters: (() => void)[] = [];

  private constructor(public ws: WebSocket) {
    ws.addEventListener('message', (e) => {
      this.raw.push(e.data as string);
      this.messages.push(ServerMessageSchema.parse(JSON.parse(e.data as string)));
      this.wake();
    });
    ws.addEventListener('close', (e) => {
      this.closed = { code: e.code };
      this.wake();
    });
  }

  private wake() {
    const w = this.waiters;
    this.waiters = [];
    w.forEach((f) => f());
  }

  static async connect(code: string): Promise<TestClient> {
    const res = await exports.default.fetch(`http://x/api/rooms/${code}/ws`, { headers: { Upgrade: 'websocket' } });
    const ws = res.webSocket;
    if (!ws) throw new Error(`no websocket (${res.status})`);
    ws.accept();
    return new TestClient(ws);
  }

  send(msg: ClientMessage | string) {
    this.ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }

  get view(): PlayerView | null {
    const m = this.messages.findLast((x) => x.type === 'state');
    return m?.type === 'state' ? m.view : null;
  }

  errors(): string[] {
    return this.messages.flatMap((m) => (m.type === 'error' ? [m.code] : []));
  }

  /** Wait until `pred` holds, checking on every incoming message. */
  async until<T>(pred: (c: TestClient) => T | null | undefined | false, timeoutMs = 10_000): Promise<T> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const v = pred(this);
      if (v) return v;
      if (Date.now() > deadline) throw new Error(`timed out; last view: ${JSON.stringify(this.view)}`);
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 50);
      });
    }
  }

  async hello(nickname: string, playerToken?: string) {
    const before = this.messages.length;
    this.send({ type: 'hello', nickname, playerToken });
    return this.until((c) => c.messages.slice(before).find((m) => m.type === 'welcome' || m.type === 'error'));
  }

  close() {
    this.ws.close(1000, 'bye');
  }
}
