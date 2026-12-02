import { useBrowserLedger } from './useBrowserLedger';
import { activeSalesRepository, activeSalesStorageName } from './demoLedgers';

export function useSalesLedger() {
  return useBrowserLedger(activeSalesRepository, activeSalesStorageName);
}

export type SalesStore = ReturnType<typeof useSalesLedger>;
