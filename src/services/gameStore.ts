import {
  DEFAULT_BOT_CONFIGS,
  DEFAULT_CATEGORIES,
  SEED_USERS,
} from '../constants/gameData';
import { applyMove, checkGameWinner, createInitialBoard } from '../engine/checkers';
import {
  BoardStyle,
  BotDifficulty,
  BotDifficultyConfig,
  GameCategory,
  Move,
  OnlineRoom,
  PlayerColor,
  ThemeMode,
  UserProfile,
} from '../types/game';

const KEYS = {
  USERS: 'shashka_arena_users_v1',
  CURRENT_USER_ID: 'shashka_arena_current_user_v1',
  CATEGORIES: 'shashka_arena_categories_v1',
  BOT_CONFIGS: 'shashka_arena_bot_configs_v1',
  ROOMS: 'shashka_arena_rooms_v1',
  MATCHES_TODAY: 'shashka_arena_matches_today_v1',
  THEME: 'shashka_arena_theme_v1',
  BOARD_STYLE: 'shashka_arena_board_style_v1',
  SOUND: 'shashka_arena_sound_v1',
};

const SYNC_CHANNEL = 'shashka_arena_realtime_channel';

type SyncListener = () => void;

class GameStore {
  private channel: BroadcastChannel | null = null;
  private listeners = new Set<SyncListener>();

  constructor() {
    this.ensureSeeded();
    if (typeof window !== 'undefined') {
      if ('BroadcastChannel' in window) {
        this.channel = new BroadcastChannel(SYNC_CHANNEL);
        this.channel.onmessage = () => {
          this.notify();
        };
      }
      window.addEventListener('storage', () => {
        this.notify();
      });
    }
  }

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  private broadcast() {
    this.notify();
    if (this.channel) {
      this.channel.postMessage({ updatedAt: Date.now() });
    }
  }

