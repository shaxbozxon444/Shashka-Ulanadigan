export type PlayerColor = 'white' | 'black';

export interface Piece {
  color: PlayerColor;
  isKing: boolean;
}

export type BoardState = (Piece | null)[][];

export interface SquareCoord {
  row: number;
  col: number;
}

export interface Move {
  from: SquareCoord;
  to: SquareCoord;
  path: SquareCoord[];
  captures: SquareCoord[];
  promoted: boolean;
  notation: string;
}

export type BotDifficulty = 'easy' | 'medium' | 'hard';

export interface BotDifficultyConfig {
  id: BotDifficulty;
  labelUz: string;
  descriptionUz: string;
  depth: number;
  randomness: number; // 0 = deterministic optimal, 0.25 = slight variety
  thinkDelayMs: number;
}

export interface Country {
  code: string;
  nameUz: string;
  flag: string;
}

export interface Achievement {
  id: string;
  titleUz: string;
  descriptionUz: string;
  icon: string;
}

export interface UserProfile {
  id: string;
  nickname: string;
  passwordHash?: string; // simple local demo hash when using local auth
  authProvider: 'local' | 'google';
  email?: string;
  countryCode: string;
  role: 'player' | 'admin';
  banned: boolean;
  elo: number;
  totalGames: number;
  wins: number;
  losses: number;
  draws: number;
  winStreak: number;
  bestStreak: number;
  onlineGames: number;
  hardBotWins: number;
  kingPromotions: number;
  unlockedAchievements: string[];
  createdAt: number;
  lastActiveAt: number;
}

export interface GameCategory {
  id: string;
  nameUz: string;
  descriptionUz: string;
  timeLimitSeconds: number;
  eloMultiplier: number;
  active: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface OnlineRoom {
  id: string;
  code: string;
  categoryId: string;
  categoryNameUz: string;
  timeLimitSeconds: number;
  status: 'waiting' | 'playing' | 'finished';
  hostId: string;
  hostName: string;
  hostCountry: string;
  hostElo: number;
  guestId: string | null;
  guestName: string | null;
  guestCountry: string | null;
  guestElo: number | null;
  board: BoardState;
  turn: PlayerColor;
  whiteTimeLeft: number;
  blackTimeLeft: number;
  lastMove: Move | null;
  moveHistory: string[];
  winner: PlayerColor | 'draw' | null;
  winReasonUz: string | null;
  chat: ChatMessage[];
  updatedAt: number;
  createdAt: number;
}

export type BoardStyle = 'wood' | 'glass';
export type ThemeMode = 'light' | 'dark';
export type AppSection = 'play' | 'bot' | 'online' | 'ratings' | 'admin';
