import type { TableSettings } from '@poker/shared';
import { createDeck, shuffleDeck } from '@poker/shared';
import { assertValidDeck } from '@poker/shared';
import { compareHands, evaluateBestHand } from '@poker/shared';
import { buildSidePots, settlePots } from '@poker/shared';
import type { Card, GamePhase, PlayerAction } from '@poker/shared';
import { generateId } from './ids.js';

export interface EnginePlayer {
  userId: string;
  displayName: string;
  stack: number;
  seatIndex: number | null;
  isReady: boolean;
  isSittingOut: boolean;
  isConnected: boolean;
  holeCards: Card[];
}

export interface HandState {
  handId: string;
  phase: GamePhase;
  board: Card[];
  deck: Card[];
  dealerSeat: number;
  smallBlindSeat: number;
  bigBlindSeat: number;
  actorUserId: string | null;
  actionDeadlineTs: number | null;
  folded: Set<string>;
  allIn: Set<string>;
  pendingToAct: Set<string>;
  totalContributions: Record<string, number>;
  streetContributions: Record<string, number>;
  pot: number;
  sidePots: { amount: number; eligiblePlayerIds: string[] }[];
  currentBet: number;
  minimumRaiseIncrement: number;
  actionLog: string[];
  winners: { userId: string; amount: number }[];
  processedActionIds: Set<string>;
  dealingComplete: boolean;
}

export interface TableEngineState {
  tableId: string;
  tableCode: string;
  hostUserId: string;
  settings: TableSettings;
  status: 'lobby' | 'in_hand';
  seats: Array<string | null>;
  players: Map<string, EnginePlayer>;
  hand: HandState | null;
  handCounter: number;
}

function nextOccupiedSeat(seats: Array<string | null>, fromSeat: number): number {
  for (let offset = 1; offset <= seats.length; offset += 1) {
    const seat = (fromSeat + offset) % seats.length;
    if (seats[seat] !== null) {
      return seat;
    }
  }
  return fromSeat;
}

function occupiedSeatsInOrder(seats: Array<string | null>, startSeat: number): string[] {
  const normalizedStart = ((startSeat % seats.length) + seats.length) % seats.length;
  const out: string[] = [];
  for (let offset = 1; offset <= seats.length; offset += 1) {
    const seat = (normalizedStart + offset) % seats.length;
    const userId = seats[seat];
    if (typeof userId === 'string') {
      out.push(userId);
    }
  }
  return out;
}

function getActivePlayerIds(state: TableEngineState): string[] {
  return [...state.players.values()]
    .filter(
      (player) =>
        player.seatIndex !== null &&
        !player.isSittingOut &&
        player.stack > 0 &&
        player.isConnected &&
        player.isReady,
    )
    .sort((a, b) => (a.seatIndex ?? 0) - (b.seatIndex ?? 0))
    .map((player) => player.userId);
}

function toLog(action: PlayerAction): string {
  return `${action.actionId}|${action.playerId}: ${action.action}${action.amount ? ` ${action.amount}` : ''}`;
}

export class TableEngine {
  public readonly state: TableEngineState;

  constructor(params: {
    tableId: string;
    tableCode: string;
    hostUserId: string;
    settings: TableSettings;
  }) {
    this.state = {
      tableId: params.tableId,
      tableCode: params.tableCode,
      hostUserId: params.hostUserId,
      settings: params.settings,
      status: 'lobby',
      seats: Array.from({ length: params.settings.maxPlayers }, () => null),
      players: new Map<string, EnginePlayer>(),
      hand: null,
      handCounter: 0,
    };
  }

  addOrReconnectPlayer(userId: string, displayName: string): void {
    const existing = this.state.players.get(userId);
    if (existing) {
      existing.displayName = displayName;
      existing.isConnected = true;
      return;
    }

    this.state.players.set(userId, {
      userId,
      displayName,
      stack: this.state.settings.startingStack,
      seatIndex: null,
      isReady: false,
      isSittingOut: false,
      isConnected: true,
      holeCards: [],
    });
  }

