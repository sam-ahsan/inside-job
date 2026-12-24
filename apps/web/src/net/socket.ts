import { ServerMessageSchema } from '@inside-job/protocol';
import type { ClientMessage, ServerMessage } from '@inside-job/protocol';

export type SocketStatus = 'connecting' | 'open' | 'reconnecting' | 'offline' | 'closed';

const BACKOFF_MS = [500, 1000, 2000, 4000, 8000, 10_000];
const PING_MS = 25_000;
/** Close codes after which reconnecting is pointless. */
const FINAL_CODES = new Set([4403, 4404, 4410]);

/**
 * One WebSocket to a room with automatic reconnect (0.5 s, 1 s, 2 s … capped at 10 s).
 * Sends `hello()` on every (re)connect so the server re-sends a full snapshot.
 */
export class RoomSocket {
  private ws: WebSocket | null = null;
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private stopped = false;

  constructor(
    private code: string,
    private hello: () => ClientMessage,
    private onMessage: (m: ServerMessage) => void,
    private onStatus: (s: SocketStatus, failures: number) => void,
  ) {
    window.addEventListener('online', this.reconnectNow);
    document.addEventListener('visibilitychange', this.onVisible);
  }

  start() {
    this.stopped = false;
    this.open();
  }

  stop() {
    this.stopped = true;
    window.removeEventListener('online', this.reconnectNow);
    document.removeEventListener('visibilitychange', this.onVisible);
    this.clearTimers();
    this.ws?.close(1000, 'bye');
    this.ws = null;
    this.onStatus('closed', 0);
  }

  send(msg: ClientMessage): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  private onVisible = () => {
    if (document.visibilityState === 'visible' && this.ws?.readyState !== WebSocket.OPEN) this.reconnectNow();
  };

  private reconnectNow = () => {
    if (this.stopped || this.ws?.readyState === WebSocket.OPEN || this.ws?.readyState === WebSocket.CONNECTING) return;
    this.attempt = 0;
    this.clearTimers();
    this.open();
  };

  private clearTimers() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.retryTimer = this.pingTimer = null;
  }

  private open() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    this.onStatus(this.attempt === 0 ? 'connecting' : 'reconnecting', this.attempt);
    const ws = new WebSocket(`${proto}://${location.host}/api/rooms/${this.code}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      ws.send(JSON.stringify(this.hello()));
      // Plain "ping" is answered by the Durable Object's auto-response without waking it.
      this.pingTimer = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), PING_MS);
    };
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(e.data as string);
      } catch {
        return;
      }
      const msg = ServerMessageSchema.safeParse(parsed);
      if (!msg.success) {
        console.warn('bad server message', msg.error);
        return;
      }
      if (msg.data.type === 'welcome') {
        this.attempt = 0;
        this.onStatus('open', 0);
      }
      this.onMessage(msg.data);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.clearTimers();
      if (this.stopped || FINAL_CODES.has(e.code)) {
        this.onStatus('closed', this.attempt);
        return;
      }
      const delay = BACKOFF_MS[Math.min(this.attempt, BACKOFF_MS.length - 1)]!;
      this.attempt += 1;
      this.onStatus(navigator.onLine === false ? 'offline' : 'reconnecting', this.attempt);
      this.retryTimer = setTimeout(() => this.open(), delay);
    };
  }
}
