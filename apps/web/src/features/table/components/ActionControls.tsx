import { useEffect, useState } from 'react';
import type { TableSnapshot } from '@poker/shared';
import { formatChips } from './tableUi';

interface ActionControlsProps {
  table: TableSnapshot;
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
  strictSmall?: boolean;
  onActionAmount: (amount: number) => void;
  onAction: (action: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all_in') => void;
  onQuickAmount: (kind: 'min' | 'halfpot' | 'twothirds' | 'pot' | 'allin') => void;
  onStandUp: () => void;
  onReady: (ready: boolean) => void;
}

export function ActionControls({
  table,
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
  strictSmall = false,
  onActionAmount,
  onAction,
  onQuickAmount,
  onStandUp,
  onReady,
}: ActionControlsProps) {
  const game = table.game;
  const currentBet = Math.max(0, ...(game?.players ?? []).map((player) => player.currentBet));
  const inLobby = table.status === 'lobby';
  const canAdjustBetAmount = isSeated && myTurn;
  const [confirmAllIn, setConfirmAllIn] = useState(false);
  const [draftAmount, setDraftAmount] = useState(String(actionAmount));
  const step = Math.max(1, table.settings.bigBlind);
  const canBet = myTurn && isSeated && myStack > 0;
  const canCall = canBet && toCall > 0;
  const canCheck = canBet && toCall === 0;
  const canRaiseAction = canBet && sliderMax > 0;

  const clampAmount = (value: number): number => {
    const bounded = Math.max(sliderMin, Math.min(sliderMax, value));
    return Math.max(0, Math.floor(bounded));
  };

  const applyDraft = (raw: string): void => {
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return;
    onActionAmount(clampAmount(parsed));
  };

  const quickTarget = (kind: 'min' | 'halfpot' | 'twothirds' | 'pot' | 'allin'): number => {
    if (kind === 'allin') return sliderMax;
    if (kind === 'min') return sliderMin;
    const ratio = kind === 'halfpot' ? 0.5 : kind === 'twothirds' ? 2 / 3 : 1;
    return clampAmount(Math.floor((game?.pot ?? 0) * ratio));
  };

  const callLabel = canCheck ? 'Check' : `Call ${formatChips(toCall)}`;
  const raiseLabel = toCall > 0 ? 'Raise' : 'Bet';

  const quickKinds: Array<{ kind: 'min' | 'halfpot' | 'twothirds' | 'pot' | 'allin'; label: string }> = [
    { kind: 'min', label: 'Min' },
    { kind: 'halfpot', label: '1/2 Pot' },
    { kind: 'twothirds', label: '2/3 Pot' },
    { kind: 'pot', label: 'Pot' },
    { kind: 'allin', label: 'All-in' },
  ];
  const quickKindsCompact = strictSmall
    ? quickKinds.filter((entry) => entry.kind === 'min' || entry.kind === 'halfpot' || entry.kind === 'allin')
    : compact
      ? quickKinds.filter((entry) => entry.kind !== 'twothirds')
      : quickKinds;

  useEffect(() => {
    setDraftAmount(String(actionAmount));
  }, [actionAmount]);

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
    <div className="seat-controls">
      <button className="action-btn action-btn--ghost" disabled={!isSeated || !inLobby} onClick={() => onStandUp()}>Stand</button>
      <button className="action-btn action-btn--primary" disabled={!isSeated || !inLobby} onClick={() => onReady(true)}>Ready</button>
      <button className="action-btn action-btn--ghost" disabled={!isSeated || !inLobby} onClick={() => onReady(false)}>Not Ready</button>
    </div>
  );

  if (inLobby) {
    return (
      <div className={`action-dock action-dock--lobby ${stickyMobile ? 'action-dock--sticky' : ''}`}>
        <div className="action-dock-top scrollbar-hidden">
          {seatControls}
          <span className="action-chip action-chip--neutral">
            Waiting for hand start
          </span>
        </div>
      </div>
    );
  }

