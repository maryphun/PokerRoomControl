import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ChipKeypad } from './ChipKeypad';
import { ChipHistory } from './ChipHistory';
import { CustomerSearch } from './CustomerSearch';
import { TabButton } from './TabButton';
import { LedgerPane } from './LedgerPane';
import { ReportsView } from './ReportsView';
import { Dialog } from './Dialog';
import { SalesCategories } from './SalesCategories';
import { SalesView } from './SalesView';
import { TournamentView } from './TournamentView';
import { TournamentSoundSettings } from './TournamentSoundSettings';
import { defaultSound, prepareSound, readSound } from './tournamentSound';
import { useTournament } from './useTournament';
import { useSalesLedger } from './useSalesLedger';
import { useBrowserLedger } from './useBrowserLedger';
import { cloudMode, useCloudShop } from './useCloudShop';
import { staleMessage } from './shop';
import { useValueMotion } from './useValueMotion';
import { updatedTab, useAppUpdates } from './useAppUpdates';
import { activeCustomerRepository, activeCustomerStorageName, demoMode } from './demoLedgers';
import { customerCode, CustomerRuleError, formatBalance, matchesCustomer, sameNickname } from './customers';
import type { ChipDirection, CustomerCommand } from './customers';

const tabs = [
  {
    id: 'customers',
    label: 'お客様',
    icon: <><circle cx="9" cy="7" r="3" /><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-16a3 3 0 0 1 0 6m4 10v-2a4 4 0 0 0-3-3.9" /></>,
  },
  {
    id: 'history',
    label: '履歴',
    icon: <path d="M3 4v5h5M3.5 9a9 9 0 1 1 0 6M12 7v5l3.5 2" />,
  },
  {
    id: 'sales',
    label: '売上',
    icon: <path d="M5 3l2 1.5L9.5 3 12 4.5 14.5 3 17 4.5 19 3v18l-2-1.5-2.5 1.5-2.5-1.5L9.5 21 7 19.5 5 21V3Zm4 6h6m-6 4h6m-6 4h3" />,
  },
  {
    id: 'tournaments',
    label: 'トナメ',
    icon: <path d="M7 4h10v6a5 5 0 0 1-10 0V4Zm0 2H4v2a3 3 0 0 0 3 3m10-5h3v2a3 3 0 0 1-3 3m-5 4v5m-4 0h8" />,
  },
  {
    id: 'reports',
    label: '報告',
    icon: <path d="M4 4v16h16M9 15v-4m5 4V7m5 8V4" />,
  },
] as const;

const salesEnabled = false;
const visibleTabs = tabs.filter((item) => salesEnabled || item.id !== 'sales');

const settingsKey = demoMode ? 'poker-room-control.settings.demo' : 'poker-room-control.settings';
const tournamentKey = demoMode ? 'poker-room-control.tournaments.demo' : 'poker-room-control.tournaments';
const legacyChipNameKey = 'poker-room-control.chip-name';
const fonts = ['標準', 'DotGothic16', 'M PLUS U', 'Potta One', 'Yuji Boku', 'Yusei Magic'];
const readFont = (value: unknown) => fonts.find(font => font === value) ?? fonts[0];
const defaultSettings = { shopName: '店舗名', chipName: 'チップ', sound: defaultSound, font: fonts[0] };
type TabId = (typeof tabs)[number]['id'];
type CustomerSheet = {
  kind: 'customer';
  id: number;
  registered?: boolean;
  visitResult?: 'check-in' | 'check-out';
  chipDirection?: ChipDirection;
  chipResult?: { before: number; after: number };
  chipFocus?: ChipDirection;
};
type Sheet = { kind: 'register' } | { kind: 'settings'; fromCategories?: boolean } | { kind: 'sales-categories' } | CustomerSheet;

