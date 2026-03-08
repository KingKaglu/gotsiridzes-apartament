import { useState } from 'react';
import type { TableSnapshot } from '@poker/shared';
import { formatChips } from './tableUi';

interface ActionControlsProps {
  table: TableSnapshot;
  identityUserId: string | null;
  isSeated: boolean;
  myTurn: boolean;
  toCall: number;
  minRaiseTo: number;
  myStack: number;
  maxRaiseTo: number;
  sliderMin: number;
  sliderMax: number;
  sliderValue: number;
  actionAmount: number;
  urgentTurn: boolean;
  secondsLeft: number | null;
  stickyMobile?: boolean;
  compact?: boolean;
  onActionAmount: (amount: number) => void;
  onAction: (action: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all_in') => void;
  onQuickAmount: (kind: 'min' | 'halfpot' | 'twothirds' | 'pot' | 'allin') => void;
  onStandUp: () => void;
  onReady: (ready: boolean) => void;
}

export function ActionControls({
  table,
  identityUserId,
  isSeated,
  myTurn,
  toCall,
  minRaiseTo,
  myStack,
  maxRaiseTo,
  sliderMin,
  sliderMax,
  sliderValue,
  actionAmount,
  urgentTurn,
  secondsLeft,
  stickyMobile = false,
  compact = false,
  onActionAmount,
  onAction,
  onQuickAmount,
  onStandUp,
  onReady,
}: ActionControlsProps) {
  const game = table.game;
  const inLobby = table.status === 'lobby';
  const canAdjustBetAmount = isSeated && myTurn;
  const [confirmAllIn, setConfirmAllIn] = useState(false);

  const actionBtnClass =
    'control-btn rounded-lg border border-slate-600 px-3 py-2 text-sm font-semibold text-slate-200 disabled:opacity-40 min-h-[44px]';
  const onAllIn = () => {
    if (!compact) {
      onAction('all_in');
      return;
    }
    if (!confirmAllIn) {
      setConfirmAllIn(true);
      window.setTimeout(() => setConfirmAllIn(false), 1800);
      return;
    }
    setConfirmAllIn(false);
    onAction('all_in');
  };
  const seatControls = (
    <div className="mt-3 flex flex-wrap gap-2">
      <button className="rounded-lg border border-slate-600 px-3 py-2 text-sm min-h-[44px] disabled:opacity-40" disabled={!isSeated || !inLobby} onClick={() => onStandUp()}>Stand up</button>
      <button className="rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-950 min-h-[44px] disabled:opacity-40" disabled={!isSeated || !inLobby} onClick={() => onReady(true)}>Ready</button>
      <button className="rounded-lg border border-slate-600 px-3 py-2 text-sm min-h-[44px] disabled:opacity-40" disabled={!isSeated || !inLobby} onClick={() => onReady(false)}>Not Ready</button>
    </div>
  );

  return (
    <div className={`${stickyMobile ? 'sticky bottom-0 z-50 sm:static mobile-action-safe border-t border-emerald-300/25 shadow-[0_-12px_30px_rgba(2,6,23,0.55)]' : ''} rounded-2xl border border-slate-700 bg-slate-900/92 p-3 sm:p-4 shadow-[0_10px_24px_rgba(2,6,23,0.35)]`}>
      <div className={`grid gap-4 ${compact ? 'grid-cols-1' : 'lg:grid-cols-[1.3fr_1fr]'}`}>
        <div>
          <p className="text-[11px] uppercase tracking-[0.17em] text-slate-300">Action Controls</p>
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-lg border border-slate-700/80 bg-black/20 p-2">
            <div className="rounded-md bg-slate-800/40 px-2 py-1">
              <p className="text-[10px] uppercase tracking-[0.08em] text-slate-400">To Call</p>
              <p className={`${compact ? 'text-sm' : 'text-base'} font-semibold text-slate-100`}>{formatChips(toCall)}</p>
            </div>
            <div className="rounded-md bg-slate-800/40 px-2 py-1">
              <p className="text-[10px] uppercase tracking-[0.08em] text-slate-400">Min Raise</p>
              <p className={`${compact ? 'text-sm' : 'text-base'} font-semibold text-slate-100`}>{formatChips(minRaiseTo)}</p>
            </div>
            <div className="rounded-md bg-slate-800/40 px-2 py-1">
              <p className="text-[10px] uppercase tracking-[0.08em] text-slate-400">Stack</p>
              <p className={`${compact ? 'text-sm' : 'text-base'} font-semibold text-slate-100`}>{formatChips(myStack)}</p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <button className={actionBtnClass} disabled={!myTurn || !isSeated} onClick={() => onAction('fold')}>Fold</button>
            <button className={actionBtnClass} disabled={!myTurn || !isSeated || toCall !== 0} onClick={() => onAction('check')}>Check</button>
            <button className={actionBtnClass} disabled={!myTurn || !isSeated || toCall === 0} onClick={() => onAction('call')}>
              {toCall > 0 ? `Call ${formatChips(toCall)}` : 'Call'}
            </button>
            <button className="control-btn rounded-lg border border-rose-400/45 bg-rose-500/12 px-3 py-2 text-sm font-semibold text-rose-100 disabled:opacity-40 min-h-[44px]" disabled={!myTurn || !isSeated} onClick={onAllIn}>
              {confirmAllIn ? 'Confirm All-in' : 'All-in'}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              className="control-input w-28 sm:w-36 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-semibold min-h-[44px]"
              type="number"
              min={0}
              max={maxRaiseTo}
              disabled={!canAdjustBetAmount}
              value={actionAmount}
              onChange={(event) => onActionAmount(Number(event.target.value))}
            />
            <button className="control-btn rounded-lg border border-emerald-400/40 bg-emerald-500/16 px-3 py-2 font-semibold text-emerald-100 disabled:opacity-40 min-h-[44px]" disabled={!myTurn || !isSeated} onClick={() => onAction('bet')}>Bet</button>
            <button className="control-btn rounded-lg bg-emerald-500 px-3 py-2 font-semibold text-slate-950 shadow-[0_6px_14px_rgba(16,185,129,0.32)] disabled:opacity-40 min-h-[44px]" disabled={!myTurn || !isSeated} onClick={() => onAction('raise')}>Raise</button>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Raise range: {formatChips(sliderMin)} to {formatChips(sliderMax)}
          </p>

          <input
            className="mt-3 w-full accent-emerald-400 min-h-[28px]"
            type="range"
            min={sliderMin}
            max={sliderMax}
            value={sliderValue}
            disabled={!canAdjustBetAmount}
            onChange={(event) => onActionAmount(Number(event.target.value))}
          />

          <div className="mt-2 flex gap-2 overflow-x-auto pb-1 text-xs">
            <button className="control-btn rounded border border-slate-600 px-2 py-1 whitespace-nowrap min-h-[36px] disabled:opacity-40" disabled={!canAdjustBetAmount} onClick={() => onQuickAmount('min')}>Min</button>
            <button className="control-btn rounded border border-slate-600 px-2 py-1 whitespace-nowrap min-h-[36px] disabled:opacity-40" disabled={!canAdjustBetAmount} onClick={() => onQuickAmount('halfpot')}>1/2 pot</button>
            <button className="control-btn rounded border border-slate-600 px-2 py-1 whitespace-nowrap min-h-[36px] disabled:opacity-40" disabled={!canAdjustBetAmount} onClick={() => onQuickAmount('twothirds')}>2/3 pot</button>
            <button className="control-btn rounded border border-slate-600 px-2 py-1 whitespace-nowrap min-h-[36px] disabled:opacity-40" disabled={!canAdjustBetAmount} onClick={() => onQuickAmount('pot')}>Pot</button>
            <button className="control-btn rounded border border-slate-600 px-2 py-1 whitespace-nowrap min-h-[36px] disabled:opacity-40" disabled={!canAdjustBetAmount} onClick={() => onQuickAmount('allin')}>All-in</button>
          </div>

          {game?.actorUserId && (
            <p className={`mt-3 text-xs font-medium ${urgentTurn ? 'text-rose-300' : 'text-slate-300'}`}>
              {myTurn ? 'Your action now' : 'Waiting on action...'}{urgentTurn ? ' timer running low' : ''}
            </p>
          )}
          {!isSeated && (
            <p className="mt-2 text-xs text-slate-400">Take a seat to play this hand.</p>
          )}
          {compact && seatControls}
        </div>

        <div className={compact ? 'hidden sm:block' : ''}>
          <p className="text-[11px] uppercase tracking-[0.17em] text-slate-400">Seat / Status</p>
          {!compact && seatControls}

          <div className="mt-4 rounded-lg border border-slate-700 bg-black/24 p-3 text-sm text-slate-300">
            <p>Street: <span className="font-semibold uppercase text-slate-100">{game?.phase ?? 'waiting'}</span></p>
            <p className="mt-1">Turn: <span className="font-semibold text-slate-100">{game?.actorUserId ? table.players.find((p) => p.userId === game.actorUserId)?.displayName ?? 'Unknown' : 'None'}</span></p>
            {secondsLeft !== null && (
              <p className={`mt-1 font-semibold ${urgentTurn && game?.actorUserId === identityUserId ? 'text-rose-300' : 'text-slate-200'}`}>
                Time left: {secondsLeft}s
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
