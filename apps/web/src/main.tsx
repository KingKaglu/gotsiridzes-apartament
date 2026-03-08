import './styles/index.css';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { clearReconnectToken, loadReconnectToken, loadTableCode } from './services/socket/client';
import { usePokerStore } from './store/pokerStore';
import { PokerTableScene } from './features/table/components/PokerTableScene';
import { usePokerAudio } from './features/table/hooks/usePokerAudio';
import { useResponsive } from './hooks/useResponsive';
import type { ChatMessage, PublicPlayerState } from '@poker/shared';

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
  return <p className="loading-pulse">{text}</p>;
}

function LandingPage() {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState<'create' | null>(null);
  const connect = usePokerStore((state) => state.connect);

  return (
    <main className="landing-page">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="landing-grid"
      >
        <section className="landing-card landing-hero">
          <div className="landing-copy">
            <h1 className="landing-title">Gotsiridzes Apartament</h1>
          </div>

          <div className="landing-actions-panel">
            <input
              className="ui-input landing-name-input"
              placeholder="Display name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
            <div className="landing-actions">
              <button
                className="ui-btn ui-btn--primary"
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
              <Link className="ui-btn ui-btn--ghost" to="/join">
                Join by Code
              </Link>
            </div>
          </div>
        </section>

      </motion.div>
    </main>
  );
}

