// localStorage can throw (private mode, blocked storage); every access is guarded.
function get(key: string): string | null {
  try {
    return localStorage.getItem(`inside-job:${key}`);
  } catch {
    return null;
  }
}

function set(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(`inside-job:${key}`);
    else localStorage.setItem(`inside-job:${key}`, value);
  } catch {
    // Not persisted; the session still works until reload.
  }
}

export const storage = {
  nickname: () => get('nickname') ?? '',
  setNickname: (v: string) => set('nickname', v),
  /** The secret that returns this browser to its seat. */
  token: (code: string) => get(`token:${code}`),
  setToken: (code: string, token: string | null) => set(`token:${code}`, token),
  pref: (key: string) => get(`pref:${key}`) === '1',
  setPref: (key: string, v: boolean) => set(`pref:${key}`, v ? '1' : '0'),
};
