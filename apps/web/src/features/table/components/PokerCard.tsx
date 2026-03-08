import { motion } from 'framer-motion';
import type { Card } from '@poker/shared';
import { cardColor, rankLabel, suitSymbol } from './tableUi';

interface PokerCardProps {
  card?: Card;
  hidden?: boolean;
  size?: 'seat' | 'seat_compact' | 'board' | 'board_compact';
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
  const dimension =
    size === 'board'
      ? { width: 68, height: 96 }
      : size === 'board_compact'
        ? { width: 50, height: 72 }
      : size === 'seat_compact'
        ? { width: 34, height: 48 }
        : { width: 50, height: 70 };
  if (hidden || !card) {
    return (
      <motion.div
        initial={{ y: -12, opacity: 0, rotate: -8, scale: 0.96 }}
        animate={{ y: 0, opacity: 1, rotate: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: 'easeOut', delay }}
        className={`poker-card poker-card--back ${className}`}
        style={dimension}
      >
        <div className="card-back-pattern poker-card__back-inner" />
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ y: -16, opacity: 0, rotateY: reveal ? 90 : 0, scale: 0.97 }}
      animate={{ y: 0, opacity: 1, rotateY: 0, scale: 1 }}
      transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1], delay }}
      className={`poker-card poker-card--front ${className}`}
      style={dimension}
    >
      <div className="poker-card__inner">
        <div className="poker-card__shine" />
        <div>
          <p className={`poker-card__rank ${cardColor(card.suit)}`}>{rankLabel(card.rank)}</p>
          <p className={`poker-card__suit ${cardColor(card.suit)}`}>{suitSymbol(card.suit)}</p>
        </div>
        <div className="poker-card__bottom">
          <p className={`poker-card__rank ${cardColor(card.suit)}`}>{rankLabel(card.rank)}</p>
          <p className={`poker-card__suit ${cardColor(card.suit)}`}>{suitSymbol(card.suit)}</p>
        </div>
      </div>
    </motion.div>
  );
}

