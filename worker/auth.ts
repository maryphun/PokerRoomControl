const sessionSeconds = 30 * 24 * 60 * 60;
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex',
};

const bytes = new TextEncoder();
const digest = (value: string) => crypto.subtle.digest('SHA-256', bytes.encode(value));
const hex = (value: Uint8Array) => Array.from(value, byte => byte.toString(16).padStart(2, '0')).join('');

function cookieName(url: URL) {
  return url.protocol === 'https:' ? '__Host-prc_session' : 'prc_local_session';
}

export async function signedIn(request: Request, url: URL, db: D1Database) {
  const prefix = cookieName(url) + '=';
  const token = request.headers.get('Cookie')?.split(/;\s*/).find(value => value.startsWith(prefix))?.slice(prefix.length);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return false;
  const hash = hex(new Uint8Array(await digest(token)));
  return Boolean(await db.prepare('SELECT 1 FROM staff_sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(hash, Math.floor(Date.now() / 1000)).first());
}

export function loginPage(message = '', status = 200) {
  return new Response(`<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#fbf1ce">
  <title>ログイン | Poker Room Control</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; min-height: 100svh; display: grid; place-items: center; padding: 24px;
      background: linear-gradient(#fbf1ce26, #fbf1ce 55%), url('/flower-pattern.png') center top / 340px repeat;
      color: #075540; font: 1rem/1.5 system-ui, 'Hiragino Sans', sans-serif; }
    main { width: min(100%, 24rem); background: #faf8f1; border: 3px solid #788354; border-radius: 13px;
      overflow: hidden; box-shadow: 0 6px 22px #78835440; }
    h1 { margin: 0; padding: 12px 20px; background: #f0e4af; font: 700 1.35rem/1.5 'Hiragino Mincho ProN', 'Yu Mincho', serif; }
    form { display: grid; gap: 8px; padding: 18px 20px 22px; }
    input, button { font: inherit; min-height: 44px; padding: 8px 12px; border-radius: 7px; }
    input { width: 100%; color: inherit; border: 1px solid #9aab9e; background: #fffdf8; }
    button { margin-top: 6px; background: #075540; border: 0; color: #fff; cursor: pointer; }
    button:active { background: #063c2c; }
    :focus-visible { outline: 2px solid #075540; outline-offset: 2px; }
    p { margin: 0; color: #923e2d; font-size: .875rem; }
  </style>
</head>
<body><main>
  <h1>ログイン</h1>
  <form method="post" action="/login">
    <label for="password">パスワード</label>
    <input id="password" name="password" type="password" autocomplete="current-password" maxlength="256" required${message ? ' aria-describedby="login-error"' : ''}>
    ${message ? `<p id="login-error" role="alert">${message}</p>` : ''}
    <button type="submit">ログイン</button>
  </form>
</main></body>
</html>`, { status, headers: {
    ...privateHeaders,
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    'X-Content-Type-Options': 'nosniff',
  } });
}

export async function login(request: Request, url: URL, env: Env) {
  if (request.headers.get('Origin') !== url.origin) return loginPage('ページを開き直してください。', 403);
  const size = Number(request.headers.get('Content-Length'));
  if (!(size > 0 && size <= 4096) ||
      request.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded') {
    return loginPage('入力を確認してください。', 400);
  }
  if (!env.SHOP_PASSWORD) return loginPage('ログインをご利用いただけません。', 503);
  const { success } = await env.LOGIN_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'local' });
  if (!success) return loginPage('少し待ってからお試しください。', 429);

  const password = (await request.formData()).get('password');
  if (typeof password !== 'string' || password.length > 256) return loginPage('入力を確認してください。', 400);
  const [attempt, expected] = await Promise.all([digest(password), digest(env.SHOP_PASSWORD)]);
  if (!crypto.subtle.timingSafeEqual(attempt, expected)) return loginPage('パスワードが違います。', 401);

  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const hash = hex(new Uint8Array(await digest(token)));
  const now = Math.floor(Date.now() / 1000);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM staff_sessions WHERE expires_at <= ?').bind(now),
    env.DB.prepare('INSERT INTO staff_sessions (token_hash, expires_at) VALUES (?, ?)').bind(hash, now + sessionSeconds),
  ]);
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return new Response(null, { status: 303, headers: {
    ...privateHeaders,
    Location: '/',
    'Set-Cookie': `${cookieName(url)}=${token}; Path=/; Max-Age=${sessionSeconds}; HttpOnly; SameSite=Lax${secure}`,
  } });
}
