const digest = async value => Array.from(
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
  byte => byte.toString(16).padStart(2, '0')
).join('');

export const sessionDigest = digest;

export async function studioSession(req, db) {
  const cookie = req.headers.get('cookie');
  const tokens = [...(cookie ?? '').matchAll(/(?:^|;\s*)(adventure_session|studio_session)=([a-f0-9]{64})(?=;|$)/g)];
  const token = (tokens.find(match => match[1] === 'adventure_session') ?? tokens[0])?.[2];
  if (!token) return null;
  const hash = await digest(token);
  const user = await db.prepare(
    'SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>? AND u.disabled=0'
  ).bind(hash, Date.now()).first();
  return user ? {user, hash} : null;
}
