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
    body:has(dialog) { padding: 0; }
    dialog { position: static; color: inherit; width: min(calc(100% - 32px), 23rem); margin: auto;
      padding: 12px 20px 20px; border: 3px solid #788354; border-radius: 12px; text-align: center;
      background: #faf8f1; box-shadow: 0 0 12px 2px #7883545c, 0 0 26px 6px #78835429, 0 0 0 100vmax #14251d59; }
    dialog h1 { margin: 0 -20px 20px; background: #efe4b0; text-align: start; }
    svg { display: block; margin: 0 auto 10px; }
    p { margin: 0 0 22px; font-size: 1.0625rem; font-weight: 600; text-wrap: balance; }
    dialog form { display: block; padding: 0; }
    dialog button { min-width: 112px; margin: 0; }
    @media (prefers-reduced-motion: no-preference) {
      path { stroke-dasharray: 1; animation: draw-result 240ms cubic-bezier(.22,1,.36,1); }
      @keyframes draw-result { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
    }
  </style>
</head>
<body>
${message ? `<dialog open role="alertdialog" aria-labelledby="error-title" aria-describedby="login-error">
  <h1 id="error-title">エラー</h1>
  <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="19" fill="#f8e4dd"/>
    <g stroke="#b33124" stroke-linecap="round" stroke-width="3">
      <path d="M13.5 13.5 26.5 26.5" pathLength="1"/><path d="M26.5 13.5 13.5 26.5" pathLength="1"/>
    </g>
  </svg>
  <p id="login-error">${message}</p>
  <form method="get" action="/login"><button type="submit" autofocus>OK</button></form>
</dialog>` : `<main>
  <h1>ログイン</h1>
  <form method="post" action="/login" novalidate>
    <label for="password">パスワード</label>
    <input id="password" name="password" type="password" autocomplete="current-password" maxlength="256" required>
    <button type="submit">ログイン</button>
  </form>
</main>`}
</body>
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
  if (password === '') return loginPage('パスワードを入力してください。', 400);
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
