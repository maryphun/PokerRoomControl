import { useCallback, useEffect, useRef, useState } from 'react';
import { CustomerRuleError } from './customers';
import type { CustomerCommand } from './customers';
import type { SalesCommand } from './sales';
import type { Shop, ShopCommand } from './shop';
import { staleMessage } from './shop';

export const cloudMode = import.meta.env.MODE === 'cloud';
const offline = '接続を確認してください。保存状況は履歴で確認できます。';

export function useCloudShop(tab: string) {
  const [shop, setShop] = useState<Shop | null>(null);
  const [loadFailed, setFailed] = useState(false);
  const latest = useRef<number | null>(null);
  const reading = useRef(false);

  const receive = useCallback((next: Shop) => {
    if (!Number.isSafeInteger(next.revision)) throw new Error();
    if (latest.current !== null && next.revision <= latest.current) return;
    latest.current = next.revision;
    setShop(next);
  }, []);

  const refresh = useCallback(async () => {
    if (reading.current || document.hidden) return;
    reading.current = true;
    try {
      const query = latest.current === null ? '' : '?since=' + latest.current;
      const response = await fetch('/api/shop' + query, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (response.status === 401) {
        setShop(null);
        window.location.replace('/login');
        return;
      }
      if (!response.ok) throw new Error();
      if (response.status !== 204) receive(await response.json());
      setFailed(false);
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      reading.current = false;
    }
  }, [receive]);

  useEffect(() => {
    if (!cloudMode) return;
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    const offline = () => setFailed(true);
    window.addEventListener('offline', offline);
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [tab, refresh]);

  async function send(command: ShopCommand) {
    if (!shop || loadFailed || !navigator.onLine) throw new CustomerRuleError(offline);
    const body = JSON.stringify({ command, revision: shop.revision, id: crypto.randomUUID() });
    // If an acknowledgement was lost, repeat only the identical request.
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch('/api/shop', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(10000),
        });
        if (response.status === 401) {
          setShop(null);
          window.location.replace('/login');
          throw new CustomerRuleError('ログインが必要です');
        }
        if (response.status === 409) {
          await refresh();
          throw new CustomerRuleError(staleMessage);
        }
        if (response.status === 400 || response.status === 413) {
          throw new CustomerRuleError((await response.json()).message);
        }
        if (!response.ok) throw new Error();
        const result: Shop = await response.json();
        receive(result);
        return result;
      } catch (error) {
        if (error instanceof CustomerRuleError) throw error;
        if (!attempt && navigator.onLine) continue;
        setFailed(true);
        throw new CustomerRuleError(offline);
      }
    }
  }

  const status = { refresh, loadFailed };
  return {
    shop, send, ...status,
    customers: { ...status, ledger: shop?.customers ?? null, write: async (c: CustomerCommand) => (await send(c)).customers },
    sales: { ...status, ledger: shop?.sales ?? null, write: async (c: SalesCommand) => (await send(c)).sales },
  };
}