  disconnectPlayer(userId: string): void {
    const player = this.state.players.get(userId);
    if (player) {
      player.isConnected = false;
      if (this.state.status === 'lobby') {
        player.isReady = false;
      }
    }
  }

  takeSeat(userId: string, seatIndex: number): void {
    if (this.state.status !== 'lobby') {
      throw new Error('Cannot take a seat while hand is running');
    }
    if (seatIndex < 0 || seatIndex >= this.state.seats.length) {
      throw new Error('Invalid seat');
    }
    if (this.state.seats[seatIndex] !== null) {
      throw new Error('Seat already taken');
    }
    const player = this.requirePlayer(userId);
    if (player.seatIndex !== null) {
      this.state.seats[player.seatIndex] = null;
    }
    player.seatIndex = seatIndex;
    player.isReady = false;
    player.isSittingOut = false;
    this.state.seats[seatIndex] = userId;
  }

  standUp(userId: string): void {
    if (this.state.status !== 'lobby') {
      throw new Error('Cannot stand up while hand is running');
    }
    const player = this.requirePlayer(userId);
    if (player.seatIndex !== null) {
      this.state.seats[player.seatIndex] = null;
      player.seatIndex = null;
      player.isReady = false;
    }
  }

  leaveTable(userId: string): void {
    if (this.state.status !== 'lobby') {
      throw new Error('Cannot leave table while hand is running');
    }
    const player = this.requirePlayer(userId);
    if (player.seatIndex !== null) {
      this.state.seats[player.seatIndex] = null;
    }
    this.state.players.delete(userId);
    if (this.state.hostUserId === userId && this.state.players.size > 0) {
      const nextHost = [...this.state.players.values()].sort((a, b) => {
        if (a.seatIndex === null && b.seatIndex === null) return a.userId.localeCompare(b.userId);
        if (a.seatIndex === null) return 1;
        if (b.seatIndex === null) return -1;
        return a.seatIndex - b.seatIndex;
      })[0];
      if (nextHost) {
        this.state.hostUserId = nextHost.userId;
      }
    }
  }

  setReady(userId: string, ready: boolean): void {
    if (this.state.status !== 'lobby') {
      throw new Error('Ready state can only be changed in lobby');
    }
    const player = this.requirePlayer(userId);
    if (player.seatIndex === null) {
      throw new Error('Must be seated');
    }
    if (!player.isConnected) {
      throw new Error('Disconnected players cannot ready up');
    }
    player.isReady = ready;
  }

  startGame(requestingUserId: string): void {
    if (this.state.hostUserId !== requestingUserId) {
      throw new Error('Only host can start game');
    }
    if (this.state.status === 'in_hand' && this.state.hand) {
      throw new Error('Game already in progress');
    }

    const seatedEligible = [...this.state.players.values()].filter(
      (player) =>
        player.seatIndex !== null &&
        !player.isSittingOut &&
        player.stack > 0 &&
        player.isConnected,
    );
    if (seatedEligible.length < 2) {
      throw new Error('Need at least two connected seated players');
    }
    const notReady = seatedEligible.filter((player) => !player.isReady);
    if (notReady.length > 0) {
      throw new Error('All connected seated players must be ready');
    }

    this.startNextHand();
  }

