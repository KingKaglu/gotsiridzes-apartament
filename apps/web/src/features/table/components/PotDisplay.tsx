import type { SidePot } from '@poker/shared';
import { formatChips } from './tableUi';

interface PotDisplayProps {
  pot: number;
  sidePots: SidePot[];
  compact?: boolean;
}

export function PotDisplay({ pot, sidePots, compact = false }: PotDisplayProps) {
  return (
    <div className={`pot-display ${compact ? 'pot-display--compact' : ''}`}>
      <div className="pot-display__panel">
        <p className="pot-display__label">Main Pot</p>
        <p className="pot-display__value">{formatChips(pot)}</p>
        {sidePots.length > 0 && (
          <div className="pot-display__sides">
            {sidePots.map((entry, idx) => (
              <span key={`side-${idx}-${entry.amount}`} className="pot-display__side-chip">
                Side {idx + 1}: {formatChips(entry.amount)}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

