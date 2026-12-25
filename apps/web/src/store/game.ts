import { create } from 'zustand';
import type { Action } from '@inside-job/engine';
import type { ClientMessage, PlayerView, ServerMessage } from '@inside-job/protocol';
import { RoomSocket } from '../net/socket';
import type { SocketStatus } from '../net/socket';
import { storage } from '../lib/storage';

export interface Toast {
  id: number;
  text: string;
}

/** Why we can no longer talk to the room; shown full-screen. */
export type Fatal = 'notFound' | 'kicked' | 'expired' | 'full' | null;

interface GameStore {
  status: SocketStatus;
  failures: number;
  /** The latest snapshot only. Never keep older ones: past tricks must not be recoverable. */
  view: PlayerView | null;
  toasts: Toast[];
  fatal: Fatal;
  connect(code: string, nickname: string): void;
  disconnect(): void;
  send(msg: ClientMessage): void;
  /** Make a move in the game, as of the state on screen. */
  act(action: Action): void;
  toast(text: string): void;
  dismiss(id: number): void;
}

let socket: RoomSocket | null = null;
let toastId = 0;

export const useGame = create<GameStore>((set, get) => {
  function onMessage(code: string, m: ServerMessage) {
    switch (m.type) {
      case 'welcome':
        storage.setToken(code, m.playerToken);
        set({ fatal: null });
        break;
      case 'state':
        set({ view: m.view });
        for (const e of m.events) {
          if (e.type !== 'hostChanged') continue;
          get().toast(e.seat === m.view.you.seat ? 'You are now the host' : `${m.view.seats[e.seat]?.name} is now the host`);
        }
        break;
      case 'error':
        if (m.code === 'ROOM_NOT_FOUND') set({ fatal: 'notFound' });
        else if (m.code === 'KICKED') set({ fatal: 'kicked' });
        else if (m.code === 'ROOM_FULL') set({ fatal: 'full' });
        // A double tap, or a move that crossed with someone else's: the new state says it all.
        else if (m.code !== 'STALE' && m.code !== 'ALREADY_DONE') get().toast(m.message);
        break;
    }
  }

  return {
    status: 'closed',
    failures: 0,
    view: null,
    toasts: [],
    fatal: null,

    connect(code, nickname) {
      get().disconnect();
      set({ fatal: null, status: 'connecting' });
      const me: RoomSocket = new RoomSocket(
        code,
        () => ({ type: 'hello', nickname, playerToken: storage.token(code) ?? undefined }),
        (m) => {
          if (socket === me) onMessage(code, m);
        },
        (status, failures) => {
          if (socket !== me) return;
          // Closed by the server for good without a reason message: the room expired.
          if (status === 'closed' && get().fatal === null) set({ fatal: 'expired' });
          set({ status, failures });
        },
      );
      socket = me;
      me.start();
    },

    disconnect() {
      const s = socket;
      socket = null;
      s?.stop();
      set({ view: null, status: 'closed' });
    },

    send(msg) {
      if (!socket?.send(msg)) get().toast('Not connected. Reconnecting…');
    },

    act(action) {
      const { view } = get();
      if (view) get().send({ type: 'game', step: view.step, action });
    },

    toast(text) {
      const id = ++toastId;
      set({ toasts: [...get().toasts.slice(-3), { id, text }] });
      setTimeout(() => get().dismiss(id), 2600);
    },

    dismiss(id) {
      set({ toasts: get().toasts.filter((t) => t.id !== id) });
    },
  };
});