  startNextHand(): void {
    const activeIds = getActivePlayerIds(this.state);
    if (activeIds.length < 2) {
      this.state.status = 'lobby';
      this.state.hand = null;
      return;
    }

    this.state.status = 'in_hand';
    this.state.handCounter += 1;
    this.maybeIncreaseBlinds();

    for (const player of this.state.players.values()) {
      player.holeCards = [];
      if (player.stack <= 0) {
        player.isSittingOut = true;
      }
    }

    const occupied = activeIds
      .map((userId) => this.requirePlayer(userId))
      .sort((a, b) => (a.seatIndex ?? 0) - (b.seatIndex ?? 0));

    const fallbackDealer = occupied.length > 0 ? (occupied[occupied.length - 1]?.seatIndex ?? 0) : 0;
    const previousDealer = this.state.hand?.dealerSeat ?? fallbackDealer;
    const dealerSeat = nextOccupiedSeat(this.state.seats, previousDealer);
    let smallBlindSeat = nextOccupiedSeat(this.state.seats, dealerSeat);
    let bigBlindSeat = nextOccupiedSeat(this.state.seats, smallBlindSeat);

    if (occupied.length === 2) {
      smallBlindSeat = dealerSeat;
      bigBlindSeat = nextOccupiedSeat(this.state.seats, dealerSeat);
    }

    const deck = shuffleDeck(createDeck());
    assertValidDeck(deck);

    for (let round = 0; round < 2; round += 1) {
      for (const playerId of occupiedSeatsInOrder(this.state.seats, dealerSeat)) {
        const player = this.requirePlayer(playerId);
        if (player.seatIndex === null || player.isSittingOut || player.stack <= 0) {
          continue;
        }
        player.holeCards.push(deck.pop()!);
      }
    }

    const hand: HandState = {
      handId: generateId(`hand${this.state.handCounter}`),
      phase: 'preflop',
      board: [],
      deck,
      dealerSeat,
      smallBlindSeat,
      bigBlindSeat,
      actorUserId: null,
      actionDeadlineTs: null,
      folded: new Set(),
      allIn: new Set(),
      pendingToAct: new Set(),
      totalContributions: {},
      streetContributions: {},
      pot: 0,
      sidePots: [],
      currentBet: 0,
      minimumRaiseIncrement: this.state.settings.bigBlind,
      actionLog: [],
      winners: [],
      processedActionIds: new Set<string>(),
      dealingComplete: false,
    };

    for (const playerId of activeIds) {
      hand.totalContributions[playerId] = 0;
      hand.streetContributions[playerId] = 0;
    }

    this.state.hand = hand;

    this.postBlind(this.state.seats[smallBlindSeat]!, this.state.settings.smallBlind);
    this.postBlind(this.state.seats[bigBlindSeat]!, this.state.settings.bigBlind);

    hand.currentBet = this.state.settings.bigBlind;
    hand.minimumRaiseIncrement = this.state.settings.bigBlind;

    let firstToActSeat = nextOccupiedSeat(this.state.seats, bigBlindSeat);
    if (activeIds.length === 2) {
      firstToActSeat = dealerSeat;
    }

    this.resetPendingToAct(firstToActSeat, null);
    hand.actorUserId = null;
    hand.actionDeadlineTs = null;
  }

  completeInitialDeal(): void {
    const hand = this.requireHand();
    if (hand.dealingComplete) {
      return;
    }
    hand.dealingComplete = true;
    this.advanceActor();
  }

  rebuy(userId: string, amount: number): void {
    if (!this.state.settings.allowRebuys) {
      throw new Error('Rebuys are disabled for this table');
    }
    if (this.state.status !== 'lobby') {
      throw new Error('Rebuy only allowed between hands');
    }
    if (amount <= 0) {
      throw new Error('Invalid rebuy amount');
    }

    const player = this.requirePlayer(userId);
    player.stack += amount;
    player.isSittingOut = false;
  }

