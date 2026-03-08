import './styles/index.css';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { loadReconnectToken, loadTableCode } from './services/socket/client';
import { usePokerStore } from './store/pokerStore';
import { PokerTableScene } from './features/table/components/PokerTableScene';
import { usePokerAudio } from './features/table/hooks/usePokerAudio';
import { useResponsive } from './hooks/useResponsive';
import type { PublicPlayerState } from '@poker/shared';

interface HandHistoryItem {
  handId: string;
  handNumber: number;
  createdAt: string;
  potTotal: number;
  winners: Array<{ userId: string; displayName: string; winnings: number }>;
}

function useInitSocket(displayName: string): void {
  const connect = usePokerStore((state) => state.connect);
  const initializedRef = React.useRef(false);

  React.useEffect(() => {
    if (initializedRef.current) {
      return;
    }
    initializedRef.current = true;
    connect(displayName);
  }, [connect, displayName]);
}

function LoadingPulse({ text }: { text: string }) {
  return <p className="text-sm text-slate-400 animate-pulse">{text}</p>;
}

function LandingPage() {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState<'create' | null>(null);
  const connect = usePokerStore((state) => state.connect);

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_15%_10%,#123a2d_0,#090f1f_45%,#020617_100%)] px-4 py-8 text-slate-100">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-[1.25fr_1fr]">
        <section className="rounded-3xl border border-emerald-200/20 bg-slate-900/70 p-8 backdrop-blur">
          <p className="text-xs uppercase tracking-[0.32em] text-emerald-300">Texas Hold'em</p>
          <h1 className="mt-3 text-4xl font-black sm:text-5xl">Poker Nights</h1>
          <p className="mt-4 max-w-2xl text-slate-300">
            Private, server-authoritative multiplayer poker with cinematic table visuals, animated flow, and reconnect safety.
          </p>

          <div className="mt-7 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
            <input
              className="rounded-xl border border-slate-700 bg-slate-950/90 px-4 py-3 text-slate-100 outline-none focus:border-emerald-400"
              placeholder="Display name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
            <button
              className="rounded-xl bg-emerald-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={!displayName.trim() || busy === 'create'}
              onClick={() => {
                if (!displayName.trim()) return;
                setBusy('create');
                connect(displayName.trim(), true);
                navigate('/table/new');
              }}
            >
              {busy === 'create' ? 'Opening...' : 'Create Table'}
            </button>
            <Link className="rounded-xl border border-slate-600 px-5 py-3 text-center font-semibold hover:border-slate-400" to="/join">
              Join by Code
            </Link>
          </div>
        </section>

        <section className="rounded-3xl border border-slate-700 bg-slate-900/60 p-8">
          <h2 className="text-xl font-bold">Modern Table Experience</h2>
          <ul className="mt-4 space-y-2 text-sm text-slate-300">
            <li>Oval felt table with real seat geometry.</li>
            <li>Animated cards, chips, and turn highlights.</li>
            <li>Action badges and clear betting HUD.</li>
            <li>Reconnect and sync recovery UX.</li>
          </ul>
        </section>
      </motion.div>
    </main>
  );
}

