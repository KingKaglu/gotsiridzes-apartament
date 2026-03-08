import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Card, PrivateGameState, TableSnapshot } from '@poker/shared';
import { ActionControls } from './ActionControls';
import { CommunityBoard } from './CommunityBoard';
import { PlayerSeat } from './PlayerSeat';
import { PotDisplay } from './PotDisplay';
import { formatChips, seatPosition } from './tableUi';

interface TableSceneProps {
  table: TableSnapshot;
  privateGame: PrivateGameState | null;
  identityUserId: string | null;
  dealingStatus: 'idle' | 'starting' | 'dealing' | 'betting';
  dealingMessage: string | null;
  dealtCounts: Record<string, number>;
  dealtPrivateCards: Record<string, Card[]>;
  showdownReveals: Record<string, Card[]>;
  showdownWinners: Array<{ userId: string; amount: number }>;
  actionAmount: number;
  onActionAmount: (amount: number) => void;
  onAction: (action: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all_in') => void;
  onSeatTake: (seatIndex: number) => void;
  onStandUp: () => void;
  onReady: (ready: boolean) => void;
  winnerSummary?: string;
  compactLayout?: boolean;
  stickyControls?: boolean;
}

interface ChipFlight {
  id: string;
  fromSeat: number;
  amount: number;
}

interface DealFlight {
  id: string;
  toSeat: number;
  cardIndex: number;
  jitter: number;
}

interface PayoutFlight {
  id: string;
  toSeat: number;
  amount: number;
}

interface ActionBadge {
  label: string;
  expiresAt: number;
}

function parseActionLabel(
  entry: string,
  players: TableSnapshot['players'],
): { userId: string; label: string } | null {
  const split = entry.split('|');
  const body = split.length >= 2 ? (split[1] ?? '') : entry;
  const [userAndColon, ...rest] = body.trim().split(' ');
  if (!userAndColon || rest.length === 0) return null;

  const rawActor = userAndColon.replace(':', '').trim();
  const action = rest.join(' ').trim();
  if (!rawActor || !action) return null;

  const byUserId = players.find((player) => player.userId === rawActor);
  const byName = players.find(
    (player) => player.displayName.toLowerCase() === rawActor.toLowerCase(),
  );
  const actor = byUserId ?? byName;
  if (!actor) return null;

  const normalized = action.replaceAll('_', ' ').replace(/\s+/g, ' ').trim();
  return { userId: actor.userId, label: normalized.toUpperCase() };
}

export function PokerTableScene({
  table,
  privateGame,
  identityUserId,
  dealingStatus,
  dealingMessage,
  dealtCounts,
  dealtPrivateCards,
  showdownReveals,
  showdownWinners,
  actionAmount,
  onActionAmount,
  onAction,
  onSeatTake,
  onStandUp,
  onReady,
  winnerSummary,
  compactLayout = false,
  stickyControls = false,
}: TableSceneProps) {
  const game = table.game;
  const me = table.players.find((player) => player.userId === identityUserId);
  const isSeated = !!me;
  const myTurn = game?.actorUserId === identityUserId;

  const highestBet = Math.max(0, ...(game?.players ?? []).map((player) => player.currentBet));
  const myStreetBet = game?.players.find((player) => player.userId === identityUserId)?.currentBet ?? 0;
  const toCall = Math.max(0, highestBet - myStreetBet);
  const minRaiseTo = privateGame?.minimumRaiseTo ?? game?.minimumRaiseTo ?? 0;
  const myStack = me?.stack ?? 0;
  const maxRaiseTo = myStack + myStreetBet;
  const seatDensity =
    compactLayout && table.settings.maxPlayers >= 8
      ? 'tiny'
      : compactLayout
        ? 'compact'
        : 'default';

  const [actionBadges, setActionBadges] = React.useState<Record<string, ActionBadge>>({});
  const [chipFlights, setChipFlights] = React.useState<ChipFlight[]>([]);
  const [dealFlights, setDealFlights] = React.useState<DealFlight[]>([]);
  const [payoutFlights, setPayoutFlights] = React.useState<PayoutFlight[]>([]);
  const prevActionLogLenRef = React.useRef(0);
  const prevBetsRef = React.useRef<Record<string, number>>({});
  const prevDealtCountsRef = React.useRef<Record<string, number>>({});
  const prevHandIdRef = React.useRef<string | null>(null);
  const prevDealtHandIdRef = React.useRef<string | null>(null);
  const prevPayoutHandRef = React.useRef<string | null>(null);
  const [handFlash, setHandFlash] = React.useState(false);
  const [showWinnerBanner, setShowWinnerBanner] = React.useState(false);
  const [nowTs, setNowTs] = React.useState(Date.now());
  const timeoutHandlesRef = React.useRef<number[]>([]);

  const scheduleTimeout = React.useCallback((callback: () => void, ms: number): void => {
    const handle = window.setTimeout(callback, ms);
    timeoutHandlesRef.current.push(handle);
  }, []);

  React.useEffect(() => {
    return () => {
      for (const handle of timeoutHandlesRef.current) {
        window.clearTimeout(handle);
      }
      timeoutHandlesRef.current = [];
    };
  }, []);

  React.useEffect(() => {
    if (!game?.handId) return;
    if (prevHandIdRef.current !== null && prevHandIdRef.current !== game.handId) {
      setHandFlash(true);
      scheduleTimeout(() => setHandFlash(false), 620);
    }
    prevHandIdRef.current = game.handId;
  }, [game?.handId, scheduleTimeout]);

  React.useEffect(() => {
    if (winnerSummary && game?.phase === 'hand_complete') {
      setShowWinnerBanner(false);
      const timer = window.setTimeout(() => setShowWinnerBanner(true), 300);
      return () => clearTimeout(timer);
    }
    setShowWinnerBanner(false);
    return undefined;
  }, [winnerSummary, game?.phase]);

  React.useEffect(() => {
    if (!game?.actionDeadlineTs) return;
    const timer = setInterval(() => setNowTs(Date.now()), 350);
    return () => clearInterval(timer);
  }, [game?.actionDeadlineTs]);

  React.useEffect(() => {
    if (!game) return;
    const currentLength = game.actionLog.length;
    if (currentLength <= prevActionLogLenRef.current) return;

    const last = game.actionLog[currentLength - 1];
    const parsed = last ? parseActionLabel(last, table.players) : null;
    if (parsed) {
      const expiresAt = Date.now() + 2000;
      setActionBadges((prev) => ({ ...prev, [parsed.userId]: { label: parsed.label, expiresAt } }));
      scheduleTimeout(() => {
        setActionBadges((prev) => {
          const curr = prev[parsed.userId];
          if (!curr || curr.expiresAt !== expiresAt) return prev;
          const next = { ...prev };
          delete next[parsed.userId];
          return next;
        });
      }, 2100);
    }
    prevActionLogLenRef.current = currentLength;
  }, [game, scheduleTimeout, table.players]);

  React.useEffect(() => {
    if (!game) return;
    const prev = prevBetsRef.current;
    const next: Record<string, number> = {};

    for (const player of game.players) {
      const before = prev[player.userId] ?? 0;
      const after = player.currentBet;
      next[player.userId] = after;
      if (after > before && player.seatIndex >= 0) {
        const flight: ChipFlight = {
          id: `${player.userId}-${Date.now()}-${after}`,
          fromSeat: player.seatIndex,
          amount: after - before,
        };
        setChipFlights((curr) => [...curr, flight]);
        scheduleTimeout(() => {
          setChipFlights((curr) => curr.filter((item) => item.id !== flight.id));
        }, 650);
      }
    }

    prevBetsRef.current = next;
  }, [game?.players, scheduleTimeout]);

  React.useEffect(() => {
    if (!game?.handId) return;

    if (prevDealtHandIdRef.current !== game.handId) {
      prevDealtCountsRef.current = {};
      prevDealtHandIdRef.current = game.handId;
    }

    const byUserSeat = new Map(table.players.map((p) => [p.userId, p.seatIndex]));
    const nextPrev = { ...prevDealtCountsRef.current };

    for (const [userId, count] of Object.entries(dealtCounts)) {
      const prev = prevDealtCountsRef.current[userId] ?? 0;
      const seat = byUserSeat.get(userId);
      if (seat === undefined) continue;

      for (let idx = prev; idx < count; idx += 1) {
        const flight: DealFlight = {
          id: `${game.handId}-${userId}-${idx}-${Date.now()}`,
          toSeat: seat,
          cardIndex: idx,
          jitter: (Math.random() - 0.5) * 6,
        };
        setDealFlights((curr) => [...curr, flight]);
        scheduleTimeout(() => {
          setDealFlights((curr) => curr.filter((item) => item.id !== flight.id));
        }, 240);
      }
      nextPrev[userId] = count;
    }

    prevDealtCountsRef.current = nextPrev;
  }, [dealtCounts, game?.handId, scheduleTimeout, table.players]);

  React.useEffect(() => {
    if (!game?.handId || game.phase !== 'hand_complete' || showdownWinners.length === 0) {
      return;
    }
    if (prevPayoutHandRef.current === game.handId) {
      return;
    }
    prevPayoutHandRef.current = game.handId;

    const flights = showdownWinners
      .map((winner, idx) => {
        const seat = table.players.find((player) => player.userId === winner.userId)?.seatIndex;
        if (seat === undefined) {
          return null;
        }
        return {
          id: `${game.handId}-${winner.userId}-${idx}`,
          toSeat: seat,
          amount: winner.amount,
        };
      })
      .filter((item): item is PayoutFlight => item !== null);

    setPayoutFlights(flights);
    const timer = window.setTimeout(() => setPayoutFlights([]), 900);
    return () => clearTimeout(timer);
  }, [game?.handId, game?.phase, showdownWinners, table.players]);

  const secondsLeft = game?.actionDeadlineTs ? Math.max(0, Math.ceil((game.actionDeadlineTs - nowTs) / 1000)) : null;
  const urgentTurn = myTurn && secondsLeft !== null && secondsLeft <= 5;

  const setQuickAmount = (kind: 'min' | 'halfpot' | 'twothirds' | 'pot' | 'allin'): void => {
    if (!game) return;
    if (kind === 'allin') {
      onActionAmount(maxRaiseTo);
      return;
    }
    if (kind === 'min') {
      onActionAmount(minRaiseTo);
      return;
    }
    const ratio = kind === 'halfpot' ? 0.5 : kind === 'twothirds' ? 2 / 3 : 1;
    const target = Math.floor(game.pot * ratio);
    onActionAmount(Math.min(maxRaiseTo, Math.max(minRaiseTo, target)));
  };

  const sliderMin = Math.min(minRaiseTo, maxRaiseTo);
  const sliderMax = Math.max(minRaiseTo, maxRaiseTo);
  const sliderValue = Math.max(Math.min(actionAmount, sliderMax), sliderMin);
  const winnerTotal = showdownWinners.reduce((sum, item) => sum + item.amount, 0);
  const winnerUserIds = new Set(showdownWinners.map((winner) => winner.userId));
  const winnerNames = showdownWinners
    .map((winner) => table.players.find((player) => player.userId === winner.userId)?.displayName ?? winner.userId)
    .join(', ');

  return (
    <div className={`${compactLayout ? 'space-y-3' : 'space-y-4'}`}>
      <div className="poker-room relative mx-auto w-full max-w-[1060px]">
        <div className="room-vignette absolute inset-0 rounded-[42px]" />
        <div className={`table-shell table-breathe relative mx-auto ${compactLayout ? 'aspect-[16/11]' : 'aspect-[16/10]'} w-full overflow-hidden rounded-[42px] border border-amber-100/20 shadow-[0_24px_72px_rgba(2,6,23,0.7)]`}>
          <div className="table-felt absolute inset-[3%] rounded-[36px] border border-black/35" />
          <div className="table-rail absolute inset-[2.2%] rounded-[38px]" />
          <div className="table-inner-glow absolute inset-[9%] rounded-[30px]" />
          <div className="table-light-sweep pointer-events-none absolute inset-[5%] rounded-[34px]" />

          {dealingMessage && (
            <div className="absolute left-1/2 top-[8%] z-40 -translate-x-1/2 rounded-full border border-slate-300/20 bg-black/40 px-4 py-1 text-xs uppercase tracking-[0.16em] text-slate-100">
              {dealingMessage}
            </div>
          )}
          {myTurn && game?.phase !== 'hand_complete' && (
            <div className="absolute left-1/2 top-[14%] z-40 -translate-x-1/2 rounded-full border border-cyan-300/30 bg-cyan-500/10 px-4 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-cyan-100">
              Your turn{secondsLeft !== null ? ` | ${secondsLeft}s` : ''}
            </div>
          )}

          <AnimatePresence>
            {handFlash && (
              <motion.div
                initial={{ opacity: 0.24 }}
                animate={{ opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.62, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-[7%] rounded-[32px] bg-emerald-200/10"
              />
            )}
          </AnimatePresence>

          <PotDisplay pot={game?.pot ?? 0} sidePots={game?.sidePots ?? []} compact={compactLayout} />
          <CommunityBoard board={game?.board ?? []} compact={compactLayout} />

          {(() => {
            const dealer = table.players.find((player) => player.isDealer);
            if (!dealer) return null;
            const pos = seatPosition(
              dealer.seatIndex,
              table.settings.maxPlayers,
              seatDensity,
            );
            return (
              <motion.div
                layout
                animate={{ left: pos.left, top: pos.top }}
                transition={{ type: 'spring', stiffness: 160, damping: 20 }}
                className="pointer-events-none absolute z-40 -translate-x-[112%] -translate-y-[94%]"
              >
                <div className="rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-extrabold tracking-[0.08em] text-amber-900 shadow-[0_6px_16px_rgba(2,6,23,0.45)]">
                  DEALER
                </div>
              </motion.div>
            );
          })()}

          {dealFlights.map((flight) => {
            const to = seatPosition(
              flight.toSeat,
              table.settings.maxPlayers,
              seatDensity,
            );
            const toLeft = Number.parseFloat(to.left);
            const toTop = Number.parseFloat(to.top);
            return (
              <motion.div
                key={flight.id}
                initial={{ left: '50%', top: '46%', opacity: 0.92, rotate: flight.jitter, scale: 0.96 }}
                animate={{
                  left: [`50%`, `${(50 + toLeft) / 2}%`, `${toLeft}%`],
                  top: ['46%', `${(46 + toTop) / 2 - 4}%`, `${toTop}%`],
                  opacity: [0.95, 0.95, 0],
                  rotate: [flight.jitter, flight.jitter * 0.4, 0],
                  scale: [0.96, 1, 0.98],
                }}
                transition={{ duration: 0.2, ease: [0.24, 0.8, 0.24, 1] }}
                className="pointer-events-none absolute z-50 -translate-x-1/2 -translate-y-1/2"
              >
                <div className={`${compactLayout ? 'h-[52px] w-[37px] max-[360px]:h-[46px] max-[360px]:w-[33px]' : 'h-[74px] w-[53px]'} rounded-[10px] border border-slate-500/80 bg-[linear-gradient(150deg,#0b1220,#1f2937_52%,#0a1120)] shadow-[0_10px_18px_rgba(2,6,23,0.62)]`} />
              </motion.div>
            );
          })}

          {chipFlights.map((chip) => {
            const from = seatPosition(
              chip.fromSeat,
              table.settings.maxPlayers,
              seatDensity,
            );
            const fromLeft = Number.parseFloat(from.left);
            const fromTop = Number.parseFloat(from.top);
            const midLeft = (fromLeft + 50) / 2;
            const midTop = Math.max(20, (fromTop + 41) / 2 - 6);
            return (
              <motion.div
                key={chip.id}
                initial={{ left: from.left, top: from.top, opacity: 1, scale: 0.95, rotate: -4 }}
                animate={{
                  left: [`${fromLeft}%`, `${midLeft}%`, '50%'],
                  top: [`${fromTop}%`, `${midTop}%`, '41%'],
                  opacity: [1, 0.95, 0.32],
                  scale: [0.95, 0.88, 0.74],
                  rotate: [0, 10, 0],
                }}
                transition={{ duration: 0.64, ease: 'easeInOut' }}
                className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
              >
                <div className={`chip-token-stack ${compactLayout ? 'chip-token-stack--compact' : ''}`}>
                  <span />
                  <span />
                  <span />
                </div>
              </motion.div>
            );
          })}

          {payoutFlights.map((chip) => {
            const to = seatPosition(
              chip.toSeat,
              table.settings.maxPlayers,
              seatDensity,
            );
            const toLeft = Number.parseFloat(to.left);
            const toTop = Number.parseFloat(to.top);
            return (
              <motion.div
                key={chip.id}
                initial={{ left: '50%', top: '41%', opacity: 0.9, scale: 0.86 }}
                animate={{
                  left: ['50%', `${(50 + toLeft) / 2}%`, `${toLeft}%`],
                  top: ['41%', `${(41 + toTop) / 2 - 4}%`, `${toTop}%`],
                  opacity: [0.9, 0.95, 0],
                  scale: [0.86, 1, 0.88],
                }}
                transition={{ duration: 0.72, ease: [0.2, 0.8, 0.2, 1] }}
                className="pointer-events-none absolute z-50 -translate-x-1/2 -translate-y-1/2"
              >
                <div className={`chip-token-stack chip-token-stack--win ${compactLayout ? 'chip-token-stack--compact' : ''}`}>
                  <span />
                  <span />
                  <span />
                </div>
              </motion.div>
            );
          })}

          {Array.from({ length: table.settings.maxPlayers }).map((_, seatIndex) => {
            const pos = seatPosition(
              seatIndex,
              table.settings.maxPlayers,
              seatDensity,
            );
            const occupant = table.players.find((player) => player.seatIndex === seatIndex) ?? null;

            return (
              <div key={`seat-${seatIndex}`} className="absolute z-30 -translate-x-1/2 -translate-y-1/2" style={pos}>
                {occupant ? (
                  <PlayerSeat
                    player={occupant}
                    isHero={occupant.userId === identityUserId}
                    isActing={game?.actorUserId === occupant.userId}
                    isWinner={winnerUserIds.has(occupant.userId) && game?.phase === 'hand_complete'}
                    inLobby={table.status === 'lobby' && game?.phase !== 'hand_complete'}
                    holeCards={
                      occupant.userId === identityUserId
                        ? dealtPrivateCards[occupant.userId] ?? privateGame?.selfHoleCards ?? []
                        : showdownReveals[occupant.userId] ?? []
                    }
                    dealtCount={
                      !game
                        ? 0
                        : (dealtCounts[occupant.userId] ??
                          (dealingStatus === 'idle' || dealingStatus === 'betting' ? 2 : 0))
                    }
                    actionBadge={actionBadges[occupant.userId]?.label}
                    actionDelayBase={0.02 * seatIndex}
                    compact={compactLayout}
                  />
                ) : (
                  <button
                    onClick={() => onSeatTake(seatIndex)}
                    className={`rounded-xl border border-dashed border-slate-500/80 bg-black/30 ${compactLayout ? 'px-3 py-2 text-[10px]' : 'px-4 py-3 text-xs'} font-semibold uppercase tracking-[0.08em] text-slate-300 hover:border-emerald-300 hover:text-emerald-100`}
                  >
                    Seat {seatIndex + 1}
                  </button>
                )}
              </div>
            );
          })}

          <AnimatePresence>
            {showWinnerBanner && winnerSummary && game?.phase === 'hand_complete' && (
              <motion.div
                initial={{ opacity: 0, y: 22, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.34, ease: 'easeOut' }}
                className={`absolute left-1/2 z-40 w-[min(94%,600px)] -translate-x-1/2 rounded-xl border border-emerald-200/45 bg-[linear-gradient(180deg,rgba(6,78,59,0.94),rgba(2,44,34,0.94))] px-4 py-2.5 text-center text-emerald-50 shadow-[0_14px_32px_rgba(16,185,129,0.22)] ${stickyControls ? 'bottom-[24%] max-[420px]:bottom-[27%]' : 'bottom-[7%]'}`}
              >
                <p className="text-[10px] uppercase tracking-[0.22em] text-emerald-100/80">Official Result</p>
                <p className="text-sm sm:text-base font-semibold leading-tight">{winnerSummary}</p>
                {winnerTotal > 0 && (
                  <p className="mt-1 text-xs text-emerald-100/85">
                    {showdownWinners.length > 1
                      ? showdownWinners
                          .map((winner) => {
                            const name =
                              table.players.find((player) => player.userId === winner.userId)
                                ?.displayName ?? winner.userId;
                            return `${name} +${formatChips(winner.amount)}`;
                          })
                          .join(' | ')
                      : `${winnerNames} +${formatChips(winnerTotal)} chips`}
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <ActionControls
        table={table}
        identityUserId={identityUserId}
        isSeated={isSeated}
        myTurn={myTurn}
        toCall={toCall}
        minRaiseTo={minRaiseTo}
        myStack={myStack}
        maxRaiseTo={maxRaiseTo}
        sliderMin={sliderMin}
        sliderMax={sliderMax}
        sliderValue={sliderValue}
        actionAmount={actionAmount}
        urgentTurn={urgentTurn}
        secondsLeft={secondsLeft}
        stickyMobile={stickyControls}
        compact={compactLayout}
        onActionAmount={onActionAmount}
        onAction={onAction}
        onQuickAmount={setQuickAmount}
        onStandUp={onStandUp}
        onReady={onReady}
      />
    </div>
  );
}
