import type { CustomerCommand, CustomerLedger } from './customers';
import type { SalesCommand, SalesLedger } from './sales';
import type { TournamentPreset } from './tournaments';

export type ShopSettings = { shopName: string; chipName: string };
export type Shop = {
  revision: number;
  settings: ShopSettings;
  customers: CustomerLedger;
  sales: SalesLedger;
  presets: TournamentPreset[];
};
export type ShopCommand =
  | CustomerCommand
  | SalesCommand
  | ({ kind: 'settings' } & ShopSettings)
  | { kind: 'preset'; preset: TournamentPreset };
export const staleMessage = 'ほかの端末で更新されました。最新の内容を確認してください。';