function CreateTablePage() {
  const navigate = useNavigate();
  const createTable = usePokerStore((state) => state.createTable);
  const currentTableId = usePokerStore((state) => state.currentTableId);
  const identity = usePokerStore((state) => state.identity);
  const error = usePokerStore((state) => state.error);
  const clearError = usePokerStore((state) => state.clearError);
  const [name, setName] = useState('Home Game');
  const [maxPlayers, setMaxPlayers] = useState(6);
  const [startingStack, setStartingStack] = useState(2000);
  const [smallBlind, setSmallBlind] = useState(10);
  const [bigBlind, setBigBlind] = useState(20);
  const [actionTimeoutSec, setActionTimeoutSec] = useState(20);
  const [allowSpectators, setAllowSpectators] = useState(false);
  const [allowRebuys, setAllowRebuys] = useState(true);
  const [blindScheduleEnabled, setBlindScheduleEnabled] = useState(false);
  const [blindEveryHands, setBlindEveryHands] = useState(10);
  const [blindIncreasePercent, setBlindIncreasePercent] = useState(20);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useInitSocket(identity?.displayName ?? 'Player');

  React.useEffect(() => {
    if (currentTableId) {
      setIsSubmitting(false);
      navigate(`/table/${currentTableId}`);
    }
  }, [currentTableId, navigate]);

  React.useEffect(() => {
    if (error) {
      setIsSubmitting(false);
    }
  }, [error]);

  return (
    <section className="mx-auto max-w-4xl p-4 sm:p-6 text-slate-100">
      <h2 className="text-3xl font-bold">Create Private Table</h2>
      <p className="mt-2 text-sm text-slate-400">Configure blinds, stack sizes, and speed.</p>

      {error && <p className="mt-4 rounded-lg border border-rose-500/40 bg-rose-900/25 p-3 text-sm text-rose-200">{error}</p>}

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">Table Name<input className="rounded-lg bg-slate-900 p-2" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-sm">Max Players<input className="rounded-lg bg-slate-900 p-2" type="number" min={2} max={10} value={maxPlayers} onChange={(e) => setMaxPlayers(Number(e.target.value))} /></label>
        <label className="flex flex-col gap-1 text-sm">Starting Stack<input className="rounded-lg bg-slate-900 p-2" type="number" min={100} value={startingStack} onChange={(e) => setStartingStack(Number(e.target.value))} /></label>
        <label className="flex flex-col gap-1 text-sm">Small Blind<input className="rounded-lg bg-slate-900 p-2" type="number" min={1} value={smallBlind} onChange={(e) => setSmallBlind(Number(e.target.value))} /></label>
        <label className="flex flex-col gap-1 text-sm">Big Blind<input className="rounded-lg bg-slate-900 p-2" type="number" min={2} value={bigBlind} onChange={(e) => setBigBlind(Number(e.target.value))} /></label>
        <label className="flex flex-col gap-1 text-sm">Action Timer (sec)<input className="rounded-lg bg-slate-900 p-2" type="number" min={5} max={120} value={actionTimeoutSec} onChange={(e) => setActionTimeoutSec(Number(e.target.value))} /></label>
      </div>

      <div className="mt-4 flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={allowSpectators} onChange={() => setAllowSpectators((v) => !v)} />Allow spectators</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={allowRebuys} onChange={() => setAllowRebuys((v) => !v)} />Allow rebuys</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={blindScheduleEnabled} onChange={() => setBlindScheduleEnabled((v) => !v)} />Blind schedule</label>
      </div>

      {blindScheduleEnabled && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">Increase every (hands)
            <input className="rounded-lg bg-slate-900 p-2" type="number" min={1} max={100} value={blindEveryHands} onChange={(e) => setBlindEveryHands(Number(e.target.value))} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Increase by (%)
            <input className="rounded-lg bg-slate-900 p-2" type="number" min={1} max={200} value={blindIncreasePercent} onChange={(e) => setBlindIncreasePercent(Number(e.target.value))} />
          </label>
        </div>
      )}

      <div className="mt-6 flex items-center gap-3">
        <button
          className="rounded-xl bg-emerald-500 px-5 py-3 font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isSubmitting}
          onClick={() => {
            clearError();
            setIsSubmitting(true);
            createTable({
              name,
              maxPlayers,
              startingStack,
              smallBlind,
              bigBlind,
              actionTimeoutSec,
              allowSpectators,
              allowRebuys,
              blindIncreaseSchedule: blindScheduleEnabled ? { everyHands: blindEveryHands, increasePercent: blindIncreasePercent } : null,
            });
          }}
        >
          {isSubmitting ? 'Creating...' : 'Create Table'}
        </button>
        {isSubmitting && <LoadingPulse text="Creating table..." />}
      </div>
    </section>
  );
}

