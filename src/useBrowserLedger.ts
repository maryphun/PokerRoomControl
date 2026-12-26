import { useEffect, useRef, useState } from 'react';
import type { LedgerRepository } from './browserLedger';

export function useBrowserLedger<Ledger, Command>(repository: LedgerRepository<Ledger, Command>, storageName: string) {
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const channel = useRef<BroadcastChannel | null>(null);

  async function refresh(): Promise<boolean | undefined> {
    try {
      setLedger(await repository.read());
      setLoadFailed(false);
      return true;
    } catch {
      setLoadFailed(true);
      return false;
    }
  }

  useEffect(() => {
    if (import.meta.env.MODE === 'cloud') return;
    const sync = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(storageName);
    channel.current = sync;
    sync?.addEventListener('message', refresh);
    window.addEventListener('focus', refresh);
    void refresh();
    return () => {
      sync?.close();
      channel.current = null;
      window.removeEventListener('focus', refresh);
    };
  }, [repository, storageName]);

  async function write(command: Command) {
    const saved = await repository.write(command);
    setLedger(saved);
    setLoadFailed(false);
    channel.current?.postMessage('updated');
    return saved;
  }

  return { ledger, loadFailed, refresh, write };
}
