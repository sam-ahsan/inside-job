import { ROOM_CODE_RE } from '@inside-job/protocol';
import { generateRoomCode } from './room/codes.js';

export { RoomDO } from './room/RoomDO.js';

const json = (data: unknown, status = 200) => Response.json(data, { status });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/api/health') return json({ ok: true, app: 'inside-job' });

    if (path === '/api/rooms' && request.method === 'POST') {
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = generateRoomCode();
        const created = await env.ROOMS.getByName(code).init(code);
        if (created) return json({ code, playerToken: created.playerToken }, 201);
      }
      return json({ error: 'Could not allocate a room code' }, 503);
    }

    const m = path.match(/^\/api\/rooms\/([^/]+)(\/ws)?$/);
    if (m) {
      const code = m[1]!.toUpperCase();
      if (!ROOM_CODE_RE.test(code)) return json({ error: 'Bad room code' }, 400);
      const stub = env.ROOMS.getByName(code);
      if (m[2]) return stub.fetch(request);
      if (request.method === 'GET') return json({ exists: await stub.exists() });
    }

    return json({ error: 'Not found' }, 404);
  },
} satisfies ExportedHandler<Env>;
