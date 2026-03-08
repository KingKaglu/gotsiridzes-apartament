import { AnimatePresence, motion } from 'framer-motion';
import type { Card, PublicPlayerState } from '@poker/shared';
import { PokerCard } from './PokerCard';
import { formatChips } from './tableUi';

interface PlayerSeatProps {
  player: PublicPlayerState;
  isHero: boolean;
  isActing: boolean;
  isWinner?: boolean;
  inLobby?: boolean;
  holeCards: Card[];
  dealtCount: number;
  actionBadge?: string;
  actionDelayBase?: number;
  compact?: boolean;
  strictSmall?: boolean;
}

function Marker({ text, className }: { text: string; className: string }) {
  return <span className={`seat-marker ${className}`}>{text}</span>;
}

export function PlayerSeat({
  player,
  isHero,
  isActing,
  isWinner = false,
  inLobby = false,
  holeCards,
  dealtCount,
  actionBadge,
  actionDelayBase = 0,
  compact = false,
  strictSmall = false,
}: PlayerSeatProps) {
  const isFaded = player.hasFolded || player.isSittingOut;
  const showWaiting = dealtCount === 0 && !strictSmall;
  const showActionBadge = !!actionBadge && !strictSmall;
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.97 }}
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
        boxShadow: isWinner
          ? '0 0 0 1px rgba(52,211,153,0.82),0 0 34px rgba(16,185,129,0.34)'
          : isActing
          ? '0 0 0 1px rgba(34,211,238,0.75),0 0 30px rgba(34,211,238,0.26)'
          : '0 0 0 1px rgba(148,163,184,0.22),0 14px 24px rgba(2,6,23,0.62)',
      }}
      className={`player-seat ${strictSmall ? 'player-seat--strict' : compact ? 'player-seat--compact' : ''} ${isFaded ? 'player-seat--faded' : ''} ${isActing ? 'player-seat--acting' : ''} ${isWinner ? 'player-seat--winner' : ''}`}
      style={{
        minWidth: strictSmall ? 72 : compact ? 88 : 140,
      }}
    >
      {isActing && (
        <div className="player-seat__turn-ring" />
      )}

      <div className="player-seat__head">
        <div className="player-seat__identity">
          <p className="player-seat__name">
            {player.displayName}
            {isHero ? ' | YOU' : ''}
          </p>
          <p className="player-seat__stack">{formatChips(player.stack)}</p>
        </div>
        <div className="player-seat__blinds">
          {player.isSmallBlind && <Marker text="SB" className="seat-marker--sb" />}
          {player.isBigBlind && <Marker text="BB" className="seat-marker--bb" />}
        </div>
      </div>

      <div className="player-seat__cards-wrap">
        <div className="player-seat__cards">
          {dealtCount > 0 ? (
            Array.from({ length: dealtCount }).map((_, idx) => {
              const card = holeCards[idx];
              const hidden = !card;
              const cardDelay = actionDelayBase + idx * 0.02;
              return (
                <div key={`${player.userId}-card-${idx}`} className={`player-seat__card-slot ${idx === 0 ? 'player-seat__card-slot--lead' : ''}`}>
                  <PokerCard
                  card={card}
                    hidden={hidden}
                    size={compact ? 'seat_compact' : 'seat'}
                    reveal={!isHero && !!card}
                    delay={cardDelay}
                    className={
                      compact
                        ? idx === 0
                          ? 'poker-card--tilt-left-soft'
                          : 'poker-card--tilt-right-soft'
                        : idx === 0
                          ? 'poker-card--tilt-left'
                          : 'poker-card--tilt-right'
                    }
                  />
              </div>
            );
            })
          ) : showWaiting ? (
            <div className="player-seat__waiting">Waiting cards</div>
          ) : null}
        </div>
      </div>

      <div className="player-seat__state">
        {inLobby && (player.isReady ? <Marker text="READY" className="seat-marker--ready" /> : <Marker text="NOT READY" className="seat-marker--notready" />)}
        {player.isAllIn && <Marker text="ALL-IN" className="seat-marker--allin" />}
        {player.isSittingOut && <Marker text="SIT OUT" className="seat-marker--sitout" />}
        {!player.isConnected && <Marker text="DISCONNECTED" className="seat-marker--offline" />}
        {isWinner && <Marker text="WINNER" className="seat-marker--winner" />}
      </div>

      <AnimatePresence>
        {player.currentBet > 0 && (
          <motion.div
            initial={{ scale: 0.82, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="player-seat__bet"
          >
            <span className="player-seat__bet-dot" />
            Committed {formatChips(player.currentBet)}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showActionBadge && (
          <motion.div
            key={actionBadge}
            initial={{ opacity: 0, y: 9, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            className="player-seat__badge"
          >
            {actionBadge}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

