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
  viewportCategory?: 'mobile_small' | 'mobile_large' | 'tablet' | 'laptop' | 'desktop_wide';
  isPortrait?: boolean;
  strictSmall?: boolean;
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
  viewportCategory = 'desktop_wide',
  isPortrait = false,
  strictSmall = false,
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
    viewportCategory === 'mobile_small'
      ? table.settings.maxPlayers >= 6
        ? 'tiny'
        : 'compact'
      : viewportCategory === 'mobile_large'
        ? table.settings.maxPlayers >= 8
          ? 'tiny'
          : 'compact'
        : compactLayout && table.settings.maxPlayers >= 8
          ? 'tiny'
          : compactLayout
            ? 'compact'
            : 'default';
  const compactPot = viewportCategory === 'mobile_small' || (viewportCategory === 'mobile_large' && isPortrait);
  const compactBoard = viewportCategory === 'mobile_small' || (viewportCategory === 'mobile_large' && isPortrait);
  const compactSeats = viewportCategory === 'mobile_small' || (viewportCategory === 'mobile_large' && table.settings.maxPlayers >= 7);
  const forceCompactSeats =
    viewportCategory === 'mobile_small' ||
    viewportCategory === 'mobile_large' ||
    (viewportCategory === 'tablet' && isPortrait);
  const sceneMinHeight =
    viewportCategory === 'mobile_small'
      ? isPortrait
        ? 248
        : 208
      : viewportCategory === 'mobile_large'
        ? isPortrait
          ? 296
          : 236
        : viewportCategory === 'tablet'
          ? isPortrait
            ? 396
            : 332
          : 420;
  const getSeatPosition = React.useCallback(
    (seatIndex: number): { left: string; top: string } => {
      const base = seatPosition(
        seatIndex,
        table.settings.maxPlayers,
        seatDensity,
      );
      const left = Number.parseFloat(base.left);
      const top = Number.parseFloat(base.top);
      const x = left - 50;
      const y = top - 50;
      const magnitude = Math.hypot(x, y) || 1;
      const inwardOffset =
        viewportCategory === 'mobile_small'
          ? 1.2
          : viewportCategory === 'mobile_large'
            ? 1.6
            : strictSmall
              ? 2.2
              : compactLayout
                ? 1.8
                : 2.2;
      const adjustedLeft = left - (x / magnitude) * inwardOffset;
      const adjustedTop = top - (y / magnitude) * inwardOffset;
      return { left: `${adjustedLeft}%`, top: `${adjustedTop}%` };
    },
    [compactLayout, seatDensity, strictSmall, table.settings.maxPlayers, viewportCategory],
  );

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
    <div className={`table-scene ${compactLayout ? 'table-scene--compact' : ''}`}>
      <div className="poker-room table-scene__room" style={{ minHeight: sceneMinHeight }}>
        <div className="room-vignette table-scene__vignette" />
        <div className="table-shell table-scene__shell">
          <div className="table-felt table-scene__felt" />
          <div className="table-rail table-scene__rail" />
          <div className="table-inner-glow table-scene__inner-glow" />
          <div className="table-light-sweep table-scene__light-sweep" />

          {dealingMessage && (
            <div className="table-scene__dealing">
              {dealingMessage}
            </div>
          )}
          {myTurn && game?.phase !== 'hand_complete' && (
            <div className={`table-scene__turn-banner ${strictSmall ? 'table-scene__turn-banner--small' : ''}`}>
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
                className="table-scene__hand-flash"
              />
            )}
          </AnimatePresence>

          <PotDisplay pot={game?.pot ?? 0} sidePots={game?.sidePots ?? []} compact={compactPot || compactLayout} />
          <CommunityBoard board={game?.board ?? []} compact={compactBoard || compactLayout} />

          {(() => {
            const dealer = table.players.find((player) => player.isDealer);
            if (!dealer) return null;
            const pos = getSeatPosition(dealer.seatIndex);
            const x = Number.parseFloat(pos.left) - 50;
            const y = Number.parseFloat(pos.top) - 50;
            const magnitude = Math.hypot(x, y) || 1;
            const markerDistance =
              viewportCategory === 'mobile_small'
                ? 26
                : viewportCategory === 'mobile_large'
                  ? 30
                  : compactLayout
                    ? 34
                    : 42;
            const ox = (x / magnitude) * markerDistance;
            const oy = (y / magnitude) * markerDistance;
            return (
              <motion.div
                animate={{ left: pos.left, top: pos.top }}
                transition={{ type: 'spring', stiffness: 160, damping: 20 }}
                className="table-scene__dealer-marker-wrap"
                style={{
                  transform: `translate(-50%, -50%) translate(${ox}px, ${oy}px)`,
                }}
              >
                <div className={`table-scene__dealer-marker ${strictSmall ? 'table-scene__dealer-marker--small' : ''}`}>
                  DEALER
                </div>
              </motion.div>
            );
          })()}

          {dealFlights.map((flight) => {
            const to = getSeatPosition(flight.toSeat);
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
                className="table-scene__deal-flight"
              >
                <div className={`table-scene__deal-card ${compactLayout ? 'table-scene__deal-card--compact' : ''}`} />
              </motion.div>
            );
          })}

          {chipFlights.map((chip) => {
            const from = getSeatPosition(chip.fromSeat);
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
                className="table-scene__chip-flight"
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
            const to = getSeatPosition(chip.toSeat);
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
                className="table-scene__chip-flight"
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
            const pos = getSeatPosition(seatIndex);
            const occupant = table.players.find((player) => player.seatIndex === seatIndex) ?? null;

            return (
              <div key={`seat-${seatIndex}`} className="table-scene__seat-anchor" style={pos}>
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
                    compact={forceCompactSeats || compactSeats || compactLayout}
                    strictSmall={strictSmall}
                  />
                ) : (
                  <button
                    onClick={() => onSeatTake(seatIndex)}
                    className="table-scene__empty-seat"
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
                className={`winner-banner ${stickyControls ? 'winner-banner--raised' : ''}`}
              >
                <p className="winner-banner__label">Official Result</p>
                <p className="winner-banner__message">{winnerSummary}</p>
                {winnerTotal > 0 && (
                  <p className="winner-banner__details">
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
        strictSmall={strictSmall}
        onActionAmount={onActionAmount}
        onAction={onAction}
        onQuickAmount={setQuickAmount}
        onStandUp={onStandUp}
        onReady={onReady}
      />
    </div>
  );
}