function CreateTablePage() {
  const navigate = useNavigate();
  const responsive = useResponsive();
  const createTable = usePokerStore((state) => state.createTable);
  const currentTableId = usePokerStore((state) => state.currentTableId);
  const identity = usePokerStore((state) => state.identity);
  const error = usePokerStore((state) => state.error);
  const clearError = usePokerStore((state) => state.clearError);
  const [name, setName] = useState('Gotsiridzes Apartament');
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
  const [mobileSection, setMobileSection] = useState<'setup' | 'rules' | 'schedule'>('setup');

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

  const compactCreateLayout = responsive.isMobile || (responsive.isTablet && responsive.isPortrait);

  const setupSection = (
    <div className="create-form__section">
      <p className="create-form__section-title">Table Setup</p>
      <div className="form-grid create-form__grid">
        <label className="field-label">Table Name<input className="ui-input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field-label">Max Players<input className="ui-input" type="number" min={2} max={10} value={maxPlayers} onChange={(e) => setMaxPlayers(Number(e.target.value))} /></label>
        <label className="field-label">Starting Stack<input className="ui-input" type="number" min={100} value={startingStack} onChange={(e) => setStartingStack(Number(e.target.value))} /></label>
        <label className="field-label">Action Timer (sec)<input className="ui-input" type="number" min={5} max={120} value={actionTimeoutSec} onChange={(e) => setActionTimeoutSec(Number(e.target.value))} /></label>
      </div>
    </div>
  );

  const rulesSection = (
    <>
      <div className="create-form__section">
        <p className="create-form__section-title">Blinds</p>
        <div className="form-grid form-grid--small create-form__grid create-form__grid--blinds">
          <label className="field-label">Small Blind<input className="ui-input" type="number" min={1} value={smallBlind} onChange={(e) => setSmallBlind(Number(e.target.value))} /></label>
          <label className="field-label">Big Blind<input className="ui-input" type="number" min={2} value={bigBlind} onChange={(e) => setBigBlind(Number(e.target.value))} /></label>
        </div>
      </div>

      <div className="create-form__section">
        <p className="create-form__section-title">Room Rules</p>
        <div className="toggle-row create-form__toggles">
          <label className="toggle-label"><input type="checkbox" checked={allowSpectators} onChange={() => setAllowSpectators((v) => !v)} />Allow spectators</label>
          <label className="toggle-label"><input type="checkbox" checked={allowRebuys} onChange={() => setAllowRebuys((v) => !v)} />Allow rebuys</label>
          <label className="toggle-label"><input type="checkbox" checked={blindScheduleEnabled} onChange={() => setBlindScheduleEnabled((v) => !v)} />Blind schedule</label>
        </div>
      </div>
    </>
  );

  const scheduleSection = blindScheduleEnabled ? (
    <div className="create-form__section create-form__section--subtle">
      <p className="create-form__section-title">Blind Schedule</p>
      <div className="form-grid form-grid--small create-form__grid">
        <label className="field-label">Increase every (hands)
          <input className="ui-input" type="number" min={1} max={100} value={blindEveryHands} onChange={(e) => setBlindEveryHands(Number(e.target.value))} />
        </label>
        <label className="field-label">Increase by (%)
          <input className="ui-input" type="number" min={1} max={200} value={blindIncreasePercent} onChange={(e) => setBlindIncreasePercent(Number(e.target.value))} />
        </label>
      </div>
    </div>
  ) : null;

  return (
    <section className="form-page">
      <div className="form-card create-form">
        <div className="create-form__header">
          <h2 className="form-title">Gotsiridzes Apartament</h2>
          <p className="form-subtitle">Create a private table and bring everyone in.</p>
        </div>

        {error && <p className="notice-error">{error}</p>}

        {compactCreateLayout ? (
          <div className="create-form__mobile">
            <div className="create-form__tabs">
              <button
                type="button"
                className={`ui-btn ui-btn--ghost create-form__tab ${mobileSection === 'setup' ? 'create-form__tab--active' : ''}`}
                onClick={() => setMobileSection('setup')}
              >
                Setup
              </button>
              <button
                type="button"
                className={`ui-btn ui-btn--ghost create-form__tab ${mobileSection === 'rules' ? 'create-form__tab--active' : ''}`}
                onClick={() => setMobileSection('rules')}
              >
                Rules
              </button>
              <button
                type="button"
                className={`ui-btn ui-btn--ghost create-form__tab ${mobileSection === 'schedule' ? 'create-form__tab--active' : ''}`}
                onClick={() => setMobileSection('schedule')}
              >
                Schedule
              </button>
            </div>
            <div className="create-form__panel">
              {mobileSection === 'setup' && setupSection}
              {mobileSection === 'rules' && rulesSection}
              {mobileSection === 'schedule' && (scheduleSection ?? <div className="create-form__empty">Enable blind schedule to configure increases.</div>)}
            </div>
          </div>
        ) : (
          <>
            {setupSection}
            {rulesSection}
            {scheduleSection}
          </>
        )}

        <div className="form-actions create-form__actions">
          <button
            className="ui-btn ui-btn--primary"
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
    <section className="form-page">
      <div className="form-card">
      <h2 className="form-title">Gotsiridzes Apartament</h2>
      <p className="form-subtitle">Join the table with your invite code.</p>
      {error && <p className="notice-error">{error}</p>}

      <div className="join-grid">
        <input className="ui-input" placeholder="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        <input className="ui-input" maxLength={6} placeholder="Table code" value={tableCode} onChange={(e) => setTableCode(e.target.value.toUpperCase())} />
        <button
          className="ui-btn ui-btn--primary"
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
      </div>
    </section>
  );
}