  private readJSON<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  private writeJSON<T>(key: string, value: T) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore quota errors
    }
  }

  private ensureSeeded() {
    if (typeof window === 'undefined') return;
    if (!localStorage.getItem(KEYS.USERS)) {
      this.writeJSON(KEYS.USERS, SEED_USERS);
    }
    if (!localStorage.getItem(KEYS.CATEGORIES)) {
      this.writeJSON(KEYS.CATEGORIES, DEFAULT_CATEGORIES);
    }
    if (!localStorage.getItem(KEYS.BOT_CONFIGS)) {
      this.writeJSON(KEYS.BOT_CONFIGS, DEFAULT_BOT_CONFIGS);
    }
    if (!localStorage.getItem(KEYS.ROOMS)) {
      // Seed 1 welcoming open room from a sparring player
      const demoRoom: OnlineRoom = {
        id: 'room_demo_tashkent',
        code: 'UZ-2026',
        categoryId: 'classic',
        categoryNameUz: 'Klassik',
        timeLimitSeconds: 300,
        status: 'waiting',
        hostId: 'seed_sardor',
        hostName: 'Sardor_UZ',
        hostCountry: 'UZ',
        hostElo: 1485,
        guestId: null,
        guestName: null,
        guestCountry: null,
        guestElo: null,
        board: createInitialBoard(),
        turn: 'white',
        whiteTimeLeft: 300,
        blackTimeLeft: 300,
        lastMove: null,
        moveHistory: [],
        winner: null,
        winReasonUz: null,
        chat: [
          {
            id: 'msg_welcome',
            senderId: 'seed_sardor',
            senderName: 'Sardor_UZ',
            text: "👋 Salom! Kim shashka o'ynaydi?",
            timestamp: Date.now() - 120000,
          },
        ],
        updatedAt: Date.now(),
        createdAt: Date.now() - 120000,
      };
      this.writeJSON(KEYS.ROOMS, [demoRoom]);
    }
  }

  // Preferences
  public getTheme(): ThemeMode {
    const val = localStorage.getItem(KEYS.THEME);
    return val === 'dark' ? 'dark' : 'light';
  }

  public setTheme(theme: ThemeMode) {
    localStorage.setItem(KEYS.THEME, theme);
  }

  public getBoardStyle(): BoardStyle {
    const val = localStorage.getItem(KEYS.BOARD_STYLE);
    return val === 'glass' ? 'glass' : 'wood';
  }

  public setBoardStyle(style: BoardStyle) {
    localStorage.setItem(KEYS.BOARD_STYLE, style);
  }

  public getSoundEnabled(): boolean {
    const val = localStorage.getItem(KEYS.SOUND);
    return val !== 'false';
  }

  public setSoundEnabled(enabled: boolean) {
    localStorage.setItem(KEYS.SOUND, String(enabled));
  }

  // Users & Auth
  public getUsers(): UserProfile[] {
    return this.readJSON<UserProfile[]>(KEYS.USERS, SEED_USERS);
  }

  private saveUsers(users: UserProfile[]) {
    this.writeJSON(KEYS.USERS, users);
    this.broadcast();
  }

  public getCurrentUser(): UserProfile | null {
    const id = localStorage.getItem(KEYS.CURRENT_USER_ID);
    if (!id) return null;
    const user = this.getUsers().find((u) => u.id === id) || null;
    return user;
  }

  public logout() {
    localStorage.removeItem(KEYS.CURRENT_USER_ID);
    this.broadcast();
  }

  public ensureQuickProfile(
    nickname: string,
    countryCode: string
  ): { ok: boolean; user?: UserProfile; errorUz?: string } {
    const cleanName = nickname.trim();
    if (cleanName.length < 2 || cleanName.length > 20) {
      return { ok: false, errorUz: "Ism kamida 2 ta belgidan iborat bo'lsin." };
    }

    const current = this.getCurrentUser();
    const users = this.getUsers();
    if (current) {
      const updated: UserProfile = {
        ...current,
        nickname: cleanName,
        countryCode: countryCode || current.countryCode,
        lastActiveAt: Date.now(),
      };
      this.saveUsers(users.map((u) => (u.id === current.id ? updated : u)));
      return { ok: true, user: updated };
    }

    // Reuse existing quick guest profile if matching nickname without password, or create new
    const existingQuick = users.find(
      (u) => !u.passwordHash && u.nickname.toLowerCase() === cleanName.toLowerCase()
    );
    if (existingQuick) {
      const updated = {
        ...existingQuick,
        countryCode: countryCode || existingQuick.countryCode,
        lastActiveAt: Date.now(),
      };
      this.saveUsers(users.map((u) => (u.id === existingQuick.id ? updated : u)));
      localStorage.setItem(KEYS.CURRENT_USER_ID, updated.id);
      this.broadcast();
      return { ok: true, user: updated };
    }

    const newUser: UserProfile = {
      id: `player_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      nickname: cleanName,
      authProvider: 'local',
      countryCode: countryCode || 'UZ',
      role: 'player',
      banned: false,
      elo: 1200,
      totalGames: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      winStreak: 0,
      bestStreak: 0,
      onlineGames: 0,
      hardBotWins: 0,
      kingPromotions: 0,
      unlockedAchievements: [],
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
    };

    this.saveUsers([...users, newUser]);
    localStorage.setItem(KEYS.CURRENT_USER_ID, newUser.id);
    this.broadcast();
    return { ok: true, user: newUser };
  }

  private hashPassword(pw: string): string {
    return btoa(unescape(encodeURIComponent(`shashka_${pw}`)));
  }

  public registerUser(
    nickname: string,
    password: string,
    countryCode: string
  ): { ok: boolean; user?: UserProfile; errorUz?: string } {
    const cleanName = nickname.trim();
    if (cleanName.length < 3 || cleanName.length > 20) {
      return { ok: false, errorUz: "Nikneym 3 dan 20 belgigacha bo'lishi kerak." };
    }
    if (password.length < 4) {
      return { ok: false, errorUz: "Parol kamida 4 ta belgidan iborat bo'lsin." };
    }
    const users = this.getUsers();
    if (users.some((u) => u.nickname.toLowerCase() === cleanName.toLowerCase())) {
      return { ok: false, errorUz: "Bu nikneym allaqachon ro'yxatdan o'tgan." };
    }

    const newUser: UserProfile = {
      id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      nickname: cleanName,
      passwordHash: this.hashPassword(password),
      authProvider: 'local',
      countryCode: countryCode || 'UZ',
      role: 'player',
      banned: false,
      elo: 1200,
      totalGames: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      winStreak: 0,
      bestStreak: 0,
      onlineGames: 0,
      hardBotWins: 0,
      kingPromotions: 0,
      unlockedAchievements: [],
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
    };

    this.saveUsers([...users, newUser]);
    localStorage.setItem(KEYS.CURRENT_USER_ID, newUser.id);
    this.broadcast();
    return { ok: true, user: newUser };
  }

  public loginUser(
    nickname: string,
    password: string
  ): { ok: boolean; user?: UserProfile; errorUz?: string } {
    const cleanName = nickname.trim().toLowerCase();
    const users = this.getUsers();
    const user = users.find((u) => u.nickname.toLowerCase() === cleanName);

    if (!user) {
      return { ok: false, errorUz: "Foydalanuvchi topilmadi. Avval ro'yxatdan o'ting." };
    }
    if (user.banned) {
      return { ok: false, errorUz: "Ushbu hisob administrator tomonidan bloklangan." };
    }
    if (user.passwordHash && user.passwordHash !== this.hashPassword(password)) {
      return { ok: false, errorUz: "Parol noto'g'ri kiritildi." };
    }

    user.lastActiveAt = Date.now();
    this.saveUsers(users);
    localStorage.setItem(KEYS.CURRENT_USER_ID, user.id);
    this.broadcast();
    return { ok: true, user };
  }

  public loginWithGoogleProfile(
    nickname: string,
    email: string,
    countryCode: string
  ): { ok: boolean; user?: UserProfile; errorUz?: string } {
    const cleanName = nickname.trim() || email.split('@')[0];
    const users = this.getUsers();
    let existing = users.find(
      (u) =>
        (u.email && u.email.toLowerCase() === email.toLowerCase()) ||
        u.nickname.toLowerCase() === cleanName.toLowerCase()
    );

    if (existing) {
      if (existing.banned) {
        return { ok: false, errorUz: "Ushbu hisob bloklangan." };
      }
      existing.countryCode = countryCode || existing.countryCode;
      existing.lastActiveAt = Date.now();
      this.saveUsers(users);
      localStorage.setItem(KEYS.CURRENT_USER_ID, existing.id);
      this.broadcast();
      return { ok: true, user: existing };
    }

    const newUser: UserProfile = {
      id: `google_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nickname: cleanName.slice(0, 20),
      email,
      authProvider: 'google',
      countryCode: countryCode || 'UZ',
      role: 'player',
      banned: false,
      elo: 1200,
      totalGames: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      winStreak: 0,
      bestStreak: 0,
      onlineGames: 0,
      hardBotWins: 0,
      kingPromotions: 0,
      unlockedAchievements: [],
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
    };

    this.saveUsers([...users, newUser]);
    localStorage.setItem(KEYS.CURRENT_USER_ID, newUser.id);
    this.broadcast();
    return { ok: true, user: newUser };
  }

  public updateCountry(userId: string, countryCode: string) {
    const users = this.getUsers();
    const updated = users.map((u) =>
      u.id === userId ? { ...u, countryCode, lastActiveAt: Date.now() } : u
    );
    this.saveUsers(updated);
  }

  private evaluateAchievements(user: UserProfile): string[] {
    const unlocked = new Set(user.unlockedAchievements);
    if (user.wins >= 1) unlocked.add('first_win');
    if (user.bestStreak >= 3) unlocked.add('streak_3');
    if (user.bestStreak >= 5) unlocked.add('streak_5');
    if (user.kingPromotions >= 5) unlocked.add('king_master');
    if (user.hardBotWins >= 1) unlocked.add('hard_bot_slayer');
    if (user.onlineGames >= 5) unlocked.add('online_warrior');
    if (user.elo >= 1300) unlocked.add('elo_1300');
    if (user.totalGames >= 10) unlocked.add('veteran_10');
    return Array.from(unlocked);
  }

  public incrementMatchCounterToday() {
    const todayKey = new Date().toISOString().slice(0, 10);
    const data = this.readJSON<{ date: string; count: number }>(KEYS.MATCHES_TODAY, {
      date: todayKey,
      count: 14,
    });
    if (data.date !== todayKey) {
      this.writeJSON(KEYS.MATCHES_TODAY, { date: todayKey, count: 1 });
    } else {
      this.writeJSON(KEYS.MATCHES_TODAY, { date: todayKey, count: data.count + 1 });
    }
  }

  public getMatchesToday(): number {
    const todayKey = new Date().toISOString().slice(0, 10);
    const data = this.readJSON<{ date: string; count: number }>(KEYS.MATCHES_TODAY, {
      date: todayKey,
      count: 14,
    });
    return data.date === todayKey ? data.count : 0;
  }

  public recordMatchResult(params: {
    userId: string;
    outcome: 'win' | 'loss' | 'draw';
    opponentElo: number;
    isOnline: boolean;
    botDifficulty?: BotDifficulty;
    promotionsCount: number;
    eloMultiplier?: number;
  }): { newElo: number; eloDelta: number; newlyUnlocked: string[] } | null {
    const users = this.getUsers();
    const idx = users.findIndex((u) => u.id === params.userId);
    if (idx === -1) return null;

    const user = { ...users[idx] };
    const prevUnlocked = new Set(user.unlockedAchievements);

    const kFactor = 32 * (params.eloMultiplier ?? 1);
    const expected = 1 / (1 + Math.pow(10, (params.opponentElo - user.elo) / 400));
    const actual = params.outcome === 'win' ? 1 : params.outcome === 'draw' ? 0.5 : 0;
    const eloDelta = Math.round(kFactor * (actual - expected));

    user.elo = Math.max(800, user.elo + eloDelta);
    user.totalGames += 1;
    if (params.isOnline) user.onlineGames += 1;
    user.kingPromotions += params.promotionsCount;

    if (params.outcome === 'win') {
      user.wins += 1;
      user.winStreak += 1;
      user.bestStreak = Math.max(user.bestStreak, user.winStreak);
      if (params.botDifficulty === 'hard') {
        user.hardBotWins += 1;
      }
    } else if (params.outcome === 'loss') {
      user.losses += 1;
      user.winStreak = 0;
    } else {
      user.draws += 1;
    }

    user.lastActiveAt = Date.now();
    user.unlockedAchievements = this.evaluateAchievements(user);

    const newlyUnlocked = user.unlockedAchievements.filter((id) => !prevUnlocked.has(id));
    users[idx] = user;
    this.saveUsers(users);
    this.incrementMatchCounterToday();

    return { newElo: user.elo, eloDelta, newlyUnlocked };
  }

  // Categories & Bot Params
  public getCategories(): GameCategory[] {
    return this.readJSON<GameCategory[]>(KEYS.CATEGORIES, DEFAULT_CATEGORIES);
  }

  public saveCategories(categories: GameCategory[]) {
    this.writeJSON(KEYS.CATEGORIES, categories);
    this.broadcast();
  }

  public getBotConfigs(): Record<BotDifficulty, BotDifficultyConfig> {
    return this.readJSON<Record<BotDifficulty, BotDifficultyConfig>>(
      KEYS.BOT_CONFIGS,
      DEFAULT_BOT_CONFIGS
    );
  }

  public saveBotConfigs(configs: Record<BotDifficulty, BotDifficultyConfig>) {
    this.writeJSON(KEYS.BOT_CONFIGS, configs);
    this.broadcast();
  }

  // Online Multiplayer Rooms
  public getRooms(): OnlineRoom[] {
    return this.readJSON<OnlineRoom[]>(KEYS.ROOMS, []);
  }

  private saveRooms(rooms: OnlineRoom[]) {
    this.writeJSON(KEYS.ROOMS, rooms);
    this.broadcast();
  }

  public createRoom(host: UserProfile, category: GameCategory): OnlineRoom {
    const rooms = this.getRooms();
    const code = `SH-${Math.floor(1000 + Math.random() * 9000)}`;
    const room: OnlineRoom = {
      id: `room_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code,
      categoryId: category.id,
      categoryNameUz: category.nameUz,
      timeLimitSeconds: category.timeLimitSeconds,
      status: 'waiting',
      hostId: host.id,
      hostName: host.nickname,
      hostCountry: host.countryCode,
      hostElo: host.elo,
      guestId: null,
      guestName: null,
      guestCountry: null,
      guestElo: null,
      board: createInitialBoard(),
      turn: 'white',
      whiteTimeLeft: category.timeLimitSeconds,
      blackTimeLeft: category.timeLimitSeconds,
      lastMove: null,
      moveHistory: [],
      winner: null,
      winReasonUz: null,
      chat: [],
      updatedAt: Date.now(),
      createdAt: Date.now(),
    };
    this.saveRooms([room, ...rooms]);
    return room;
  }

  public joinRoom(roomId: string, guest: UserProfile): OnlineRoom | null {
    const rooms = this.getRooms();
    const idx = rooms.findIndex((r) => r.id === roomId);
    if (idx === -1) return null;
    const room = { ...rooms[idx] };
    if (room.hostId === guest.id) return room;
    if (room.status !== 'waiting' && room.guestId !== guest.id) return null;

    room.guestId = guest.id;
    room.guestName = guest.nickname;
    room.guestCountry = guest.countryCode;
    room.guestElo = guest.elo;
    room.status = 'playing';
    room.updatedAt = Date.now();
    rooms[idx] = room;
    this.saveRooms(rooms);
    return room;
  }

  public makeOnlineMove(roomId: string, move: Move, elapsedSeconds: number): OnlineRoom | null {
    const rooms = this.getRooms();
    const idx = rooms.findIndex((r) => r.id === roomId);
    if (idx === -1) return null;

    const room = { ...rooms[idx] };
    if (room.status !== 'playing') return room;

    const nextBoard = applyMove(room.board, move);
    const nextTurn: PlayerColor = room.turn === 'white' ? 'black' : 'white';
    const outcome = checkGameWinner(nextBoard, nextTurn);

    if (room.turn === 'white') {
      room.whiteTimeLeft = Math.max(0, room.whiteTimeLeft - elapsedSeconds);
    } else {
      room.blackTimeLeft = Math.max(0, room.blackTimeLeft - elapsedSeconds);
    }

    room.board = nextBoard;
    room.turn = nextTurn;
    room.lastMove = move;
    room.moveHistory = [...room.moveHistory, move.notation];
    room.updatedAt = Date.now();

    if (outcome.finished) {
      room.status = 'finished';
      room.winner = outcome.winner;
      room.winReasonUz = outcome.reasonUz;
    }

    rooms[idx] = room;
    this.saveRooms(rooms);
    return room;
  }

  public finishRoom(
    roomId: string,
    winner: PlayerColor | 'draw',
    reasonUz: string
  ): OnlineRoom | null {
    const rooms = this.getRooms();
    const idx = rooms.findIndex((r) => r.id === roomId);
    if (idx === -1) return null;
    const room = {
      ...rooms[idx],
      status: 'finished' as const,
      winner,
      winReasonUz: reasonUz,
      updatedAt: Date.now(),
    };
    rooms[idx] = room;
    this.saveRooms(rooms);
    return room;
  }

  public sendRoomChat(roomId: string, sender: UserProfile, text: string) {
    const rooms = this.getRooms();
    const idx = rooms.findIndex((r) => r.id === roomId);
    if (idx === -1) return;
    const room = { ...rooms[idx] };
    room.chat = [
      ...room.chat.slice(-29),
      {
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        senderId: sender.id,
        senderName: sender.nickname,
        text: text.slice(0, 120),
        timestamp: Date.now(),
      },
    ];
    room.updatedAt = Date.now();
    rooms[idx] = room;
    this.saveRooms(rooms);
  }

  public removeRoom(roomId: string) {
    const rooms = this.getRooms().filter((r) => r.id !== roomId);
    this.saveRooms(rooms);
  }
}

export const gameStore = new GameStore();
