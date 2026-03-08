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
}

function Marker({ text, className }: { text: string; className: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wider ${className}`}>{text}</span>;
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
}: PlayerSeatProps) {
  const isFaded = player.hasFolded || player.isSittingOut;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10, scale: 0.97 }}
      animate={{
        opacity: 1,
        y: 0,
        scale: isWinner ? 1.04 : isActing ? 1.035 : 1,
        boxShadow: isWinner
          ? '0 0 0 1px rgba(52,211,153,0.82),0 0 34px rgba(16,185,129,0.34)'
          : isActing
          ? '0 0 0 1px rgba(34,211,238,0.75),0 0 30px rgba(34,211,238,0.26)'
          : '0 0 0 1px rgba(148,163,184,0.22),0 14px 24px rgba(2,6,23,0.62)',
      }}
      className={`relative rounded-xl border bg-slate-900/82 px-2 py-1.5 text-slate-100 backdrop-blur ${compact ? 'min-w-[74px] max-[360px]:min-w-[68px]' : 'min-w-[118px]'} ${isFaded ? 'opacity-55' : ''} ${isActing ? 'turn-pulse' : ''} ${inLobby && player.isReady ? 'border-emerald-400/70' : 'border-slate-700/80'}`}
    >
      {isActing && (
        <div className="pointer-events-none absolute -inset-1 rounded-2xl border border-cyan-300/55 shadow-[0_0_20px_rgba(34,211,238,0.25)]" />
      )}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className={`truncate font-semibold uppercase tracking-[0.06em] ${compact ? 'max-w-[62px] text-[9px] max-[360px]:max-w-[56px]' : 'max-w-[92px] text-[11px]'}`}>
            {player.displayName}
            {isHero ? ' | YOU' : ''}
          </p>
          <p className={`${compact ? 'text-[9px]' : 'text-[11px]'} font-medium text-slate-200`}>{formatChips(player.stack)}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          {player.isSmallBlind && <Marker text="SB" className="bg-cyan-200 text-cyan-900" />}
          {player.isBigBlind && <Marker text="BB" className="bg-amber-200 text-amber-900" />}
        </div>
      </div>

      <div className={`mt-2 flex ${compact ? 'gap-0.5' : 'gap-1'}`}>
        {dealtCount > 0 ? (
          Array.from({ length: dealtCount }).map((_, idx) => {
            const card = holeCards[idx];
            const hidden = !card;
            const cardDelay = actionDelayBase + idx * 0.02;
            return (
              <div key={`${player.userId}-card-${idx}`} className={`${idx === 0 ? '-mr-2' : ''}`}>
                <PokerCard
                  card={card}
                  hidden={hidden}
                  size={compact ? 'seat_compact' : 'seat'}
                  reveal={!isHero && !!card}
                  delay={cardDelay}
                  className={idx === 0 ? '-rotate-[8deg]' : 'rotate-[7deg]'}
                />
              </div>
            );
          })
        ) : (
          <div className="text-[10px] text-slate-400">Waiting cards</div>
        )}
      </div>

      <div className={`mt-1.5 flex flex-wrap gap-1 ${compact ? 'text-[9px]' : 'text-[10px]'}`}>
        {inLobby && (player.isReady ? <Marker text="READY" className="bg-emerald-300 text-emerald-950" /> : <Marker text="NOT READY" className="bg-slate-600 text-slate-100" />)}
        {player.isAllIn && <Marker text="ALL-IN" className="bg-rose-200 text-rose-900" />}
        {player.isSittingOut && <Marker text="SIT OUT" className="bg-slate-600 text-slate-100" />}
        {!player.isConnected && <Marker text="DISCONNECTED" className="bg-slate-500 text-slate-100" />}
        {isWinner && <Marker text="WINNER" className="bg-emerald-200 text-emerald-950" />}
      </div>

      <AnimatePresence>
        {player.currentBet > 0 && !compact && (
          <motion.div
            initial={{ scale: 0.82, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/14 px-2 py-0.5 text-[10px] text-amber-100"
          >
            <span className="h-2 w-2 rounded-full bg-amber-300" />
            Bet {formatChips(player.currentBet)}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {actionBadge && (
          <motion.div
            key={actionBadge}
            initial={{ opacity: 0, y: 9, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full border border-sky-300/40 bg-black/76 px-2 py-0.5 text-[10px] font-semibold tracking-[0.04em] text-sky-100"
          >
            {actionBadge}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