  if (strictSmall) {
    return (
      <div className={`action-dock action-dock--mobile ${stickyMobile ? 'action-dock--sticky' : ''}`}>
        <div className="action-dock-mobile__stats">
          <span className="action-chip action-chip--accent">Call: {formatChips(toCall)}</span>
          <span className="action-chip">Min Raise: {formatChips(minRaiseTo)}</span>
          <span className="action-chip">Stack: {formatChips(myStack)}</span>
          <span className="action-chip">Bet: {formatChips(currentBet)}</span>
        </div>

        {game?.actorUserId && (
          <div className="action-dock-mobile__status">
            <span className={`action-chip ${urgentTurn ? 'action-chip--urgent' : ''}`}>
              {myTurn ? `Your turn${secondsLeft !== null ? ` (${secondsLeft}s)` : ''}` : 'Waiting on action'}
            </span>
          </div>
        )}

        <div className="action-dock-mobile__row action-dock-mobile__row--primary">
          <button className="action-btn action-btn--danger" disabled={!canBet} onClick={() => onAction('fold')}>Fold</button>
          <button className="action-btn action-btn--call" disabled={!canCall && !canCheck} onClick={() => onAction(canCheck ? 'check' : 'call')}>
            {callLabel}
          </button>
          <button className="action-btn action-btn--primary" disabled={!canRaiseAction} onClick={() => onAction(toCall > 0 ? 'raise' : 'bet')}>
            {raiseLabel} {formatChips(actionAmount)}
          </button>
        </div>

        <div className="action-dock-mobile__row action-dock-mobile__row--amount">
          <button
            className="action-btn action-btn--ghost"
            disabled={!canAdjustBetAmount}
            onClick={() => {
              const next = clampAmount(actionAmount - step);
              onActionAmount(next);
              setDraftAmount(String(next));
            }}
          >
            -{step}
          </button>
          <input
            className="control-input amount-input amount-input--mobile"
            type="number"
            min={sliderMin}
            max={maxRaiseTo}
            step={step}
            disabled={!canAdjustBetAmount}
            value={draftAmount}
            onChange={(event) => {
              const raw = event.target.value.replace(/[^\d]/g, '');
              setDraftAmount(raw);
              if (raw) {
                applyDraft(raw);
              }
            }}
            onBlur={() => {
              const parsed = Number.parseInt(draftAmount, 10);
              const resolved = Number.isFinite(parsed) ? clampAmount(parsed) : sliderMin;
              onActionAmount(resolved);
              setDraftAmount(String(resolved));
            }}
          />
          <button
            className="action-btn action-btn--ghost"
            disabled={!canAdjustBetAmount}
            onClick={() => {
              const next = clampAmount(actionAmount + step);
              onActionAmount(next);
              setDraftAmount(String(next));
            }}
          >
            +{step}
          </button>
          <button className="action-btn action-btn--allin" disabled={!myTurn || !isSeated} onClick={onAllIn}>
            {confirmAllIn ? 'Confirm' : 'All-in'}
          </button>
        </div>

        <input
          className="raise-slider raise-slider--mobile"
          type="range"
          min={sliderMin}
          max={sliderMax}
          step={step}
          value={sliderValue}
          disabled={!canAdjustBetAmount}
          onChange={(event) => {
            const next = clampAmount(Number(event.target.value));
            onActionAmount(next);
            setDraftAmount(String(next));
          }}
        />

        <div className="action-dock-mobile__row action-dock-mobile__row--quick">
          {quickKindsCompact.map((entry) => {
            const value = quickTarget(entry.kind);
            const active = value === actionAmount;
            return (
              <button
                key={entry.kind}
                className={`action-btn action-btn--ghost ${active ? 'action-btn--active' : ''}`}
                disabled={!canAdjustBetAmount}
                onClick={() => {
                  onQuickAmount(entry.kind);
                  setDraftAmount(String(value));
                }}
              >
                {entry.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={`action-dock ${stickyMobile ? 'action-dock--sticky' : ''}`}>
      <div className="action-dock-top">
        <span className="action-chip action-chip--accent">
          Call: {formatChips(toCall)}
        </span>
        <span className="action-chip">
          Min Raise: {formatChips(minRaiseTo)}
        </span>
        <span className="action-chip">
          Stack: {formatChips(myStack)}
        </span>
        <span className="action-chip">
          Bet: {formatChips(currentBet)}
        </span>
        {game?.actorUserId && (
          <span className={`action-chip ${urgentTurn ? 'action-chip--urgent' : ''}`}>
            {myTurn ? `Your turn${secondsLeft !== null ? ` (${secondsLeft}s)` : ''}` : 'Waiting on action'}
          </span>
        )}
      </div>

      <div className="action-dock-row action-dock-row--wrap">
        <div className="action-dock-group action-dock-group--actions">
          <button className="action-btn action-btn--danger" disabled={!canBet} onClick={() => onAction('fold')}>Fold</button>
          <button className="action-btn action-btn--call" disabled={!canCall && !canCheck} onClick={() => onAction(canCheck ? 'check' : 'call')}>
            {callLabel}
          </button>
        </div>

        <div className="action-dock-group action-dock-group--amount">
          <button
            className="action-btn action-btn--ghost"
            disabled={!canAdjustBetAmount}
            onClick={() => {
              const next = clampAmount(actionAmount - step);
              onActionAmount(next);
              setDraftAmount(String(next));
            }}
          >
            -{step}
          </button>
          <input
            className="control-input amount-input"
            type="number"
            min={sliderMin}
            max={maxRaiseTo}
            step={step}
            disabled={!canAdjustBetAmount}
            value={draftAmount}
            onChange={(event) => {
              const raw = event.target.value.replace(/[^\d]/g, '');
              setDraftAmount(raw);
              if (raw) {
                applyDraft(raw);
              }
            }}
            onBlur={() => {
              const parsed = Number.parseInt(draftAmount, 10);
              const resolved = Number.isFinite(parsed) ? clampAmount(parsed) : sliderMin;
              onActionAmount(resolved);
              setDraftAmount(String(resolved));
            }}
          />
          <button
            className="action-btn action-btn--ghost"
            disabled={!canAdjustBetAmount}
            onClick={() => {
              const next = clampAmount(actionAmount + step);
              onActionAmount(next);
              setDraftAmount(String(next));
            }}
          >
            +{step}
          </button>
        </div>

        <div className="action-dock-group action-dock-group--slider">
          <input
            className="raise-slider"
            type="range"
            min={sliderMin}
            max={sliderMax}
            step={step}
            value={sliderValue}
            disabled={!canAdjustBetAmount}
            onChange={(event) => {
              const next = clampAmount(Number(event.target.value));
              onActionAmount(next);
              setDraftAmount(String(next));
            }}
          />
        </div>

        <div className="action-dock-group action-dock-group--quick">
          {quickKindsCompact.map((entry) => {
            const value = quickTarget(entry.kind);
            const active = value === actionAmount;
            return (
              <button
                key={entry.kind}
                className={`action-btn action-btn--ghost ${active ? 'action-btn--active' : ''}`}
                disabled={!canAdjustBetAmount}
                onClick={() => {
                  onQuickAmount(entry.kind);
                  setDraftAmount(String(value));
                }}
              >
                {entry.label}
              </button>
            );
          })}
        </div>

        <div className="action-dock-group action-dock-group--commit">
          <button className="action-btn action-btn--primary action-btn--commit" disabled={!canRaiseAction} onClick={() => onAction(toCall > 0 ? 'raise' : 'bet')}>
            {raiseLabel} {formatChips(actionAmount)}
          </button>
          <button className="action-btn action-btn--allin" disabled={!myTurn || !isSeated} onClick={onAllIn}>
            {confirmAllIn ? 'Confirm All-in' : 'All-in'}
          </button>
        </div>
      </div>
    </div>
  );
}

