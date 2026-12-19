import { CustomerRuleError } from '../src/customers';
import { SalesRuleError } from '../src/sales';
import type { ShopCommand } from '../src/shop';
import { validTournamentPreset } from '../src/tournaments';
import { changed, commit, Conflict, snapshot } from './store';

const integer = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const text = (s: unknown, max: number) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;

function valid(value: unknown): value is ShopCommand {
  if (!value || typeof value !== 'object') return false;
  const c = value as Record<string, unknown>;
  switch (c.kind) {
    case 'register': return text(c.nickname, 40);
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

const headers = { 'Cache-Control': 'private, no-store' };
const error = (status: number, message: string) => Response.json({ message }, { status, headers });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Step 3 will replace this gate with verified staff credentials. Fail closed
    // everywhere except an explicitly enabled, loopback-only local simulation.
    if (String(env.LOCAL_ONLY) !== 'yes' || !['127.0.0.1', 'localhost'].includes(url.hostname)) {
      return error(403, 'スタッフ認証が必要です');
    }
    if (url.pathname !== '/api/shop') return error(404, '見つかりません');
    try {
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
