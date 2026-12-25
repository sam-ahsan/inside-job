import { DurableObject } from 'cloudflare:workers';
import { ClientMessageSchema } from '@inside-job/protocol';
import type { RoomEvent, ServerMessage } from '@inside-job/protocol';
import { buildView, handleAlarm, handleDisconnect, handleMessage, initRoom, newRoom, nextAlarm } from '@inside-job/room';
import type { Ctx, Effects, RoomState } from '@inside-job/room';
import { generateToken, random32 } from './codes.js';
import { MAX_STRIKES, newBucket, take } from './ratelimit.js';
import type { Bucket } from './ratelimit.js';

/** Survives hibernation via serializeAttachment. */
interface Attachment {
  token: string | null;
  bucket: Bucket;
}

/** One room. All rules live in `@inside-job/room`; this class does sockets, storage and the alarm. */
export class RoomDO extends DurableObject<Env> {
  /** Lazily loaded from SQLite; undefined = not loaded yet, null = no room. */
  private room: RoomState | null | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.createTable();
    // Keepalives are answered by the runtime without waking the object or counting as requests.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  private createTable(): void {
    this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL)');
  }

  private ctxNow(): Ctx {
    return { now: Date.now(), timerScale: Number(this.env.TIMER_SCALE || 1), newToken: generateToken, random32 };
  }

  private load(): RoomState | null {
    if (this.room !== undefined) return this.room;
    const row = this.ctx.storage.sql.exec<{ json: string }>('SELECT json FROM room WHERE id = 1').toArray()[0];
    this.room = row ? (JSON.parse(row.json) as RoomState) : null;
    return this.room;
  }

  private async save(room: RoomState): Promise<void> {
    try {
      this.ctx.storage.sql.exec('INSERT INTO room (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json', JSON.stringify(room));
      this.room = room;
      await this.ctx.storage.setAlarm(nextAlarm(room));
    } catch (e) {
      // Handlers edit the room in place, so go back to what is stored.
      this.room = undefined;
      throw e;
    }
  }

  // --- RPC from the Worker -----------------------------------------------------------------

  /** Create the room. Returns the creator's token, or null if the code is already in use. */
  async init(code: string): Promise<{ playerToken: string } | null> {
    if (this.load()) return null;
    const playerToken = generateToken();
    const room = newRoom(code, playerToken);
    initRoom(room, this.ctxNow());
    await this.save(room);
    return { playerToken };
  }

  async exists(): Promise<boolean> {
    return this.load() !== null;
  }

  // --- WebSockets ----------------------------------------------------------------------------

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ token: null, bucket: newBucket(Date.now()) } satisfies Attachment);
    if (!this.load()) this.rejectNoRoom(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const att = ws.deserializeAttachment() as Attachment;
    const allowed = take(att.bucket, Date.now());
    ws.serializeAttachment(att);
    if (!allowed) {
      this.send(ws, { type: 'error', code: 'RATE_LIMITED', message: 'Slow down' });
      if (att.bucket.strikes >= MAX_STRIKES) ws.close(4429, 'rate limited');
      return;
    }

    const room = this.load();
    if (!room) return this.rejectNoRoom(ws);

    let parsed: unknown;
    try {
      parsed = JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data));
    } catch {
      parsed = null;
    }
    const msg = ClientMessageSchema.safeParse(parsed);
    if (!msg.success) {
      this.send(ws, { type: 'error', code: 'BAD_MESSAGE', message: 'Malformed message' });
      return;
    }
    await this.apply(room, handleMessage(room, att.token, msg.data, this.ctxNow()), ws);
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    await this.onSocketGone(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.onSocketGone(ws);
  }

  private async onSocketGone(ws: WebSocket): Promise<void> {
    const token = this.tokenOf(ws);
    const room = this.load();
    if (!token || !room) return;
    const stillHere = this.socketsFor(token).some((o) => o !== ws && o.readyState === WebSocket.OPEN);
    if (!stillHere) await this.apply(room, handleDisconnect(room, token, this.ctxNow()));
  }

  override async alarm(): Promise<void> {
    const room = this.load();
    if (!room) return;
    const effects = handleAlarm(room, this.ctxNow());
    await this.apply(room, effects);
    // Nothing was due (a repeated or early alarm): wait for the next deadline.
    if (!effects.changed && !effects.deleteRoom) await this.ctx.storage.setAlarm(nextAlarm(room));
  }

  // --- Effects ---------------------------------------------------------------------------------

  /** Save first; only then tell anyone. */
  private async apply(room: RoomState, effects: Effects, sender?: WebSocket): Promise<void> {
    if (effects.deleteRoom) {
      for (const ws of this.ctx.getWebSockets()) ws.close(4410, 'room expired');
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      // deleteAll drops the table too, and this object may be asked to host a new room.
      this.createTable();
      this.room = null;
      return;
    }
    if (effects.changed) await this.save(room);
    if (sender) {
      if (effects.attachToken) this.attach(sender, effects.attachToken);
      for (const r of effects.replies) this.send(sender, r);
      if (effects.resend) this.sendState(sender, room, []);
    }
    for (const token of effects.kick) {
      for (const ws of this.socketsFor(token)) {
        this.attach(ws, null);
        this.send(ws, { type: 'error', code: 'KICKED', message: 'You left or were removed from the room' });
        ws.close(4403, 'kicked');
      }
    }
    if (effects.changed) for (const ws of this.ctx.getWebSockets()) this.sendState(ws, room, effects.events);
  }

  private rejectNoRoom(ws: WebSocket): void {
    this.send(ws, { type: 'error', code: 'ROOM_NOT_FOUND', message: 'That room does not exist or has expired' });
    ws.close(4404, 'room not found');
  }

  private tokenOf(ws: WebSocket): string | null {
    return (ws.deserializeAttachment() as Attachment | null)?.token ?? null;
  }

  private attach(ws: WebSocket, token: string | null): void {
    ws.serializeAttachment({ ...(ws.deserializeAttachment() as Attachment), token } satisfies Attachment);
  }

  private socketsFor(token: string): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => this.tokenOf(ws) === token);
  }

  private sendState(ws: WebSocket, room: RoomState, events: RoomEvent[]): void {
    const view = buildView(room, this.tokenOf(ws), Date.now());
    if (view) this.send(ws, { type: 'state', view, events });
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Socket already closing; the close handler will clean up.
    }
  }
}
