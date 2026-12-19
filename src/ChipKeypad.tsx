import { useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { balanceAfterChipChange, formatBalance } from './customers';
import type { ChipDirection } from './customers';

const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'delete'] as const;
const maxDigits = String(Number.MAX_SAFE_INTEGER).length;

export function ChipKeypad({ direction, balance, chipName, pending, offline, error, onCancel, onConfirm }: {
  direction: ChipDirection;
  balance: number;
  chipName: string;
  pending: boolean;
  offline: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (amount: number) => void;
}) {
  const [digits, setDigits] = useState('');
  const amount = Number(digits);
  const nextBalance = balanceAfterChipChange(balance, direction, amount);
  const adding = direction === 'add';
  const action = adding ? '追加' : '引き出し';

  function enterKey(key: string) {
    setDigits((current) => {
      if (key === 'clear') return '';
      if (key === 'delete') return current.slice(0, -1);
      if (key === '0' && !current) return current;
      return current.length <= maxDigits ? current + key : current;
    });
  }

  function handleKeyboard(event: KeyboardEvent<HTMLFormElement>) {
    if (pending || event.altKey || event.ctrlKey || event.metaKey) return;

    const key = event.key.normalize('NFKC');
    if (/^[0-9]$/.test(key)) {
      event.preventDefault();
      enterKey(key);
    } else if (key === 'Backspace' || key === 'Delete') {
      event.preventDefault();
      enterKey(key === 'Backspace' ? 'delete' : 'clear');
    } else if (key === 'Enter' && event.target instanceof HTMLOutputElement) {
      event.preventDefault();
      event.currentTarget.requestSubmit();
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending && !offline && nextBalance !== null) onConfirm(amount);
  }

  return (
    <form className="chip-keypad" data-direction={direction} onSubmit={submit} onKeyDown={handleKeyboard}>
      <div className="chip-keypad-summary">
        <output className="chip-amount" aria-label={`${action}する${chipName}の数量`} tabIndex={-1} data-dialog-focus>
          <span className="chip-amount-value" data-long={digits.length > 10}>
            {adding ? '+' : '−'}{formatBalance.format(BigInt(digits || '0'))}
          </span>
          <span className="chip-amount-unit">{chipName}</span>
        </output>
        <dl className="customer-details chip-balance-preview">
          <div>
            <dt>{nextBalance === null ? '残高' : '変更後の残高'}</dt>
            <dd>{formatBalance.format(nextBalance ?? balance)} {chipName}</dd>
          </div>
        </dl>
        {(adding || error) && (
          <p className="chip-keypad-error" role="alert">
            {error || (adding && amount > 0 && nextBalance === null ? '入力できる数量を超えています' : '')}
          </p>
        )}
      </div>

      <div className="chip-keys" role="group" aria-label="数字キー">
        {keys.map((key) => {
          const clear = key === 'clear';
          const removeDigit = key === 'delete';
          return (
            <button
              key={key}
              type="button"
              disabled={pending}
              className={clear || removeDigit ? 'chip-key chip-key--utility' : 'chip-key'}
              aria-label={removeDigit ? '1桁削除' : undefined}
              onClick={() => enterKey(key)}
            >
              {clear ? 'CLEAR' : removeDigit ? '<' : key}
            </button>
          );
        })}
      </div>

      <div className="chip-keypad-actions">
        <button className="secondary-button" type="button" disabled={pending} onClick={onCancel}>戻る</button>
        <button className={`primary-button chip-button--${direction}`} type="submit" disabled={pending || offline || nextBalance === null}>
          {action}
        </button>
      </div>
    </form>
  );
}
