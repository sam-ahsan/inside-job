export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

function busyMessage(status: number): string {
  if (status === 429) return 'Daily limit reached. Try again tomorrow.';
  return 'Server busy, try again later.';
}

export async function createRoom(): Promise<{ code: string; playerToken: string }> {
  let res: Response;
  try {
    res = await fetch('/api/rooms', { method: 'POST' });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection.", 0);
  }
  if (!res.ok) throw new ApiError(busyMessage(res.status), res.status);
  return res.json();
}

export async function roomExists(code: string): Promise<boolean> {
  const res = await fetch(`/api/rooms/${code}`);
  if (res.status === 400) return false;
  if (!res.ok) throw new ApiError(busyMessage(res.status), res.status);
  const body = (await res.json()) as { exists: boolean };
  return body.exists;
}