function HandHistoryPanel({ history, loading, error }: { history: HandHistoryItem[]; loading: boolean; error: string | null }) {
  return (
    <div className="panel-block">
      <h4 className="panel-title">Hand History</h4>
      {loading && <LoadingPulse text="Loading recent hands..." />}
      {error && <p className="notice-error">{error}</p>}
      <div className="panel-scroll">
        {!loading && history.length === 0 ? (
          <p className="panel-empty">No completed hands yet.</p>
        ) : (
          history.map((item) => (
            <div key={item.handId} className="panel-item">
              <p className="panel-line">Hand #{item.handNumber} | Pot {item.potTotal}</p>
              <p className="panel-line">Winners: {item.winners.length > 0 ? item.winners.map((w) => `${w.displayName} (+${w.winnings})`).join(', ') : 'n/a'}</p>
              <p className="panel-meta">{new Date(item.createdAt).toLocaleString()}</p>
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
    <div className="panel-block">
      <h4 className="panel-title">Action Log</h4>
      <div className="panel-scroll">
        {entries.length === 0 ? (
          <p className="panel-empty">No actions yet in this hand.</p>
        ) : (
          entries
            .slice()
            .reverse()
            .map((entry) => <p key={entry} className="panel-line">{formatActionEntry(entry, players)}</p>)
        )}
      </div>
    </div>
  );
}

function ChatPanel({
  messages,
  identityUserId,
  onSend,
}: {
  messages: ChatMessage[];
  identityUserId: string | null;
  onSend: (text: string) => void;
}) {
  const [text, setText] = useState('');
  return (
    <div className="panel-block">
      <h4 className="panel-title">Table Chat</h4>
      <div className="panel-scroll">
        {messages.length === 0 ? (
          <p className="panel-empty">No messages yet.</p>
        ) : (
          messages.slice(-80).map((message) => (
            <div key={message.id} className="chat-item">
              <p className={`chat-author ${message.userId === identityUserId ? 'chat-author--self' : ''}`}>
                {message.displayName}
              </p>
              <p className="chat-text">{message.text}</p>
            </div>
          ))
        )}
      </div>
      <form
        className="chat-form"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = text.trim();
          if (!trimmed) return;
          onSend(trimmed);
          setText('');
        }}
      >
        <input
          className="ui-input"
          value={text}
          maxLength={240}
          placeholder="Type a message..."
          onChange={(event) => setText(event.target.value)}
        />
        <button
          type="submit"
          className="ui-btn ui-btn--primary"
          disabled={!text.trim()}
        >
          Send
        </button>
      </form>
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
    <div className="drawer-backdrop" onClick={onClose}>
      <div
        className={`drawer-shell ${isMobile ? 'drawer-shell--mobile' : ''}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="drawer-head">
          <h4 className="panel-title">{title}</h4>
          <button className="ui-btn ui-btn--ghost" onClick={onClose}>Close</button>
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
  const sendChat = usePokerStore((state) => state.sendChat);
  const chat = usePokerStore((state) => state.chat);
  const error = usePokerStore((state) => state.error);
  const clearError = usePokerStore((state) => state.clearError);
  const [history, setHistory] = useState<HandHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [rebuyAmount, setRebuyAmount] = useState(1000);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [joinLoading, setJoinLoading] = useState(false);
  const [didRetryWithoutReconnectToken, setDidRetryWithoutReconnectToken] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'none' | 'log' | 'history' | 'info' | 'chat'>('none');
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
    setDidRetryWithoutReconnectToken(false);
  }, [tableId]);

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
    const reconnectToken = didRetryWithoutReconnectToken ? null : loadReconnectToken(tableId);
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
  }, [connect, didRetryWithoutReconnectToken, identity?.displayName, joinTable, table?.tableId, tableId]);

  React.useEffect(() => {
    if (table?.tableId === tableId) {
      setJoinLoading(false);
    }
  }, [table?.tableId, tableId]);

  React.useEffect(() => {
    if (
      !tableId ||
      didRetryWithoutReconnectToken ||
      error !== 'Invalid or expired reconnect token'
    ) {
      return;
    }

    const storedTableCode = loadTableCode(tableId);
    const name = identity?.displayName ?? 'Player';
    if (!storedTableCode) {
      return;
    }

    clearReconnectToken(tableId);
    clearError();
    setDidRetryWithoutReconnectToken(true);
    joinTable({
      tableCode: storedTableCode,
      displayName: name,
    });
  }, [
    clearError,
    didRetryWithoutReconnectToken,
    error,
    identity?.displayName,
    joinTable,
    tableId,
  ]);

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
      <section className="table-page">
        <div className="table-loading">
          {joinLoading ? <LoadingPulse text="Joining table and loading state..." /> : <p className="panel-empty">Waiting for table state...</p>}
          <button
            className="ui-btn ui-btn--ghost"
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
  const verySmall = responsive.category === 'mobile_small';
  const showSideRail =
    responsive.category === 'desktop_wide' ||
    (responsive.category === 'laptop' && !responsive.isPortrait);
  const showMobileTabs = !showSideRail;
  const compactTopActions = responsive.isMobile || responsive.isTablet;
  const preferLandscape = (responsive.isMobile || responsive.isTablet) && responsive.isPortrait;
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

  React.useEffect(() => {
    if (!(responsive.isMobile || responsive.isTablet)) {
      return;
    }

    const orientationApi = (screen as Screen & {
      orientation?: { lock?: (orientation: string) => Promise<void> };
    }).orientation;

    if (!orientationApi?.lock) {
      return;
    }

    orientationApi.lock('landscape').catch(() => undefined);
  }, [responsive.isMobile, responsive.isTablet]);

  return (
    <section className="table-page">
      {preferLandscape && (
        <div className="orientation-lock">
          <div className="orientation-lock__card">
            <div className="orientation-lock__icon" aria-hidden="true">
              <span className="orientation-lock__phone" />
            </div>
            <p className="orientation-lock__eyebrow">Landscape Recommended</p>
            <h3 className="orientation-lock__title">Rotate your device</h3>
            <p className="orientation-lock__copy">
              The poker table is optimized for horizontal play on phones and tablets.
            </p>
          </div>
        </div>
      )}
      <div className="table-header">
        <div className="table-header__meta">
          <h2 className="table-title">{table.settings.name}</h2>
          <p className="table-meta">{verySmall ? <><span className="table-code">{table.tableCode}</span> - {table.settings.smallBlind}/{table.settings.bigBlind}</> : <>Invite: <span className="table-code">{table.tableCode}</span> | Blinds: {table.settings.smallBlind}/{table.settings.bigBlind}</>}</p>
        </div>
        <div className="table-header__actions">
          <div className="table-header__group">
            <span className="status-pill">
              {table.status === 'in_hand' ? 'In hand' : 'Lobby'}
            </span>
            {table.status === 'lobby' && isHost && (
              <button
                className="ui-btn ui-btn--primary"
                disabled={!canStartFromLobby}
                onClick={() => startGame()}
              >
                Start
              </button>
            )}
          </div>
          {!compactTopActions && (
            <div className="table-header__group table-header__group--utility">
              <button
                className="ui-btn ui-btn--ghost"
                onClick={() => {
                  navigator.clipboard?.writeText(table.tableCode).then(() => {
                    setCopiedInvite(true);
                    window.setTimeout(() => setCopiedInvite(false), 1200);
                  }).catch(() => undefined);
                }}
              >
                {copiedInvite ? 'Copied' : 'Copy Code'}
              </button>
              <button className="ui-btn ui-btn--ghost" onClick={() => setMuted((m) => !m)}>{muted ? 'Unmute' : 'Mute'}</button>
              <div className="mini-rebuy">
                <input className="ui-input mini-rebuy__input" type="number" min={1} value={rebuyAmount} onChange={(e) => setRebuyAmount(Number(e.target.value))} />
                <button className="ui-btn ui-btn--ghost" onClick={() => rebuy(rebuyAmount)}>Rebuy</button>
              </div>
            </div>
          )}
          <div className="table-header__group">
            <button className="ui-btn ui-btn--ghost" onClick={() => { leaveTable(); navigate('/'); }}>Leave</button>
          </div>
        </div>
      </div>

      {!verySmall && (
        <div className="table-state">
          {table.status === 'lobby' ? (
            <div className="table-state__row">
              <span className="table-state__label">Lobby</span>
              <span className="table-state__badge">{readyPlayers.length}/{seatedActivePlayers.length} ready</span>
              <span className="table-state__copy">{lobbyStartReason}</span>
            </div>
          ) : (
            <div className="table-state__row">
              <span className="table-state__label">Hand in progress</span>
              <span className="table-state__badge">{table.game?.phase ?? 'preflop'}</span>
            </div>
          )}
        </div>
      )}

      {showMobileTabs && (
        <div className="mobile-tabs">
          <button className="ui-btn ui-btn--ghost mobile-tabs__btn" onClick={() => setMobilePanel('chat')}>Chat</button>
          <button className="ui-btn ui-btn--ghost mobile-tabs__btn" onClick={() => setMobilePanel('log')}>Log</button>
          <button className="ui-btn ui-btn--ghost mobile-tabs__btn" onClick={() => setMobilePanel('history')}>History</button>
          <button className="ui-btn ui-btn--ghost mobile-tabs__btn" onClick={() => setMobilePanel('info')}>Info</button>
        </div>
      )}

      {connectionStatus !== 'connected' && (
        <div className="notice-banner notice-banner--warn">
          Connection lost. Attempting recovery.
          <button className="ui-btn ui-btn--ghost" onClick={() => socket?.connect()}>Reconnect</button>
        </div>
      )}

      {error && (
        <div className="notice-wrap">
          <div className="notice-banner notice-banner--error">
            <p className="notice-error">{error}</p>
            <button className="ui-btn ui-btn--ghost" onClick={() => clearError()}>Dismiss</button>
          </div>
        </div>
      )}

      <div className="table-layout">
        <div className="table-layout__main">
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
            viewportCategory={responsive.category}
            isPortrait={responsive.isPortrait}
            strictSmall={verySmall}
          />
        </div>
        {showSideRail && (
          <aside className="table-layout__rail">
            <ChatPanel messages={chat} identityUserId={identity?.userId ?? null} onSend={sendChat} />
            <ActionLogPanel entries={actionLogEntries} players={table.players} />
            <HandHistoryPanel history={history} loading={historyLoading} error={historyError} />
          </aside>
        )}
      </div>

      <MobileDrawer open={showMobileTabs && mobilePanel === 'chat'} title="Table Chat" onClose={() => setMobilePanel('none')}>
        <ChatPanel messages={chat} identityUserId={identity?.userId ?? null} onSend={sendChat} />
      </MobileDrawer>

      <MobileDrawer open={showMobileTabs && mobilePanel === 'log'} title="Action Log" onClose={() => setMobilePanel('none')}>
        <ActionLogPanel entries={actionLogEntries} players={table.players} />
      </MobileDrawer>
      <MobileDrawer open={showMobileTabs && mobilePanel === 'history'} title="Hand History" onClose={() => setMobilePanel('none')}>
        <HandHistoryPanel history={history} loading={historyLoading} error={historyError} />
      </MobileDrawer>
      <MobileDrawer open={showMobileTabs && mobilePanel === 'info'} title="Table Info" onClose={() => setMobilePanel('none')}>
        <div className="table-info">
          <p>Table: <span className="table-info__value">{table.settings.name}</span></p>
          <p>Invite code: <span className="table-info__value">{table.tableCode}</span></p>
          <p>Blinds: <span className="table-info__value">{table.settings.smallBlind}/{table.settings.bigBlind}</span></p>
          <p>Players: <span className="table-info__value">{table.players.length}/{table.settings.maxPlayers}</span></p>
          <p>Connection: <span className="table-info__value">{connectionStatus}</span></p>
          {compactTopActions && (
            <div className="table-info__actions">
              <button
                className="ui-btn ui-btn--ghost"
                onClick={() => {
                  navigator.clipboard?.writeText(table.tableCode).then(() => {
                    setCopiedInvite(true);
                    window.setTimeout(() => setCopiedInvite(false), 1200);
                  }).catch(() => undefined);
                }}
              >
                {copiedInvite ? 'Copied' : 'Copy Code'}
              </button>
              <button className="ui-btn ui-btn--ghost" onClick={() => setMuted((m) => !m)}>{muted ? 'Unmute' : 'Mute'}</button>
              <input className="ui-input" type="number" min={1} value={rebuyAmount} onChange={(e) => setRebuyAmount(Number(e.target.value))} />
              <button className="ui-btn ui-btn--ghost" onClick={() => rebuy(rebuyAmount)}>Rebuy</button>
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

