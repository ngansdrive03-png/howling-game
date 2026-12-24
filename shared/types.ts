export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 15;
export const CENTRE_CARD_COUNT = 3;

export type RoleId =
  | 'werewolf'
  | 'minion'
  | 'mason'
  | 'seer'
  | 'robber'
  | 'troublemaker'
  | 'drunk'
  | 'insomniac'
  | 'villager'
  | 'hunter'
  | 'tanner'
  | 'doppelganger';

export type TeamId = 'village' | 'werewolf' | 'tanner';

export type RoleTeamBadge = 'village' | 'werewolf' | 'solo' | 'copy';

export type AvatarId = 'wolf' | 'moon' | 'star' | 'sun' | 'leaf' | 'flame';

export type GamePhase =
  | 'LOBBY'
  | 'REVEAL'
  | 'NIGHT'
  | 'DISCUSS'
  | 'VOTE'
  | 'RESULTS'
  | 'CLOSED';

export type Locale = 'en' | 'vi';

/** `blind`: votes stay hidden until Results. `open`: everyone sees who voted for whom live. */
export type VoteMode = 'blind' | 'open';

export type CentreIndex = 0 | 1 | 2;

export interface RoleMeta {
  id: RoleId;
  team: TeamId | 'copy';
  teamBadge: RoleTeamBadge;
  nightOrder: number | null;
  maxCount: number;
  hasNightAction: boolean;
}

export interface PlayerInfo {
  id: string;
  nickname: string;
  avatar: AvatarId;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  seatIndex: number;
}

export interface RoomPlayer extends PlayerInfo {
  sessionToken: string;
  socketId: string | null;
  /** When the player's connection dropped; null/undefined while connected. */
  disconnectedAt?: number | null;
}

export type PublicPlayerView = PlayerInfo;

export interface NightStep {
  role: RoleId;
  order: number;
}

export type NightActionInput =
  | { type: 'werewolf_peek'; centreIndex: CentreIndex }
  | { type: 'seer_player'; targetPlayerId: string }
  | { type: 'seer_centre'; centreIndices: [CentreIndex, CentreIndex] }
  | { type: 'robber_swap'; targetPlayerId: string }
  | { type: 'troublemaker_swap'; targetPlayerIds: [string, string] }
  | { type: 'drunk_swap'; centreIndex: CentreIndex }
  | { type: 'doppelganger_copy'; targetPlayerId: string }
  | { type: 'skip' };

export interface PrivateNightKnowledge {
  fellowWerewolves?: string[];
  seenWerewolves?: string[];
  fellowMasons?: string[];
  peekedPlayer?: { playerId: string; role: RoleId };
  peekedCentre?: Array<{ centreIndex: CentreIndex; role: RoleId }>;
  robberResult?: { targetId: string; newRole: RoleId };
  troublemakerResult?: { targetAId: string; targetBId: string };
  drunkResult?: { centreIndex: CentreIndex };
  insomniacRole?: RoleId;
  doppelgangerCopied?: {
    targetId: string;
    copiedRole: RoleId;
    actionRequired: boolean;
    subActionDone?: boolean;
  };
}

export type OvernightEvent =
  | {
      kind: 'doppelganger_copy';
      actorId: string;
      targetId: string;
      copiedRole: RoleId;
    }
  | {
      kind: 'werewolf_peek';
      actorId: string;
      centreIndex: CentreIndex;
      seenRole: RoleId;
    }
  | {
      kind: 'seer_player';
      actorId: string;
      targetId: string;
      seenRole: RoleId;
      viaDoppelganger?: boolean;
    }
  | {
      kind: 'seer_centre';
      actorId: string;
      centreIndices: [CentreIndex, CentreIndex];
      seenRoles: [RoleId, RoleId];
      viaDoppelganger?: boolean;
    }
  | {
      kind: 'robber_swap';
      actorId: string;
      targetId: string;
      actorFromRole: RoleId;
      actorToRole: RoleId;
      targetFromRole: RoleId;
      targetToRole: RoleId;
      viaDoppelganger?: boolean;
    }
  | {
      kind: 'troublemaker_swap';
      actorId: string;
      targetAId: string;
      targetBId: string;
      targetAFromRole: RoleId;
      targetAToRole: RoleId;
      targetBFromRole: RoleId;
      targetBToRole: RoleId;
      viaDoppelganger?: boolean;
    }
  | {
      kind: 'drunk_swap';
      actorId: string;
      centreIndex: CentreIndex;
      actorFromRole: RoleId;
      actorToRole: RoleId;
      viaDoppelganger?: boolean;
    };

export type ResultReason =
  | 'werewolf_eliminated'
  | 'villager_eliminated'
  | 'tanner_eliminated'
  | 'no_elimination_werewolf_win'
  | 'no_elimination_village_win'
  | 'minion_no_werewolf_win'
  | 'hunter_chain'
  | 'tied_elimination';