  applyAction(action: PlayerAction): void {
    const hand = this.requireHand();
    if (hand.processedActionIds.has(action.actionId)) {
      throw new Error('Duplicate action');
    }
    if (!hand.dealingComplete) {
      throw new Error('Dealing in progress');
    }
    if (hand.phase === 'showdown' || hand.phase === 'hand_complete') {
      throw new Error('Hand already completed');
    }

    if (hand.actorUserId !== action.playerId) {
      throw new Error('Out of turn action');
    }

    const player = this.requirePlayer(action.playerId);
    const toCall = Math.max(0, hand.currentBet - (hand.streetContributions[action.playerId] ?? 0));

    switch (action.action) {
      case 'fold': {
        hand.folded.add(action.playerId);
        hand.pendingToAct.delete(action.playerId);
        hand.actionLog.push(toLog(action));
        break;
      }
      case 'check': {
        if (toCall !== 0) {
          throw new Error('Cannot check when facing a bet');
        }
        hand.pendingToAct.delete(action.playerId);
        hand.actionLog.push(toLog(action));
        break;
      }
      case 'call': {
        if (toCall === 0) {
          throw new Error('Nothing to call');
        }
        const commit = Math.min(player.stack, toCall);
        this.commitChips(action.playerId, commit);
        hand.pendingToAct.delete(action.playerId);
        hand.actionLog.push(toLog({ ...action, amount: commit }));
        if (player.stack === 0) {
          hand.allIn.add(action.playerId);
        }
        break;
      }
      case 'bet': {
        if (hand.currentBet !== 0) {
          throw new Error('Cannot bet when a bet exists, raise instead');
        }
        const amount = action.amount ?? 0;
        const minBet = this.state.settings.bigBlind;
        if (amount < minBet) {
          throw new Error(`Minimum bet is ${minBet}`);
        }
        if (amount > player.stack) {
          throw new Error('Insufficient chips');
        }
        this.commitChips(action.playerId, amount);
        hand.currentBet = hand.streetContributions[action.playerId] ?? 0;
        hand.minimumRaiseIncrement = amount;
        hand.pendingToAct.delete(action.playerId);
        this.resetPendingToActByUser(action.playerId);
        hand.actionLog.push(toLog({ ...action, amount }));
        if (player.stack === 0) {
          hand.allIn.add(action.playerId);
        }
        break;
      }
      case 'raise':
      case 'all_in': {
        const pushAmount = action.action === 'all_in' ? player.stack : (action.amount ?? 0) - (hand.streetContributions[action.playerId] ?? 0);
        if (pushAmount <= 0) {
          throw new Error('Invalid raise amount');
        }
        if (pushAmount > player.stack) {
          throw new Error('Insufficient chips');
        }

        this.commitChips(action.playerId, pushAmount);
        const newContribution = hand.streetContributions[action.playerId] ?? 0;

        if (newContribution <= hand.currentBet && action.action !== 'all_in') {
          throw new Error('Raise must increase total contribution');
        }

        const oldCurrentBet = hand.currentBet;
        const raiseIncrement = newContribution - oldCurrentBet;
        const isFullRaise = raiseIncrement >= hand.minimumRaiseIncrement;
        if (action.action === 'raise' && !isFullRaise) {
          throw new Error(`Minimum raise increment is ${hand.minimumRaiseIncrement}`);
        }

        if (newContribution > hand.currentBet) {
          hand.currentBet = newContribution;
        }

        hand.pendingToAct.delete(action.playerId);
        if (isFullRaise) {
          hand.minimumRaiseIncrement = raiseIncrement;
          this.resetPendingToActByUser(action.playerId);
        }

        hand.actionLog.push(toLog({ ...action, amount: newContribution }));
        if (player.stack === 0) {
          hand.allIn.add(action.playerId);
        }
        break;
      }
      default:
        throw new Error('Unsupported action');
    }

    hand.processedActionIds.add(action.actionId);
    this.resolveAfterAction();
  }

  applyTimeoutAutoAction(userId: string): void {
    const hand = this.state.hand;
    if (
      !hand ||
      hand.phase === 'showdown' ||
      hand.phase === 'hand_complete' ||
      hand.actorUserId !== userId
    ) {
      return;
    }

    const toCall = Math.max(0, hand.currentBet - (hand.streetContributions[userId] ?? 0));
    this.applyAction({
      playerId: userId,
      action: toCall === 0 ? 'check' : 'fold',
      handId: hand.handId,
      actionId: generateId('auto'),
    });
  }

  private resolveAfterAction(): void {
    const hand = this.requireHand();
    const contenders = this.contenders();

    if (contenders.length <= 1) {
      const winner = contenders[0];
      if (winner) {
        const payout = Object.values(hand.totalContributions).reduce((acc, value) => acc + value, 0);
        this.requirePlayer(winner).stack += payout;
        hand.winners = [{ userId: winner, amount: payout }];
        hand.phase = 'hand_complete';
        hand.actorUserId = null;
        hand.actionDeadlineTs = null;
        this.state.status = 'lobby';
      }
      return;
    }

    if (hand.pendingToAct.size > 0) {
      this.advanceActor();
      return;
    }

    this.refundUncalledBet();

    if (this.isAllInRunout()) {
      this.dealRemainingBoard();
      this.finishShowdown();
      return;
    }

    this.advanceStreet();
  }

