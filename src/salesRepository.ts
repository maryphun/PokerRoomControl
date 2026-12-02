import { createBrowserLedger } from './browserLedger';
import { applySalesCommand, initialLedger } from './sales';

export const salesStorageName = 'poker-room-control.sales';
export const salesRepository = createBrowserLedger(salesStorageName, () => initialLedger, applySalesCommand);
