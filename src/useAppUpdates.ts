import { useEffect, useRef, useState } from 'react';

const buildTime = (page: Document) => Number(page.querySelector<HTMLMetaElement>('meta[name="app-build"]')?.content);
const currentBuild = buildTime(document);
const updateParam = '_prcUpdate';
const tabParam = '_prcTab';

// A fresh document URL bypasses cached HTML. Remove the temporary parameters
// before the user can bookmark or share the page.
function readUpdateTab() {
  const url = new URL(location.href);
  if (!url.searchParams.has(updateParam)) return null;
  const tab = url.searchParams.get(tabParam);
  url.searchParams.delete(updateParam);
  url.searchParams.delete(tabParam);
  history.replaceState(history.state, '', url);
  return tab;
}

export const updatedTab = readUpdateTab();

export function useAppUpdates(tab: string, saving: boolean) {
  const [latestBuild, setLatestBuild] = useState(currentBuild);
  const justUpdated = useRef(updatedTab !== null);

  useEffect(() => {
    if (!Number.isSafeInteger(currentBuild)) return;
    let request: AbortController | undefined;

    async function checkVersion() {
      if (document.hidden) {
        request?.abort();
        request = undefined;
        return;
      }
      if (request || !navigator.onLine) return;

      const controller = new AbortController();
      request = controller;
      const timeout = window.setTimeout(() => controller.abort(), 10000);
      try {
        const url = new URL(location.href);
        url.searchParams.set('_prcCheck', String(Date.now()));
        const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
        if (!response.ok || response.redirected || !response.headers.get('content-type')?.includes('text/html')) return;
        const html = await response.text();
        if (controller.signal.aborted) return;
        const version = buildTime(new DOMParser().parseFromString(html, 'text/html'));
        if (Number.isSafeInteger(version) && version > currentBuild) setLatestBuild(version);
      } catch {
        // Keep the working app available while offline. The next activation retries.
      } finally {
        window.clearTimeout(timeout);
        if (request === controller) request = undefined;
      }
    }

    function restore(event: PageTransitionEvent) {
      if (event.persisted) void checkVersion();
    }

    // A stale edge response after an update must not trigger a reload loop.
    if (!justUpdated.current) void checkVersion();
    justUpdated.current = false;
    document.addEventListener('visibilitychange', checkVersion);
    window.addEventListener('focus', checkVersion);
    window.addEventListener('pageshow', restore);
    window.addEventListener('online', checkVersion);
    return () => {
      request?.abort();
      document.removeEventListener('visibilitychange', checkVersion);
      window.removeEventListener('focus', checkVersion);
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('online', checkVersion);
    };
  }, [tab]);

  useEffect(() => {
    if (!(latestBuild > currentBuild) || saving) return;

    function applyUpdate() {
      if (document.hidden || !navigator.onLine || document.fullscreenElement || document.querySelector('dialog[open]')) return;
      stopWaiting();
      const url = new URL(location.href);
      url.searchParams.set(updateParam, String(Date.now()));
      url.searchParams.set(tabParam, tab);
      location.replace(url);
    }

    // React can remove a dialog before its native close event reaches the document.
    const dialogs = new MutationObserver(applyUpdate);
    function stopWaiting() {
      dialogs.disconnect();
      document.removeEventListener('fullscreenchange', applyUpdate);
      document.removeEventListener('visibilitychange', applyUpdate);
      window.removeEventListener('online', applyUpdate);
    }
    dialogs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    document.addEventListener('fullscreenchange', applyUpdate);
    document.addEventListener('visibilitychange', applyUpdate);
    window.addEventListener('online', applyUpdate);
    applyUpdate();
    return stopWaiting;
  }, [latestBuild, saving, tab]);
}
