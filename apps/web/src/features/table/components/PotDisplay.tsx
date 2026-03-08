import type { SidePot } from '@poker/shared';
import { formatChips } from './tableUi';

interface PotDisplayProps {
  pot: number;
  sidePots: SidePot[];
  compact?: boolean;
}

export function PotDisplay({ pot, sidePots, compact = false }: PotDisplayProps) {
  return (
    <div className={`absolute left-1/2 z-20 -translate-x-1/2 ${compact ? 'top-[39%] max-[420px]:top-[37%] max-[360px]:top-[35%]' : 'top-[38%]'}`}>
      <div className={`rounded-2xl border border-amber-200/35 bg-black/48 text-center text-amber-50 shadow-[0_10px_28px_rgba(2,6,23,0.45)] ${compact ? 'px-2.5 py-1 text-[11px] min-w-[126px] max-[360px]:min-w-[116px]' : 'px-5 py-2.5 text-sm min-w-[190px]'}`}>
        <p className="text-[10px] uppercase tracking-[0.2em] text-amber-200/80">Main Pot</p>
        <p className={`${compact ? 'text-[18px] max-[360px]:text-[16px]' : 'text-[26px]'} font-extrabold leading-none`}>{formatChips(pot)}</p>
        {sidePots.length > 0 && (
          <div className={`mt-1.5 flex flex-wrap justify-center gap-1 ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
            {sidePots.map((entry, idx) => (
              <span key={`side-${idx}-${entry.amount}`} className="rounded-full border border-amber-200/30 bg-amber-300/10 px-2 py-0.5 text-amber-100/95">
                Side {idx + 1}: {formatChips(entry.amount)}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