  private advanceStreet(): void {
    const hand = this.requireHand();

    if (hand.phase === 'preflop') {
      hand.deck.pop();
      hand.board.push(hand.deck.pop()!, hand.deck.pop()!, hand.deck.pop()!);
      hand.phase = 'flop';
    } else if (hand.phase === 'flop') {
      hand.deck.pop();
      hand.board.push(hand.deck.pop()!);
      hand.phase = 'turn';
    } else if (hand.phase === 'turn') {
      hand.deck.pop();
      hand.board.push(hand.deck.pop()!);
      hand.phase = 'river';
    } else if (hand.phase === 'river') {
      this.finishShowdown();
      return;
    }

    for (const userId of Object.keys(hand.streetContributions)) {
      hand.streetContributions[userId] = 0;
    }
    hand.currentBet = 0;
    hand.minimumRaiseIncrement = this.state.settings.bigBlind;

    const firstToAct = nextOccupiedSeat(this.state.seats, hand.dealerSeat);
    hand.actorUserId = null;
    hand.actionDeadlineTs = null;
    this.resetPendingToAct(firstToAct, null);
    this.advanceActor();
  }

  private finishShowdown(): void {
    const hand = this.requireHand();
    hand.phase = 'showdown';

    const contenders = this.contenders();
    const { pots } = buildSidePots({
      contributions: hand.totalContributions,
      contenders,
    });

    const handByPlayer: Record<string, ReturnType<typeof evaluateBestHand>> = {};
    for (const userId of contenders) {
      const player = this.requirePlayer(userId);
      handByPlayer[userId] = evaluateBestHand([...player.holeCards, ...hand.board]);
    }

    const seatOrder = [...this.state.players.values()]
      .filter((player) => player.seatIndex !== null)
      .sort((a, b) => (a.seatIndex ?? 0) - (b.seatIndex ?? 0))
      .map((player) => player.userId);

    const dealerSeatIdxInOrder = seatOrder.findIndex((userId) => this.requirePlayer(userId).seatIndex === hand.dealerSeat);

    const { winnings } = settlePots({
      pots,
      handByPlayer,
      seatOrder,
      dealerButtonIndex: dealerSeatIdxInOrder < 0 ? 0 : dealerSeatIdxInOrder,
    });

    hand.sidePots = pots;
    hand.winners = Object.entries(winnings).map(([userId, amount]) => ({ userId, amount }));
    for (const [userId, amount] of Object.entries(winnings)) {
      this.requirePlayer(userId).stack += amount;
    }

    hand.phase = 'hand_complete';
    hand.actorUserId = null;
    hand.actionDeadlineTs = null;
    this.state.status = 'lobby';
  }

  private dealRemainingBoard(): void {
    const hand = this.requireHand();
    while (hand.board.length < 5) {
      hand.deck.pop();
      hand.board.push(hand.deck.pop()!);
    }
  }

  private isAllInRunout(): boolean {
    const contenders = this.contenders();
    const hand = this.requireHand();
    const canAct = contenders.filter((userId) => !hand.allIn.has(userId));
    return canAct.length <= 1;
  }

  private refundUncalledBet(): void {
    const hand = this.requireHand();
    const activeContributions = this.contenders().map((userId) => hand.streetContributions[userId] ?? 0);
    if (activeContributions.length < 2) {
      return;
    }

    const max = Math.max(...activeContributions);
    const highestPlayers = this.contenders().filter((userId) => (hand.streetContributions[userId] ?? 0) === max);
    if (highestPlayers.length !== 1) {
      return;
    }

    const second = [...activeContributions].sort((a, b) => b - a)[1] ?? 0;
    const refund = max - second;
    if (refund <= 0) {
      return;
    }

    const playerId = highestPlayers[0];
    if (!playerId) {
      return;
    }
    hand.streetContributions[playerId] = (hand.streetContributions[playerId] ?? 0) - refund;
    hand.totalContributions[playerId] = (hand.totalContributions[playerId] ?? 0) - refund;
    this.requirePlayer(playerId).stack += refund;
    hand.currentBet = second;
  }

