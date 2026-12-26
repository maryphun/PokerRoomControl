import { CustomerRuleError } from '../src/customers';
import { SalesRuleError } from '../src/sales';
import type { ShopCommand } from '../src/shop';
import { validTournamentPreset } from '../src/tournaments';
import { changed, commit, Conflict, snapshot } from './store';
import { login, loginPage, signedIn } from './auth';

const integer = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const text = (s: unknown, max: number) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;

function valid(value: unknown): value is ShopCommand {
  if (!value || typeof value !== 'object') return false;
  const c = value as Record<string, unknown>;
  switch (c.kind) {
    case 'register': return text(c.nickname, 40);
    case 'rename': return integer(c.id) && text(c.original, 40) && text(c.nickname, 40);
    case 'chips': return integer(c.id) && integer(c.amount) && c.amount > 0 && (c.direction === 'add' || c.direction === 'remove');
    case 'visit': return integer(c.id) && typeof c.visiting === 'boolean';
    case 'record': return integer(c.categoryId) && integer(c.amount) && typeof c.taxed === 'boolean';
    case 'void':
    case 'retire-category': return integer(c.id);
    case 'add-category': return text(c.name, 24);
    case 'settings': return text(c.shopName, 40) && text(c.chipName, 24);
    case 'preset': return validTournamentPreset(c.preset);
    default: return false;
  }
}

const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' };
const error = (status: number, message: string) => Response.json({ message }, { status, headers });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const local = String(env.LOCAL_ONLY) === 'yes' && url.protocol === 'http:' &&
      ['127.0.0.1', 'localhost'].includes(url.hostname);
    try {
      const isPage = ['/', '/index.html', '/login'].includes(url.pathname);
      if (url.pathname === '/login' && request.method === 'POST') return await login(request, url, env);
      if (!isPage && url.pathname !== '/api/shop') return error(404, '見つかりません');
      const authenticated = local || await signedIn(request, url, env.DB);
      if (isPage) {
        if (request.method !== 'GET' && request.method !== 'HEAD') return error(405, '無効な操作です');
        if (!authenticated) return loginPage();
        if (url.pathname === '/login') return new Response(null, { status: 303, headers: { ...headers, Location: '/' } });
        const asset = await env.ASSETS.fetch(request);
        const page = new Response(asset.body, asset);
        page.headers.set('Cache-Control', headers['Cache-Control']);
        return page;
      }
      if (!authenticated) return error(401, 'ログインが必要です');
      if (request.method === 'GET') {
        if (!await changed(env.DB, url.searchParams.get('since'))) return new Response(null, { status: 204, headers });
        return Response.json(await snapshot(env.DB), { headers });
      }
      if (request.method !== 'POST') return error(405, '無効な操作です');
      if (request.headers.get('Origin') !== url.origin) return error(403, '無効な送信元です');
      if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return error(415, '形式が正しくありません');
      const size = Number(request.headers.get('Content-Length'));
      if (!size || size > 65536 || request.headers.has('Content-Encoding')) return error(413, 'データのサイズを確認してください');
      const data = await request.json<Record<string, unknown>>();
      if (!data || !integer(data.revision) || typeof data.id !== 'string' || !/^[a-f0-9-]{36}$/.test(data.id) || !valid(data.command)) {
        return error(400, '入力内容を確認してください');
      }
      return Response.json(await commit(env.DB, data.revision, data.id, data.command), { headers });
    } catch (cause) {
      if (cause instanceof Conflict) return error(409, cause.message);
      if (cause instanceof CustomerRuleError || cause instanceof SalesRuleError) return error(400, cause.message);
      if (cause instanceof SyntaxError) return error(400, '入力内容を確認してください');
      console.error(JSON.stringify({ event: 'shop_request_failed', method: request.method }));
      return error(500, '店舗データを確認できませんでした');
    }
  },
} satisfies ExportedHandler<Env>;
