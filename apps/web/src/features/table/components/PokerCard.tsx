import { motion } from 'framer-motion';
import type { Card } from '@poker/shared';
import { cardColor, rankLabel, suitSymbol } from './tableUi';

interface PokerCardProps {
  card?: Card;
  hidden?: boolean;
  size?: 'seat' | 'seat_compact' | 'board';
  delay?: number;
  reveal?: boolean;
  className?: string;
}

export function PokerCard({
  card,
  hidden = false,
  size = 'seat',
  delay = 0,
  reveal = false,
  className = '',
}: PokerCardProps) {
  const dimensions =
    size === 'board'
      ? 'h-[90px] w-[64px] max-[420px]:h-[74px] max-[420px]:w-[53px] max-[360px]:h-[66px] max-[360px]:w-[47px] sm:h-[112px] sm:w-[80px]'
      : size === 'seat_compact'
        ? 'h-[54px] w-[39px] max-[360px]:h-[48px] max-[360px]:w-[34px]'
        : 'h-[70px] w-[50px] max-[420px]:h-[62px] max-[420px]:w-[44px]';
  if (hidden || !card) {
    return (
      <motion.div
        initial={{ y: -12, opacity: 0, rotate: -8, scale: 0.96 }}
        animate={{ y: 0, opacity: 1, rotate: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: 'easeOut', delay }}
        className={`${dimensions} rounded-[10px] border border-slate-500/80 bg-[linear-gradient(150deg,#0b1220,#1f2937_52%,#0a1120)] shadow-[0_9px_16px_rgba(2,6,23,0.58)] ${className}`}
      >
        <div className="card-back-pattern h-full w-full rounded-[9px]" />
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ y: -16, opacity: 0, rotateY: reveal ? 90 : 0, scale: 0.97 }}
      animate={{ y: 0, opacity: 1, rotateY: 0, scale: 1 }}
      transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1], delay }}
      className={`${dimensions} rounded-[10px] border border-slate-200/80 bg-white px-1.5 py-1 shadow-[0_9px_18px_rgba(2,6,23,0.45)] ${className}`}
    >
      <div className="flex h-full flex-col justify-between">
        <div>
          <p className={`text-[13px] font-extrabold leading-none ${cardColor(card.suit)}`}>{rankLabel(card.rank)}</p>
          <p className={`text-[15px] leading-none ${cardColor(card.suit)}`}>{suitSymbol(card.suit)}</p>
        </div>
        <div className="self-end rotate-180 text-right">
          <p className={`text-[13px] font-extrabold leading-none ${cardColor(card.suit)}`}>{rankLabel(card.rank)}</p>
          <p className={`text-[15px] leading-none ${cardColor(card.suit)}`}>{suitSymbol(card.suit)}</p>
        </div>
      </div>
    </motion.div>
  );
}
