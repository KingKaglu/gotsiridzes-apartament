import React from 'react';
import type { TableSnapshot } from '@poker/shared';

type SoundType = 'deal' | 'flip' | 'bet' | 'collect' | 'fold' | 'turn' | 'win' | 'warning';

function frequency(type: SoundType): number {
  if (type === 'deal') return 580;
  if (type === 'flip') return 700;
  if (type === 'bet') return 320;
  if (type === 'collect') return 490;
  if (type === 'fold') return 220;
  if (type === 'turn') return 760;
  if (type === 'win') return 920;
  return 440;
}

export function usePokerAudio(
  table: TableSnapshot | null,
  identityUserId: string | null,
  dealingStatus: 'idle' | 'starting' | 'dealing' | 'betting',
  dealtTotal: number,
) {
  const [muted, setMuted] = React.useState(true);
  const ctxRef = React.useRef<AudioContext | null>(null);
  const prevBoard = React.useRef(0);
  const prevPot = React.useRef(0);
  const prevTurn = React.useRef<string | null>(null);
  const prevPhase = React.useRef<string | null>(null);
  const prevActionCount = React.useRef(0);
  const warnedForDeadline = React.useRef<string | null>(null);
  const prevDealtTotal = React.useRef(0);

  const ensureCtx = React.useCallback((): AudioContext | null => {
    if (muted) return null;
    if (!ctxRef.current) {
      ctxRef.current = new AudioContext();
    }
    return ctxRef.current;
  }, [muted]);

  const play = React.useCallback(
    (type: SoundType) => {
      const ctx = ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type === 'win' ? 'triangle' : type === 'warning' ? 'square' : 'sine';
      osc.frequency.setValueAtTime(frequency(type), now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(type === 'warning' ? 0.11 : 0.07, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (type === 'warning' ? 0.18 : 0.14));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (type === 'warning' ? 0.2 : 0.16));
    },
    [ensureCtx],
  );

  React.useEffect(() => {
    const game = table?.game;
    if (!game) {
      prevBoard.current = 0;
      prevPot.current = 0;
      prevTurn.current = null;
      prevPhase.current = null;
      prevDealtTotal.current = 0;
      return;
    }

    if (dealingStatus === 'dealing' && dealtTotal > prevDealtTotal.current) {
      const delta = dealtTotal - prevDealtTotal.current;
      for (let i = 0; i < delta; i += 1) {
        window.setTimeout(() => play('deal'), i * 45);
      }
    }

    if (game.board.length > prevBoard.current) {
      const diff = game.board.length - prevBoard.current;
      const delay = diff > 1 ? 80 : 120;
      for (let i = 0; i < diff; i += 1) {
        window.setTimeout(() => play('deal'), delay + i * 55);
      }
      window.setTimeout(() => play('flip'), delay + Math.max(0, diff - 1) * 55 + 90);
    }
    if (game.pot > prevPot.current) {
      window.setTimeout(() => play('bet'), 120);
    }
    if (game.actorUserId && game.actorUserId !== prevTurn.current && game.actorUserId === identityUserId) {
      play('turn');
    }
    if (game.phase === 'hand_complete' && prevPhase.current !== 'hand_complete') {
      window.setTimeout(() => play('collect'), 140);
      play('win');
    }
    if (game.actionLog.length > prevActionCount.current) {
      const last = game.actionLog[game.actionLog.length - 1] ?? '';
      if (last.includes(': fold')) {
        play('fold');
      }
    }
    if (game.actionDeadlineTs && game.actorUserId === identityUserId) {
      const secLeft = Math.ceil((game.actionDeadlineTs - Date.now()) / 1000);
      const warnKey = `${game.handId}:${game.actorUserId}`;
      if (secLeft > 0 && secLeft <= 5 && warnedForDeadline.current !== warnKey) {
        warnedForDeadline.current = warnKey;
        play('warning');
      }
    }

    prevBoard.current = game.board.length;
    prevPot.current = game.pot;
    prevTurn.current = game.actorUserId;
    prevPhase.current = game.phase;
    prevActionCount.current = game.actionLog.length;
    prevDealtTotal.current = dealtTotal;
  }, [dealingStatus, dealtTotal, identityUserId, play, table]);

  return { muted, setMuted };
}