function JoinPage() {
  const identity = usePokerStore((state) => state.identity);
  const joinTable = usePokerStore((state) => state.joinTable);
  const currentTableId = usePokerStore((state) => state.currentTableId);
  const error = usePokerStore((state) => state.error);
  const clearError = usePokerStore((state) => state.clearError);
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState(identity?.displayName ?? '');
  const [tableCode, setTableCode] = useState('');
  const [busy, setBusy] = useState(false);

  useInitSocket(identity?.displayName ?? 'Player');

  React.useEffect(() => {
    if (currentTableId) {
      setBusy(false);
      navigate(`/table/${currentTableId}`);
    }
  }, [currentTableId, navigate]);

  React.useEffect(() => {
    if (error) {
      setBusy(false);
    }
  }, [error]);

  return (
    <section className="mx-auto max-w-xl p-6 text-slate-100">
      <h2 className="text-3xl font-bold">Join Private Table</h2>
      <p className="mt-2 text-sm text-slate-400">Enter your invite code exactly as shared by the host.</p>
      {error && <p className="mt-4 rounded-lg border border-rose-500/40 bg-rose-900/25 p-3 text-sm text-rose-200">{error}</p>}

      <div className="mt-5 flex flex-col gap-3">
        <input className="rounded-lg bg-slate-900 p-3" placeholder="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        <input className="rounded-lg bg-slate-900 p-3 uppercase" maxLength={6} placeholder="Table code" value={tableCode} onChange={(e) => setTableCode(e.target.value.toUpperCase())} />
        <button
          className="rounded-xl bg-emerald-500 px-5 py-3 font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={busy || !displayName.trim() || tableCode.trim().length !== 6}
          onClick={() => {
            if (!displayName.trim()) return;
            clearError();
            setBusy(true);
            usePokerStore.getState().connect(displayName.trim(), true);
            joinTable({ tableCode, displayName: displayName.trim() });
          }}
        >
          {busy ? 'Joining...' : 'Join Table'}
        </button>
      </div>
    </section>
  );
}