function loadSettings() {
  try {
    const stored = localStorage.getItem(settingsKey);
    const saved = stored ? JSON.parse(stored) : null;
    if (typeof saved?.shopName === 'string' && typeof saved?.chipName === 'string') {
      return { shopName: saved.shopName, chipName: saved.chipName, sound: readSound(saved.sound), font: readFont(saved.font) };
    }
  } catch {
    // A missing or unreadable settings record can still use the previous name.
  }
  try {
    return { ...defaultSettings, chipName: demoMode ? defaultSettings.chipName : localStorage.getItem(legacyChipNameKey) || defaultSettings.chipName };
  } catch {
    return defaultSettings;
  }
}

function readRequiredText(form: HTMLFormElement, field: string) {
  const input = form.elements.namedItem(field);
  if (!(input instanceof HTMLInputElement)) return null;

  const value = input.value.trim();
  if (value) return value;

  input.setCustomValidity('入力してください');
  input.reportValidity();
  return null;
}

export function App() {
  const [tab, setTab] = useState<TabId>(() =>
    visibleTabs.find((item) => item.id === updatedTab)?.id ?? (demoMode ? 'reports' : 'customers')
  );
  const cloud = useCloudShop(tab);
  const localCustomers = useBrowserLedger(activeCustomerRepository, activeCustomerStorageName);
  const customerStore = cloudMode ? cloud.customers : localCustomers;
  const customers = customerStore.ledger?.customers ?? [];
  const [localSettings, setSettings] = useState(loadSettings);
  const settings = { ...localSettings, ...cloud.shop?.settings };
  const settingsAtOpen = useRef(settings);
  const { shopName, chipName, sound } = settings;
  const tournament = useTournament(tournamentKey, sound, cloudMode ? cloud : undefined);
  const [settingsDraft, setSettingsDraft] = useState(defaultSettings);
  const localSales = useSalesLedger();
  const salesStore = cloudMode ? cloud.sales : localSales;
  const [query, setQuery] = useState('');
  const [visitingOnly, setVisitingOnly] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const font = sheet?.kind === 'settings' ? settingsDraft.font : settings.font;
  const [draftNickname, setDraftNickname] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [customerSaving, setCustomerSaving] = useState(false);
  useAppUpdates(tab, customerSaving);
  const [customerError, setCustomerError] = useState('');
  const customerWritePending = useRef(false);
  const opener = useRef<{ button: HTMLButtonElement; customerId?: number }>(null);
  const allFilter = useRef<HTMLButtonElement>(null);
  const visitingFilter = useRef<HTMLButtonElement>(null);
  const visitOk = useRef<HTMLButtonElement>(null);
  const duplicateHintId = useId();
  const visitMessageId = useId();
  const chipResultId = useId();

  const activeIndex = visibleTabs.findIndex((item) => item.id === tab);
  const tabContent = useValueMotion<HTMLElement>(activeIndex, 'x');
  const nextId = (customers.at(-1)?.id ?? -1) + 1;
  const matches = customers.filter((customer) => matchesCustomer(customer, query));
  const visibleCustomers = visitingOnly ? matches.filter((customer) => customer.visiting) : matches;
  const customerSheet = sheet?.kind === 'customer' ? sheet : null;
  const selectedCustomer = customerSheet
    ? customers.find((customer) => customer.id === customerSheet.id)
    : undefined;
  const visitConfirmed = Boolean(customerSheet?.visitResult);
  const chipDirection = customerSheet?.chipDirection;
  const duplicateCodes = sheet?.kind === 'register' && draftNickname.trim()
    ? customers.filter((customer) => sameNickname(customer.nickname, draftNickname))
      .map((customer) => customerCode(customer.id))
    : [];

  useLayoutEffect(() => {
    if (sheet || !opener.current) return;
    const { button, customerId } = opener.current;
    opener.current = null;
    const restoredRow = customerId === undefined ? null : document.getElementById(`customer-row-${customerId}`);
    const fallback = visitingOnly ? visitingFilter.current : allFilter.current;
    (button.isConnected ? button : restoredRow ?? fallback)?.focus();
  }, [sheet, visitingOnly]);

  useLayoutEffect(() => {
    if (visitConfirmed) visitOk.current?.focus();
  }, [visitConfirmed]);

  function openSheet(next: Sheet, trigger: HTMLButtonElement) {
    if (customerWritePending.current) return;
    opener.current = { button: trigger, customerId: next.kind === 'customer' ? next.id : undefined };
    setDraftNickname('');
    setSettingsError('');
    setSettingsSaved(false);
    setCustomerError('');
    if (next.kind === 'settings') {
      settingsAtOpen.current = settings;
      setSettingsDraft(settings);
    }
    setSheet(next);
  }

  function closeSheet() {
    if (!customerWritePending.current) {
      setCustomerError('');
      setSheet(null);
    }
  }

  async function writeCustomer(command: CustomerCommand) {
    if (customerWritePending.current) return null;
    customerWritePending.current = true;
    setCustomerSaving(true);
    setCustomerError('');
    try {
      return await customerStore.write(command);
    } catch (error) {
      setCustomerError(error instanceof CustomerRuleError ? error.message : 'お客様の記録を保存できませんでした');
      return null;
    } finally {
      customerWritePending.current = false;
      setCustomerSaving(false);
    }
  }

  async function registerCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nickname = readRequiredText(event.currentTarget, 'nickname');
    if (!nickname) return;
    const saved = await writeCustomer({ kind: 'register', nickname });
    const registered = saved?.customers.at(-1);
    if (registered) setSheet({ kind: 'customer', id: registered.id, registered: true });
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (customerWritePending.current) return;
    const name = readRequiredText(event.currentTarget, 'shopName');
    if (!name) return;
    const unit = readRequiredText(event.currentTarget, 'chipName');
    if (!unit) return;

    const next = { ...settingsDraft, shopName: name, chipName: unit };
    customerWritePending.current = true;
    setCustomerSaving(true);
    try {
      if (cloudMode) {
        const original = settingsAtOpen.current;
        if (original.shopName !== shopName || original.chipName !== chipName) throw new CustomerRuleError(staleMessage);
        if (name !== shopName || unit !== chipName) await cloud.send({ kind: 'settings', shopName: name, chipName: unit });
      }
      localStorage.setItem(settingsKey, JSON.stringify(next));
    } catch (error) {
      setSettingsError(error instanceof CustomerRuleError ? error.message : '設定を保存できませんでした。ブラウザーの保存設定を確認してください。');
      return;
    } finally {
      customerWritePending.current = false;
      setCustomerSaving(false);
    }
    if (tournament.data.run?.status === 'running') prepareSound(next.sound);
    setSettings(next);
    setSettingsSaved(true);
    closeSheet();
  }

  async function recordVisit(current: CustomerSheet, visiting: boolean) {
    const saved = await writeCustomer({ kind: 'visit', id: current.id, visiting });
    if (saved) {
      setSheet({ ...current, visitResult: visiting ? 'check-in' : 'check-out' });
    }
  }

  function returnFromKeypad(current: CustomerSheet, direction: ChipDirection) {
    if (customerWritePending.current) return;
    setCustomerError('');
    setSheet({ ...current, chipDirection: undefined, chipFocus: direction });
  }

  async function changeChips(id: number, current: CustomerSheet, direction: ChipDirection, amount: number) {
    const saved = await writeCustomer({ kind: 'chips', id, direction, amount });
    const change = saved?.balanceChanges.at(-1);
    if (change) setSheet({ ...current, chipDirection: undefined, chipResult: { before: change.previousBalance, after: change.balance }, chipFocus: direction });
  }

  return (
    <div className="app" data-font={font} data-ledger-view={tab === 'tournaments' ? undefined : tab}>
      <header className="shop-header page-width">
        <div className="shop-name">{shopName}{demoMode && <span className="demo-label">デモ</span>}</div>
        <button className="secondary-button" type="button" disabled={cloudMode && !cloud.shop} onClick={(event) => openSheet({ kind: 'settings' }, event.currentTarget)}>
          設定
        </button>
      </header>

      <main key={tab} ref={tabContent} className="page-width main" id="main-content" aria-labelledby="page-title">
        {(tab === 'customers' || tab === 'reports') && <div className="page-heading">
          <h1 id="page-title">{visibleTabs[activeIndex].label}</h1>
          {tab === 'customers' && (
            <button className="primary-button" type="button" disabled={!customerStore.ledger || customerStore.loadFailed || customerSaving} onClick={(event) => openSheet({ kind: 'register' }, event.currentTarget)}>
              新規登録
            </button>
          )}
        </div>}
        <div role="status">{settingsSaved && <p className="page-notice">設定を保存しました</p>}</div>

        {tab === 'customers' ? (
          <>
            <CustomerSearch query={query} onChange={setQuery} />
            <div className="filters" data-second={visitingOnly} role="group" aria-label="表示するお客様">
              <span className="filter-highlight" aria-hidden="true" />
              <button ref={allFilter} type="button" aria-pressed={!visitingOnly} onClick={() => setVisitingOnly(false)}>
                すべて
              </button>
              <button ref={visitingFilter} type="button" aria-pressed={visitingOnly} onClick={() => setVisitingOnly(true)}>
                来店中
              </button>
            </div>

            {!sheet && customerError && <p className="form-note form-error" role="alert">{customerError}</p>}

            <LedgerPane
              elastic
              label="お客様一覧"
              filterIndex={visitingOnly ? 1 : 0}
              resetKey={`${visitingOnly}:${query}`}
              busy={!customerStore.ledger && !customerStore.loadFailed}
            >
              {customerStore.loadFailed && (
                <div className="sales-status" role="alert">
                  <p>お客様の記録を読み込めませんでした</p>
                  <button className="secondary-button" type="button" onClick={() => void customerStore.refresh()}>再読み込み</button>
                </div>
              )}
              {visibleCustomers.length > 0 && (
                <>
                  <div className="ledger-amount-heading" aria-hidden="true">残高</div>
                  <ul className="record-list record-list--outlined">
                    {visibleCustomers.map((customer) => (
                      <li key={customer.id} data-visiting={customer.visiting || undefined}>
                        <button
                          id={`customer-row-${customer.id}`}
                          className="record-row"
                          type="button"
                          onClick={(event) => openSheet({ kind: 'customer', id: customer.id }, event.currentTarget)}
                          aria-label={`${customer.nickname}さん、顧客コード ${customerCode(customer.id)}、${customer.visiting ? '来店中' : '来店していません'}、残高 ${formatBalance.format(customer.balance)} ${chipName}`}
                        >
                          <span className="record-identity">
                            <span className="record-name">{customer.nickname}<span className="honorific">さん</span></span>
                            <span className="record-meta">
                              <span className="record-meta-value">{customerCode(customer.id)}</span>
                              {!visitingOnly && customer.visiting && <span className="visit-label">来店中</span>}
                            </span>
                          </span>
                          <span className="record-amount">{formatBalance.format(customer.balance)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <span className="visually-hidden" role="status">{visibleCustomers.length}名</span>
            </LedgerPane>
          </>
        ) : tab === 'history' ? (
          <ChipHistory ledger={customerStore.ledger} chipName={chipName} loadFailed={customerStore.loadFailed}
            retry={() => void customerStore.refresh()} />
        ) : tab === 'sales' ? <SalesView store={salesStore} /> : tab === 'reports' ? (
          <ReportsView
            customers={customerStore.ledger}
            sales={salesStore.ledger}
            chipName={chipName}
            loadFailed={customerStore.loadFailed || salesStore.loadFailed}
            retry={() => { void customerStore.refresh(); void salesStore.refresh(); }}
          />
        ) : (
          <TournamentView chipName={chipName} {...tournament} />
        )}
      </main>

      <nav className="bottom-nav" aria-label="メインメニュー">
        <div className="nav-inner page-width">
          <span
            className="nav-highlight"
            aria-hidden="true"
            style={{ width: `${100 / visibleTabs.length}%`, transform: `translateX(${activeIndex * 100}%)` }}
          />
          {visibleTabs.map((item) => (
            <TabButton key={item.id} active={item.id === tab} onSelect={() => setTab(item.id)}>
              <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                {item.icon}
              </svg>
              <span>{item.label}</span>
            </TabButton>
          ))}
        </div>
      </nav>

      {sheet?.kind === 'register' && (
        <Dialog title="新規登録" onClose={closeSheet} code={customerCode(nextId)}>
          <form onSubmit={registerCustomer}>
            <label className="form-field">
              ニックネーム
              <input
                name="nickname"
                maxLength={40}
                disabled={customerSaving}
                required
                data-dialog-focus
                aria-describedby={duplicateCodes.length > 0 ? duplicateHintId : undefined}
                onChange={(event) => setDraftNickname(event.currentTarget.value)}
                onInput={(event) => event.currentTarget.setCustomValidity('')}
              />
            </label>
            <div id={duplicateHintId} role="status">
              {duplicateCodes.length > 0 && (
                <p className="form-note">同じニックネームがあります（{duplicateCodes.slice(0, 3).join('、')}{duplicateCodes.length > 3 ? ` ほか${duplicateCodes.length - 3}名` : ''}）</p>
              )}
            </div>
            {customerError && <p className="form-note form-error" role="alert">{customerError}</p>}
            <div className="dialog-actions">
              <button className="secondary-button" type="button" disabled={customerSaving} onClick={closeSheet}>キャンセル</button>
              <button className="primary-button" type="submit" disabled={customerSaving}>登録</button>
            </div>
          </form>
        </Dialog>
      )}

      {sheet?.kind === 'settings' && (
        <Dialog title="設定" variant="settings-dialog" onClose={closeSheet} focusTitle={!sheet.fromCategories} handoff={sheet.fromCategories}>
          <form className="settings-form" onSubmit={saveSettings}>
            <div className="settings-options">
              <label className="form-field settings-field">
                店舗名
                <input
                  name="shopName"
                  value={settingsDraft.shopName}
                  onChange={(event) => setSettingsDraft({ ...settingsDraft, shopName: event.target.value })}
                  maxLength={40}
                  required
                  onInput={(event) => event.currentTarget.setCustomValidity('')}
                />
              </label>
              <label className="form-field settings-field">
                チップ名
                <input
                  name="chipName"
                  value={settingsDraft.chipName}
                  onChange={(event) => setSettingsDraft({ ...settingsDraft, chipName: event.target.value })}
                  maxLength={24}
                  required
                  onInput={(event) => event.currentTarget.setCustomValidity('')}
                />
              </label>
              <label className="form-field settings-field">
                フォント
                <select name="font" value={settingsDraft.font}
                  onChange={event => setSettingsDraft({ ...settingsDraft, font: readFont(event.currentTarget.value) })}>
                  {fonts.map(name => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
              {salesEnabled && <button
                className="secondary-button settings-category-link"
                type="button"
                data-dialog-focus={sheet.fromCategories || undefined}
                onClick={() => setSheet({ kind: 'sales-categories' })}
              >
                売上区分
              </button>}
            </div>
            <TournamentSoundSettings sound={settingsDraft.sound}
              onChange={(sound) => setSettingsDraft({ ...settingsDraft, sound })} />
            {settingsError && <p className="form-note form-error" role="alert">{settingsError}</p>}
            <div className="dialog-actions">
              <button className="secondary-button" type="button" onClick={closeSheet}>キャンセル</button>
              <button className="primary-button" type="submit" disabled={customerSaving}>保存</button>
            </div>
          </form>
        </Dialog>
      )}
      {salesEnabled && sheet?.kind === 'sales-categories' && <SalesCategories store={salesStore} back={() => setSheet({ kind: 'settings', fromCategories: true })} />}

      {customerSheet && selectedCustomer && (visitConfirmed ? (
        <Dialog
          title={`${selectedCustomer.nickname}さん`}
          onClose={closeSheet}
          handoff
          code={customerCode(selectedCustomer.id)}
          variant="visit-confirmation"
        >
          <dl className="customer-details">
            <div><dt>残高</dt><dd>{formatBalance.format(selectedCustomer.balance)} {chipName}</dd></div>
          </dl>
          <p className="visit-confirmation-message" id={visitMessageId}>
            {customerSheet.visitResult === 'check-in' ? '来店しました。' : '退店しました。'}
          </p>
          <div className="visit-confirmation-actions">
            <button ref={visitOk} className="primary-button" type="button" aria-describedby={visitMessageId} onClick={closeSheet}>
              OK
            </button>
          </div>
        </Dialog>
      ) : chipDirection ? (
        <Dialog
          key="chip-keypad"
          title={`${selectedCustomer.nickname}さん`}
          code={customerCode(selectedCustomer.id)}
          onClose={() => returnFromKeypad(customerSheet, chipDirection)}
          handoff
          variant="chip-dialog"
        >
          <ChipKeypad
            direction={chipDirection}
            balance={selectedCustomer.balance}
            chipName={chipName}
            pending={customerSaving}
            offline={customerStore.loadFailed}
            error={customerError || (customerStore.loadFailed ? '接続を確認してください' : '')}
            onCancel={() => returnFromKeypad(customerSheet, chipDirection)}
            onConfirm={(amount) => void changeChips(selectedCustomer.id, customerSheet, chipDirection, amount)}
          />
        </Dialog>
      ) : customerSheet.chipResult ? (
        <Dialog
          key="chip-result"
          title={`${selectedCustomer.nickname}さん`}
          onClose={() => setSheet({ ...customerSheet, chipResult: undefined })}
          handoff
          variant="chip-confirmation"
        >
          <p className="chip-confirmation-balance" id={chipResultId}>
            {formatBalance.format(customerSheet.chipResult.before)} →{' '}
            <strong data-direction={customerSheet.chipResult.after > customerSheet.chipResult.before ? 'add' : 'remove'}>
              {formatBalance.format(customerSheet.chipResult.after)}
            </strong>{' '}{chipName}
          </p>
          <div className="chip-confirmation-actions">
            <button
              className="primary-button"
              type="button"
              aria-describedby={chipResultId}
              data-dialog-focus
              onClick={() => setSheet({ ...customerSheet, chipResult: undefined })}
            >
              OK
            </button>
          </div>
        </Dialog>
      ) : (
        <Dialog
          title={`${selectedCustomer.nickname}さん`}
          onClose={closeSheet}
          handoff={customerSheet.registered || !!customerSheet.chipFocus}
          code={customerCode(selectedCustomer.id)}
          variant="record-detail-dialog"
        >
          {customerSheet.registered && (
            <p className="form-note registration-confirmation" tabIndex={-1} data-dialog-focus={customerSheet.chipFocus ? undefined : true}>
              {selectedCustomer.nickname}さんを登録しました
            </p>
          )}
          <dl className="customer-details">
            <div><dt>残高</dt><dd>{formatBalance.format(selectedCustomer.balance)} {chipName}</dd></div>
            <div><dt>来店状況</dt><dd>{selectedCustomer.visiting ? '来店中' : '来店していません'}</dd></div>
          </dl>
          {customerError && <p className="form-note form-error" role="alert">{customerError}</p>}
          <div className="chip-actions" role="group" aria-label="残高の変更">
            <button
              className="primary-button chip-button--add"
              type="button"
              data-dialog-focus={customerSheet.chipFocus === 'add' || undefined}
              disabled={customerSaving || customerStore.loadFailed}
              onClick={() => { setCustomerError(''); setSheet({ ...customerSheet, chipDirection: 'add' }); }}
            >
              +{chipName}
            </button>
            <button
              className="primary-button chip-button--remove"
              type="button"
              data-dialog-focus={customerSheet.chipFocus === 'remove' || undefined}
              disabled={customerSaving || customerStore.loadFailed}
              onClick={() => { setCustomerError(''); setSheet({ ...customerSheet, chipDirection: 'remove' }); }}
            >
              -{chipName}
            </button>
          </div>
          <div className="dialog-actions">
            <button className="secondary-button" type="button" disabled={customerSaving} onClick={closeSheet}>閉じる</button>
            <button className="primary-button" type="button" disabled={customerSaving || customerStore.loadFailed} onClick={() => void recordVisit(customerSheet, !selectedCustomer.visiting)}>
              {selectedCustomer.visiting ? '退店' : '来店'}
            </button>
          </div>
        </Dialog>
      ))}
    </div>
  );
}
