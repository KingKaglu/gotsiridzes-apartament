import { AnimatePresence, motion } from 'framer-motion';
import type { Card } from '@poker/shared';
import { PokerCard } from './PokerCard';

interface CommunityBoardProps {
  board: Card[];
  compact?: boolean;
}

export function CommunityBoard({ board, compact = false }: CommunityBoardProps) {
  return (
    <div className={`absolute left-1/2 z-30 flex -translate-x-1/2 ${compact ? 'top-[57%] gap-1 max-[420px]:top-[58%] max-[360px]:top-[60%]' : 'top-[52%] gap-2.5'}`}>
      <AnimatePresence>
        {board.map((card, index) => (
          <motion.div
            key={`${card.rank}${card.suit}${index}`}
            initial={{ y: -36, x: -42 + index * 12, opacity: 0, rotate: -9, rotateY: 84 }}
            animate={{ y: 0, x: 0, opacity: 1, rotate: 0, rotateY: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1], delay: index * 0.07 }}
          >
            <PokerCard card={card} size="board" />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