function HandHistoryPanel({ history, loading, error }: { history: HandHistoryItem[]; loading: boolean; error: string | null }) {
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/85 p-4">
      <h4 className="font-semibold">Hand History</h4>
      {loading && <LoadingPulse text="Loading recent hands..." />}
      {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
      <div className="mt-2 max-h-64 space-y-2 overflow-auto text-sm text-slate-300">
        {!loading && history.length === 0 ? (
          <p className="text-slate-500">No completed hands yet.</p>
        ) : (
          history.map((item) => (
            <div key={item.handId} className="rounded-lg border border-slate-700 p-2">
              <p className="font-medium">Hand #{item.handNumber} | Pot {item.potTotal}</p>
              <p className="text-slate-400">Winners: {item.winners.length > 0 ? item.winners.map((w) => `${w.displayName} (+${w.winnings})`).join(', ') : 'n/a'}</p>
              <p className="text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function formatActionEntry(entry: string, players: PublicPlayerState[]): string {
  const [left, right] = entry.split('|');
  const actionSegment = right ?? left ?? entry;
  const [playerSegment, ...rest] = actionSegment.trim().split(' ');
  const rawUserId = (playerSegment ?? '').replace(':', '');
  const playerName = players.find((player) => player.userId === rawUserId)?.displayName ?? rawUserId;
  const actionText = rest.join(' ').replaceAll('_', ' ').trim();
  if (!actionText) {
    return entry;
  }
  return `${playerName}: ${actionText}`;
}

function ActionLogPanel({ entries, players }: { entries: string[]; players: PublicPlayerState[] }) {
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/85 p-4">
      <h4 className="font-semibold">Action Log</h4>
      <div className="mt-2 max-h-52 space-y-1 overflow-auto text-sm text-slate-300">
        {entries.length === 0 ? (
          <p className="text-slate-500">No actions yet in this hand.</p>
        ) : (
          entries
            .slice()
            .reverse()
            .map((entry) => <p key={entry}>{formatActionEntry(entry, players)}</p>)
        )}
      </div>
    </div>
  );
}

function MobileDrawer({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  const isMobile = typeof window !== 'undefined' ? window.innerWidth < 768 : false;
  return (
    <div className="fixed inset-0 z-[70] bg-black/55 p-3 sm:p-4" onClick={onClose}>
      <div
        className={`w-full overflow-auto border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-2xl ${
          isMobile
            ? 'fixed bottom-0 left-0 right-0 max-h-[72vh] rounded-t-2xl rounded-b-none'
            : 'mx-auto mt-10 max-h-[80vh] max-w-lg rounded-xl'
        }`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h4 className="font-semibold">{title}</h4>
          <button className="rounded border border-slate-600 px-2 py-1 text-xs" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function TablePage() {
  const { tableId } = useParams();
  const navigate = useNavigate();
  const identity = usePokerStore((state) => state.identity);
  const table = usePokerStore((state) => state.table);
  const privateGame = usePokerStore((state) => state.privateGame);
  const dealing = usePokerStore((state) => state.dealing);
  const currentTableId = usePokerStore((state) => state.currentTableId);
  const joinTable = usePokerStore((state) => state.joinTable);
  const connect = usePokerStore((state) => state.connect);
  const socket = usePokerStore((state) => state.socket);
  const connectionStatus = usePokerStore((state) => state.connectionStatus);
  const takeSeat = usePokerStore((state) => state.takeSeat);
  const standUp = usePokerStore((state) => state.standUp);
  const readyUp = usePokerStore((state) => state.readyUp);
  const setActionAmount = usePokerStore((state) => state.setActionAmount);
  const actionAmount = usePokerStore((state) => state.actionState.amount);
  const act = usePokerStore((state) => state.act);
  const startGame = usePokerStore((state) => state.startGame);
  const rebuy = usePokerStore((state) => state.rebuy);
  const requestReconnectToken = usePokerStore((state) => state.requestReconnectToken);
  const requestReconnectState = usePokerStore((state) => state.requestReconnectState);
  const leaveTable = usePokerStore((state) => state.leaveTable);
  const error = usePokerStore((state) => state.error);
  const clearError = usePokerStore((state) => state.clearError);
  const [history, setHistory] = useState<HandHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [rebuyAmount, setRebuyAmount] = useState(1000);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [joinLoading, setJoinLoading] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'none' | 'log' | 'history' | 'info'>('none');
  const responsive = useResponsive();

  const dealtTotal = Object.values(dealing.dealtCounts).reduce((sum, value) => sum + value, 0);
  const { muted, setMuted } = usePokerAudio(
    table,
    identity?.userId ?? null,
    dealing.status,
    dealtTotal,
  );

  useInitSocket(identity?.displayName ?? 'Player');

  React.useEffect(() => {
    if (!tableId) {
      navigate('/');
      return;
    }
    if (currentTableId && currentTableId !== tableId) {
      navigate(`/table/${currentTableId}`);
    }
  }, [currentTableId, navigate, tableId]);

  React.useEffect(() => {
    if (!tableId || table?.tableId === tableId) {
      return;
    }

    const name = identity?.displayName ?? 'Player';
    const reconnectToken = loadReconnectToken(tableId);
    const storedTableCode = loadTableCode(tableId);
    setJoinLoading(true);

    const rejoin = async (): Promise<void> => {
      try {
        connect(name);
        if (!storedTableCode) {
          setJoinLoading(false);
          return;
        }
        joinTable({
          tableCode: storedTableCode,
          displayName: name,
          reconnectToken: reconnectToken ?? undefined,
        });
      } catch {
        setJoinLoading(false);
      }
    };

    void rejoin();
  }, [connect, identity?.displayName, joinTable, table?.tableId, tableId]);

  React.useEffect(() => {
    if (table?.tableId === tableId) {
      setJoinLoading(false);
    }
  }, [table?.tableId, tableId]);

  React.useEffect(() => {
    if (!table?.tableId || !identity?.userId) {
      return;
    }
    requestReconnectToken();
  }, [identity?.userId, requestReconnectToken, table?.tableId]);

  React.useEffect(() => {
    if (!table?.tableId || connectionStatus !== 'connected') {
      return;
    }
    requestReconnectState();
  }, [connectionStatus, requestReconnectState, table?.tableId]);

  React.useEffect(() => {
    if (!tableId || !table?.tableCode) return;

    const loadHistory = async (): Promise<void> => {
      setHistoryLoading(true);
      setHistoryError(null);
      try {
        const response = await fetch(
          `${import.meta.env.VITE_SERVER_URL ?? 'http://localhost:4000'}/api/tables/${tableId}/history?tableCode=${encodeURIComponent(table.tableCode)}`,
        );
        if (!response.ok) {
          setHistoryError('Failed to load hand history.');
          setHistoryLoading(false);
          return;
        }
        const payload = (await response.json()) as { history?: HandHistoryItem[] };
        setHistory(payload.history ?? []);
      } catch {
        setHistoryError('Network error while loading history.');
      } finally {
        setHistoryLoading(false);
      }
    };

    void loadHistory();
  }, [tableId, table?.tableCode, table?.game?.phase]);

  if (!table) {
    return (
      <section className="mx-auto max-w-5xl p-6 text-slate-100">
        <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-6">
          {joinLoading ? <LoadingPulse text="Joining table and loading state..." /> : <p className="text-slate-300">Waiting for table state...</p>}
          <button
            className="mt-4 rounded-lg border border-slate-600 px-4 py-2"
            onClick={() => {
              if (socket && !socket.connected) {
                socket.connect();
              }
            }}
          >
            Retry Connection
          </button>
        </div>
      </section>
    );
  }

  const isHost = !!identity && table.hostUserId === identity.userId;
  const winnerSummary =
    table.game?.phase === 'hand_complete'
      ? dealing.showdownSummary ??
        (history[0]?.winners.length
          ? `${history[0].winners.map((winner) => `${winner.displayName} +${winner.winnings}`).join(' | ')}`
          : 'Hand complete')
      : undefined;
  const actionLogEntries = table.game?.actionLog ?? [];
  const compactLayout = responsive.isMobile || responsive.isTablet;
  const stickyControls = responsive.isMobile || (responsive.isTablet && responsive.isPortrait);
  const showDesktopSidePanel =
    responsive.category === 'desktop_wide' ||
    (!responsive.isPortrait && responsive.category === 'laptop');
  const compactTopActions = responsive.isMobile;
  const seatedActivePlayers = table.players.filter(
    (player) => !player.isSittingOut && player.stack > 0 && player.isConnected,
  );
  const readyPlayers = seatedActivePlayers.filter((player) => player.isReady);
  const canStartFromLobby =
    table.status === 'lobby' &&
    seatedActivePlayers.length >= 2 &&
    readyPlayers.length === seatedActivePlayers.length;
  const lobbyStartReason =
    seatedActivePlayers.length < 2
      ? 'Need at least two connected seated players.'
      : readyPlayers.length < seatedActivePlayers.length
        ? `Waiting for all players to ready up (${readyPlayers.length}/${seatedActivePlayers.length}).`
        : 'All players ready. Host can start the table.';

  return (
    <section className={`mx-auto max-w-7xl p-2 sm:p-4 text-slate-100 ${stickyControls ? 'pb-32 sm:pb-20' : ''}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700 bg-slate-900/82 p-3 sm:mb-4 sm:gap-3 sm:p-4">
        <div>
          <h2 className="text-lg font-bold sm:text-2xl">{table.settings.name}</h2>
          <p className="text-xs text-slate-400 sm:text-sm">Invite: <span className="font-mono text-emerald-300">{table.tableCode}</span> | Blinds: {table.settings.smallBlind}/{table.settings.bigBlind}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.09em] ${table.status === 'in_hand' ? 'bg-emerald-500/20 text-emerald-200' : 'bg-slate-700/60 text-slate-200'}`}>
            {table.status === 'in_hand' ? 'In hand' : 'Lobby'}
          </span>
          {!compactTopActions && (
            <>
              <button
                className="rounded-lg border border-slate-600 px-3 py-2 text-xs sm:text-sm min-h-[44px]"
                onClick={() => {
                  navigator.clipboard?.writeText(table.tableCode).then(() => {
                    setCopiedInvite(true);
                    window.setTimeout(() => setCopiedInvite(false), 1200);
                  }).catch(() => undefined);
                }}
              >
                {copiedInvite ? 'Copied' : 'Copy Code'}
              </button>
              <button className="rounded-lg border border-slate-600 px-3 py-2 text-xs sm:text-sm min-h-[44px]" onClick={() => setMuted((m) => !m)}>{muted ? 'Unmute' : 'Mute'}</button>
              <div className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-950/70 px-2 py-1">
                <input className="w-20 sm:w-24 rounded-lg bg-slate-900 px-2 py-2 text-sm min-h-[40px]" type="number" min={1} value={rebuyAmount} onChange={(e) => setRebuyAmount(Number(e.target.value))} />
                <button className="rounded-lg border border-slate-600 px-3 py-2 text-xs sm:text-sm min-h-[40px]" onClick={() => rebuy(rebuyAmount)}>Rebuy</button>
              </div>
            </>
          )}
          {isHost && (
            <button
              className="rounded-lg bg-emerald-500 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-950 min-h-[44px] disabled:opacity-40"
              disabled={table.status === 'in_hand' || !canStartFromLobby}
              onClick={() => startGame()}
            >
              Start
            </button>
          )}
          <button className="rounded-lg border border-slate-600 px-3 py-2 text-xs sm:text-sm min-h-[44px]" onClick={() => { leaveTable(); navigate('/'); }}>Leave</button>
        </div>
      </div>

      <div className="mb-3 rounded-xl border border-slate-700/90 bg-slate-900/72 px-3 py-2 text-xs sm:text-sm text-slate-300">
        {table.status === 'lobby' ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-slate-100">Lobby</span>
            <span className="text-emerald-300">{readyPlayers.length}/{seatedActivePlayers.length} ready</span>
            <span>{lobbyStartReason}</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-slate-100">Hand in progress</span>
            <span className="uppercase tracking-[0.08em]">{table.game?.phase ?? 'preflop'}</span>
          </div>
        )}
      </div>

      {!showDesktopSidePanel && (
        <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
          <button className="rounded-lg border border-slate-600 px-3 py-2 text-xs min-h-[44px]" onClick={() => setMobilePanel('log')}>Action Log</button>
          <button className="rounded-lg border border-slate-600 px-3 py-2 text-xs min-h-[44px]" onClick={() => setMobilePanel('history')}>History</button>
          <button className="rounded-lg border border-slate-600 px-3 py-2 text-xs min-h-[44px]" onClick={() => setMobilePanel('info')}>Table Info</button>
        </div>
      )}

      {connectionStatus !== 'connected' && (
        <div className="mb-3 rounded-xl border border-amber-400/40 bg-amber-900/25 p-3 text-sm text-amber-100">
          Connection lost. Attempting recovery.
          <button className="ml-3 rounded border border-amber-200/40 px-2 py-1" onClick={() => socket?.connect()}>Reconnect now</button>
        </div>
      )}

      {error && (
        <p className="mb-4 rounded-lg border border-rose-400/40 bg-rose-900/20 p-3 text-rose-300">
          {error}
          <button className="ml-3 rounded border border-rose-300/40 px-2 py-1 text-xs" onClick={() => clearError()}>Dismiss</button>
        </p>
      )}

      <div className={`grid gap-3 sm:gap-4 ${showDesktopSidePanel ? 'lg:grid-cols-[1.45fr_1fr]' : 'grid-cols-1'}`}>
        <PokerTableScene
          table={table}
          privateGame={privateGame}
          identityUserId={identity?.userId ?? null}
          dealingStatus={dealing.status}
          dealingMessage={dealing.message}
          dealtCounts={dealing.dealtCounts}
          dealtPrivateCards={dealing.privateCards}
          showdownReveals={dealing.showdownReveals}
          showdownWinners={dealing.showdownWinners}
          actionAmount={actionAmount}
          onActionAmount={onActionAmount => setActionAmount(onActionAmount)}
          onAction={act}
          onSeatTake={takeSeat}
          onStandUp={standUp}
          onReady={readyUp}
          winnerSummary={winnerSummary}
          compactLayout={compactLayout}
          stickyControls={stickyControls}
        />

        {showDesktopSidePanel && (
          <div className="space-y-4">
            <ActionLogPanel entries={actionLogEntries} players={table.players} />
            <HandHistoryPanel history={history} loading={historyLoading} error={historyError} />
          </div>
        )}
      </div>

      <MobileDrawer open={mobilePanel === 'log'} title="Action Log" onClose={() => setMobilePanel('none')}>
        <ActionLogPanel entries={actionLogEntries} players={table.players} />
      </MobileDrawer>
      <MobileDrawer open={mobilePanel === 'history'} title="Hand History" onClose={() => setMobilePanel('none')}>
        <HandHistoryPanel history={history} loading={historyLoading} error={historyError} />
      </MobileDrawer>
      <MobileDrawer open={mobilePanel === 'info'} title="Table Info" onClose={() => setMobilePanel('none')}>
        <div className="space-y-2 text-sm text-slate-300">
          <p>Table: <span className="font-semibold text-slate-100">{table.settings.name}</span></p>
          <p>Invite code: <span className="font-mono text-emerald-300">{table.tableCode}</span></p>
          <p>Blinds: <span className="font-semibold text-slate-100">{table.settings.smallBlind}/{table.settings.bigBlind}</span></p>
          <p>Players: <span className="font-semibold text-slate-100">{table.players.length}/{table.settings.maxPlayers}</span></p>
          <p>Connection: <span className="font-semibold text-slate-100">{connectionStatus}</span></p>
          {compactTopActions && (
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                className="rounded-lg border border-slate-600 px-3 py-2 text-xs min-h-[42px]"
                onClick={() => {
                  navigator.clipboard?.writeText(table.tableCode).then(() => {
                    setCopiedInvite(true);
                    window.setTimeout(() => setCopiedInvite(false), 1200);
                  }).catch(() => undefined);
                }}
              >
                {copiedInvite ? 'Copied' : 'Copy Code'}
              </button>
              <button className="rounded-lg border border-slate-600 px-3 py-2 text-xs min-h-[42px]" onClick={() => setMuted((m) => !m)}>{muted ? 'Unmute' : 'Mute'}</button>
              <input className="w-20 rounded-lg bg-slate-900 px-2 py-2 text-sm min-h-[42px]" type="number" min={1} value={rebuyAmount} onChange={(e) => setRebuyAmount(Number(e.target.value))} />
              <button className="rounded-lg border border-slate-600 px-3 py-2 text-xs min-h-[42px]" onClick={() => rebuy(rebuyAmount)}>Rebuy</button>
            </div>
          )}
        </div>
      </MobileDrawer>
    </section>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/table/new" element={<CreateTablePage />} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/table/:tableId" element={<TablePage />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
