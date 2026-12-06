// Token firmado (HMAC-SHA256) que viaja en el aviso para que «Silenciar 4 h» funcione sin sesión en el service worker.
const enc = new TextEncoder();
const MAX_AGE_MS = 24 * 3600 * 1000;

async function hmac(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function signSnooze(userId: string, secret: string, now = Date.now()): Promise<string> {
  const payload = `${userId}.${now}`;
  return `${payload}.${await hmac(payload, secret)}`;
}

export async function verifySnooze(token: string, secret: string, now = Date.now()): Promise<string | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [userId, ts, sig] = parts;
  const expected = await hmac(`${userId}.${ts}`, secret);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  if (diff !== 0) return null;
  if (now - Number(ts) > MAX_AGE_MS) return null;
  return userId;
}
