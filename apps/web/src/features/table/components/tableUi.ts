import type { Card } from '@poker/shared';

export function formatChips(value: number): string {
  return new Intl.NumberFormat('en-US').format(Math.max(0, Math.floor(value)));
}

export function suitSymbol(suit: Card['suit']): string {
  if (suit === 'h') return '\u2665';
  if (suit === 'd') return '\u2666';
  if (suit === 'c') return '\u2663';
  return '\u2660';
}

export function cardColor(suit: Card['suit']): string {
  return suit === 'h' || suit === 'd' ? 'text-rose-500' : 'text-slate-900';
}

export function rankLabel(rank: Card['rank']): string {
  return rank === 'T' ? '10' : rank;
}

export function seatPosition(
  seatIndex: number,
  maxPlayers: number,
  density: 'default' | 'compact' | 'tiny' = 'default',
): { left: string; top: string } {
  const angle = (-90 + (360 / maxPlayers) * seatIndex) * (Math.PI / 180);
  const rxBase = maxPlayers <= 2 ? 42 : maxPlayers <= 4 ? 43 : maxPlayers <= 6 ? 44.8 : 46;
  const ryBase = maxPlayers <= 2 ? 33 : maxPlayers <= 4 ? 34.5 : maxPlayers <= 6 ? 36.6 : 39.2;
  const compactDeltaX = density === 'tiny' ? -0.8 : density === 'compact' ? -0.4 : 0;
  const compactDeltaY = density === 'tiny' ? 1.6 : density === 'compact' ? 0.6 : 0;
  const rx = rxBase - compactDeltaX;
  const ry = ryBase - compactDeltaY;
  const x = 50 + rx * Math.cos(angle);
  const y = 50 + ry * Math.sin(angle);
  return { left: `${x}%`, top: `${y}%` };
}