export interface RoundResults {
  winningTeam: TeamId;
  eliminatedIds: string[];
  hunterKill?: {
    hunterId: string;
    targetId: string;
    targetRole: RoleId;
  };
  voteCounts: Record<string, number>;
  votes: Record<string, string>;
  initialRoles: Record<string, RoleId>;
  finalRoles: Record<string, RoleId>;
  doppelgangerCopiedRoles: Record<string, RoleId>;
  playerOutcomes: Record<string, boolean>;
  reason: ResultReason;
  overnightLog: OvernightEvent[];
  centreCards: [RoleId, RoleId, RoleId];
}

export interface RoundState {
  roundNumber: number;
  deck: RoleId[];
  initialRoles: Record<string, RoleId>;
  currentRoles: Record<string, RoleId>;
  centreCards: [RoleId, RoleId, RoleId];
  nightSchedule: NightStep[];
  nightStepIndex: number;
  stepEndsAt: number | null;
  nightActionsDone: Record<string, boolean>;
  nightHidden: Record<string, boolean>;
  nightKnowledge: Record<string, PrivateNightKnowledge>;
  doppelgangerCopied: Record<string, RoleId>;
  doppelgangerSubActionPending: Record<string, boolean>;
  overnightLog: OvernightEvent[];
  revealReady: Record<string, boolean>;
  discussionEndsAt: number | null;
  votes: Record<string, string>;
  eliminatedIds: string[];
  results: RoundResults | null;
}

export interface RoomState {
  code: string;
  phase: GamePhase;
  hostId: string;
  players: RoomPlayer[];
  selectedDeck: RoleId[];
  voteMode: VoteMode;
  round: RoundState | null;
  roundNumber: number;
  createdAt: number;
  lastActivityAt: number;
  closedReason?: 'host_left' | 'idle_timeout';
}

export interface RevealPlayerView {
  myRole: RoleId;
  readyCount: number;
  totalPlayers: number;
  isReady: boolean;
}

export interface NightPlayerView {
  stepIndex: number;
  totalSteps: number;
  activeRole: RoleId | null;
  stepEndsAt: number | null;
  isMyTurn: boolean;
  actionDone: boolean;
  screenHidden: boolean;
  doppelgangerActionRequired: boolean;
  copiedRole: RoleId | null;
  knowledge: PrivateNightKnowledge | null;
}

export interface VotePlayerView {
  submittedCount: number;
  totalPlayers: number;
  myTargetId: string | null;
  /** voterId -> targetId for submitted votes; null in `blind` mode. */
  openVotes: Record<string, string> | null;
}

export interface PlayerView {
  code: string;
  phase: GamePhase;
  roundNumber: number;
  myPlayerId: string;
  isHost: boolean;
  players: PublicPlayerView[];
  selectedDeck: RoleId[];
  voteMode: VoteMode;
  reveal: RevealPlayerView | null;
  night: NightPlayerView | null;
  discussionEndsAt: number | null;
  vote: VotePlayerView | null;
  results: RoundResults | null;
  closedReason?: 'host_left' | 'idle_timeout';
}

export type RoomErrorCode =
  | 'empty_nickname'
  | 'dup_nickname'
  | 'wrong_code'
  | 'room_full'
  | 'game_started'
  | 'host_left'
  | 'invalid_deck'
  | 'not_ready'
  | 'min_players'
  | 'seat_active'
  | 'unauthorized';

export type RoomAck =
  | { ok: true; code: string; playerId: string; sessionToken: string }
  | { ok: false; error: RoomErrorCode };

export type ActionAck =
  | { ok: true }
  | { ok: false; error: RoomErrorCode | string };

export interface ClientToServerEvents {
  'room:create': (
    payload: { nickname: string; avatar: AvatarId },
    ack?: (res: RoomAck) => void,
  ) => void;
  'room:join': (
    payload: { code: string; nickname: string; avatar: AvatarId },
    ack?: (res: RoomAck) => void,
  ) => void;
  'room:reconnect': (
    /** `onlyIfAway` refuses with `seat_active` rather than taking over a seat that is still online. */
    payload: { code: string; sessionToken: string; onlyIfAway?: boolean },
    ack?: (res: RoomAck) => void,
  ) => void;
  'room:leave': () => void;
  'lobby:toggleReady': () => void;
  'lobby:updateRoles': (
    payload: { deck: RoleId[] },
    ack?: (res: ActionAck) => void,
  ) => void;
  'lobby:updateVoteMode': (
    payload: { voteMode: VoteMode },
    ack?: (res: ActionAck) => void,
  ) => void;
  'lobby:startGame': (ack?: (res: ActionAck) => void) => void;
  'reveal:markReady': () => void;
  'night:submitAction': (
    payload: NightActionInput,
    ack?: (res: ActionAck) => void,
  ) => void;
  'night:hideScreen': () => void;
  'discuss:endEarly': () => void;
  'vote:submit': (
    payload: { targetPlayerId: string },
    ack?: (res: ActionAck) => void,
  ) => void;
  'results:playAgain': (ack?: (res: ActionAck) => void) => void;
}

export interface ServerToClientEvents {
  'state:update': (view: PlayerView) => void;
  'room:error': (error: { code: RoomErrorCode; message?: string }) => void;
  'room:closed': (payload: { reason: 'host_left' | 'idle_timeout' }) => void;
}
