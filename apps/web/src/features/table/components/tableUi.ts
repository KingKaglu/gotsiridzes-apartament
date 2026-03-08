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
  return suit === 'h' || suit === 'd' ? 'poker-card__red' : 'poker-card__black';
}

export function rankLabel(rank: Card['rank']): string {
  return rank === 'T' ? '10' : rank;
}

export function seatPosition(
  seatIndex: number,
  maxPlayers: number,
  density: 'default' | 'compact' | 'tiny' = 'default',
): { left: string; top: string } {
  if (density !== 'default' && maxPlayers === 6) {
    const compactSixMax: Array<{ left: string; top: string }> = [
      { left: '50%', top: '14%' },
      { left: '81%', top: '30%' },
      { left: '83%', top: '70%' },
      { left: '50%', top: '88%' },
      { left: '17%', top: '70%' },
      { left: '19%', top: '30%' },
    ];
    return compactSixMax[seatIndex] || compactSixMax[0] || { left: '50%', top: '50%' };
  }

  if (density !== 'default' && maxPlayers === 5) {
    const compactFiveMax: Array<{ left: string; top: string }> = [
      { left: '50%', top: '14%' },
      { left: '81%', top: '36%' },
      { left: '69%', top: '82%' },
      { left: '31%', top: '82%' },
      { left: '19%', top: '36%' },
    ];
    return compactFiveMax[seatIndex] || compactFiveMax[0] || { left: '50%', top: '50%' };
  }

  if (density !== 'default' && maxPlayers === 4) {
    const compactFourMax: Array<{ left: string; top: string }> = [
      { left: '50%', top: '15%' },
      { left: '81%', top: '50%' },
      { left: '50%', top: '86%' },
      { left: '19%', top: '50%' },
    ];
    return compactFourMax[seatIndex] || compactFourMax[0] || { left: '50%', top: '50%' };
  }

  const angle = (-90 + (360 / maxPlayers) * seatIndex) * (Math.PI / 180);
  const compact = density !== 'default';
  const tiny = density === 'tiny';
  const rx = tiny
    ? maxPlayers <= 2
      ? 43
      : maxPlayers <= 4
        ? 44.2
        : maxPlayers <= 6
          ? 45.4
          : 46.2
    : compact
      ? maxPlayers <= 2
        ? 44
        : maxPlayers <= 4
          ? 45
          : maxPlayers <= 6
            ? 46.2
            : 47
      : maxPlayers <= 2
        ? 44
        : maxPlayers <= 4
          ? 45
          : maxPlayers <= 6
            ? 46.5
            : 47.2;
  const ry = tiny
    ? maxPlayers <= 2
      ? 36.8
      : maxPlayers <= 4
        ? 37.8
        : maxPlayers <= 6
          ? 39
          : 40
    : compact
      ? maxPlayers <= 2
        ? 37.5
        : maxPlayers <= 4
          ? 38.5
          : maxPlayers <= 6
            ? 39.8
            : 41.2
      : maxPlayers <= 2
        ? 38
        : maxPlayers <= 4
          ? 39
          : maxPlayers <= 6
            ? 40.5
            : 42.2;
  const x = 50 + rx * Math.cos(angle);
  const y = 50 + ry * Math.sin(angle);
  return { left: `${x}%`, top: `${y}%` };
}