  private contenders(): string[] {
    const hand = this.requireHand();
    return Object.keys(hand.totalContributions).filter((userId) => !hand.folded.has(userId));
  }

  private resetPendingToAct(firstSeat: number, excludeUserId: string | null): void {
    const hand = this.requireHand();
    hand.pendingToAct.clear();

    const order = occupiedSeatsInOrder(this.state.seats, firstSeat - 1);
    for (const userId of order) {
      const player = this.requirePlayer(userId);
      if (
        hand.totalContributions[userId] === undefined ||
        player.stack <= 0 ||
        hand.folded.has(userId) ||
        hand.allIn.has(userId)
      ) {
        continue;
      }
      if (excludeUserId && userId === excludeUserId) {
        continue;
      }
      hand.pendingToAct.add(userId);
    }
  }

  private resetPendingToActByUser(raiserUserId: string): void {
    const raiserSeat = this.requirePlayer(raiserUserId).seatIndex;
    if (raiserSeat === null) {
      return;
    }
    this.resetPendingToAct(raiserSeat, raiserUserId);
  }

  private advanceActor(): void {
    const hand = this.requireHand();
    if (hand.actorUserId === null) {
      const firstPending = hand.pendingToAct.values().next().value as string | undefined;
      hand.actorUserId = firstPending ?? null;
      hand.actionDeadlineTs = firstPending
        ? Date.now() + this.state.settings.actionTimeoutSec * 1000
        : null;
      return;
    }

    const currentSeat =
      hand.actorUserId !== null ? (this.requirePlayer(hand.actorUserId).seatIndex ?? hand.dealerSeat) : hand.dealerSeat;
    const order = occupiedSeatsInOrder(this.state.seats, currentSeat);

    for (const userId of order) {
      if (hand.pendingToAct.has(userId)) {
        hand.actorUserId = userId;
        hand.actionDeadlineTs = Date.now() + this.state.settings.actionTimeoutSec * 1000;
        return;
      }
    }

    hand.actorUserId = null;
    hand.actionDeadlineTs = null;
  }

  private postBlind(userId: string, amount: number): void {
    this.commitChips(userId, amount);
  }

  private commitChips(userId: string, amount: number): void {
    if (amount <= 0) {
      return;
    }
    const hand = this.requireHand();
    const player = this.requirePlayer(userId);
    const commit = Math.min(player.stack, amount);
    player.stack -= commit;
    hand.totalContributions[userId] = (hand.totalContributions[userId] ?? 0) + commit;
    hand.streetContributions[userId] = (hand.streetContributions[userId] ?? 0) + commit;
    hand.pot += commit;
    if (player.stack === 0) {
      hand.allIn.add(userId);
    }
  }

  private requirePlayer(userId: string): EnginePlayer {
    const player = this.state.players.get(userId);
    if (!player) {
      throw new Error('Player not found');
    }
    return player;
  }

  private requireHand(): HandState {
    if (!this.state.hand) {
      throw new Error('No active hand');
    }
    return this.state.hand;
  }

  private maybeIncreaseBlinds(): void {
    const schedule = this.state.settings.blindIncreaseSchedule;
    if (!schedule) {
      return;
    }
    if (this.state.handCounter <= 1) {
      return;
    }
    if ((this.state.handCounter - 1) % schedule.everyHands !== 0) {
      return;
    }

    const multiplier = (100 + schedule.increasePercent) / 100;
    this.state.settings.smallBlind = Math.max(
      1,
      Math.ceil(this.state.settings.smallBlind * multiplier),
    );
    this.state.settings.bigBlind = Math.max(
      this.state.settings.smallBlind,
      Math.ceil(this.state.settings.bigBlind * multiplier),
    );
  }
}

export function compareWinnerHands(a: Card[], b: Card[]): number {
  return compareHands(evaluateBestHand(a), evaluateBestHand(b));
}
