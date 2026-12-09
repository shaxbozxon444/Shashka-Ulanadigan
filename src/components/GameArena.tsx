import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Flag,
  Handshake,
  Link2,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { ACHIEVEMENTS, QUICK_CHAT_OPTIONS } from '../constants/gameData';
import { chooseBotMove } from '../engine/bot';
import {
  applyMove,
  checkGameWinner,
  countPieces,
  createInitialBoard,
} from '../engine/checkers';
import { gameStore } from '../services/gameStore';
import { onlineClient } from '../services/onlineClient';
import {
  BoardState,
  BoardStyle,
  BotDifficulty,
  BotDifficultyConfig,
  Move,
  OnlineRoom,
  PlayerColor,
  UserProfile,
} from '../types/game';
import { soundFX } from '../utils/sound';
import { CheckersBoard } from './CheckersBoard';

interface GameArenaProps {
  mode: 'bot' | 'online' | 'local';
  currentUser: UserProfile | null;
  boardStyle: BoardStyle;
  botConfigs: Record<BotDifficulty, BotDifficultyConfig>;
  activeRoom: OnlineRoom | null;
  onExitOnlineRoom: () => void;
  onOpenAuth: () => void;
  onModeChange: (mode: 'bot' | 'online' | 'local') => void;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const GameArena: React.FC<GameArenaProps> = ({
  mode,
  currentUser,
  boardStyle,
  botConfigs,
  activeRoom,
  onExitOnlineRoom,
  onOpenAuth,
  onModeChange,
}) => {
  // Bot / Local game state
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [humanColor, setHumanColor] = useState<PlayerColor>('white');
  const [board, setBoard] = useState<BoardState>(() => createInitialBoard());
  const [turn, setTurn] = useState<PlayerColor>('white');
  const [lastMove, setLastMove] = useState<Move | null>(null);
  const [moveHistory, setMoveHistory] = useState<string[]>([]);
  const [winner, setWinner] = useState<PlayerColor | 'draw' | null>(null);
  const [winReasonUz, setWinReasonUz] = useState<string | null>(null);
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [promotionsThisGame, setPromotionsThisGame] = useState(0);
  const [quietMovesCount, setQuietMovesCount] = useState(0);
  const [matchReward, setMatchReward] = useState<{
    eloDelta: number;
    newlyUnlocked: string[];
  } | null>(null);

  // Online chat & clock
  const [chatText, setChatText] = useState('');
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const lastMoveTimestampRef = useRef<number>(Date.now());
  const onlineRecordedRef = useRef<string | null>(null);

  // Determine effective state depending on mode
  const isOnline = mode === 'online' && activeRoom !== null;
  const effectiveBoard = isOnline ? activeRoom.board : board;
  const effectiveTurn = isOnline ? activeRoom.turn : turn;
  const effectiveLastMove = isOnline ? activeRoom.lastMove : lastMove;
  const effectiveHistory = isOnline ? activeRoom.moveHistory : moveHistory;
  const effectiveWinner = isOnline ? activeRoom.winner : winner;
  const effectiveWinReason = isOnline ? activeRoom.winReasonUz : winReasonUz;

  const myOnlineColor: PlayerColor | null = useMemo(() => {
    if (!isOnline || !currentUser || !activeRoom) return null;
    if (activeRoom.hostId === currentUser.id) return 'white';
    if (activeRoom.guestId === currentUser.id) return 'black';
    return null;
  }, [isOnline, currentUser, activeRoom]);

  const botColor: PlayerColor = humanColor === 'white' ? 'black' : 'white';

  const canInteract = useMemo(() => {
    if (effectiveWinner) return false;
    if (isOnline) {
      if (!activeRoom || activeRoom.status !== 'playing' || !myOnlineColor) return false;
      return activeRoom.turn === myOnlineColor;
    }
    if (mode === 'bot') {
      return !isBotThinking && turn === humanColor;
    }
    return true;
  }, [effectiveWinner, isOnline, activeRoom, myOnlineColor, mode, isBotThinking, turn, humanColor]);

  // Reset local/bot match
  const resetLocalGame = (newHumanColor: PlayerColor = humanColor) => {
    setBoard(createInitialBoard());
    setTurn('white');
    setLastMove(null);
    setMoveHistory([]);
    setWinner(null);
    setWinReasonUz(null);
    setIsBotThinking(false);
    setPromotionsThisGame(0);
    setQuietMovesCount(0);
    setMatchReward(null);
    setHumanColor(newHumanColor);
  };

  // Bot automatic turn
  useEffect(() => {
    if (mode !== 'bot' || winner || turn !== botColor) return;
    setIsBotThinking(true);
    const delay = botConfigs[difficulty]?.thinkDelayMs ?? 520;
    const timer = window.setTimeout(() => {
      const move = chooseBotMove(board, botColor, difficulty, botConfigs);
      if (!move) {
        const opponent = botColor === 'white' ? 'black' : 'white';
        finishLocalMatch(opponent, 'Bot uchun yurish qolmadi');
        setIsBotThinking(false);
        return;
      }
      executeLocalMove(move, botColor);
      setIsBotThinking(false);
    }, delay);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, turn, winner, botColor, board, difficulty]);

  // Online countdown timer ticker (visual + timeout check)
  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => {
    if (!isOnline || !activeRoom || activeRoom.status !== 'playing') return;
    const interval = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [isOnline, activeRoom]);

  useEffect(() => {
    if (isOnline && activeRoom) {
      lastMoveTimestampRef.current = activeRoom.updatedAt;
    }
  }, [isOnline, activeRoom?.updatedAt, activeRoom?.turn]);

  const liveClocks = useMemo(() => {
    if (!isOnline || !activeRoom) return { white: 0, black: 0 };
    if (activeRoom.status !== 'playing') {
      return { white: activeRoom.whiteTimeLeft, black: activeRoom.blackTimeLeft };
    }
    const elapsed = Math.max(0, Math.floor((nowTick - activeRoom.updatedAt) / 1000));
    return {
      white:
        activeRoom.turn === 'white'
          ? Math.max(0, activeRoom.whiteTimeLeft - elapsed)
          : activeRoom.whiteTimeLeft,
      black:
        activeRoom.turn === 'black'
          ? Math.max(0, activeRoom.blackTimeLeft - elapsed)
          : activeRoom.blackTimeLeft,
    };
  }, [isOnline, activeRoom, nowTick]);

  // Record online match result once finished
  useEffect(() => {
    if (!isOnline || !activeRoom || activeRoom.status !== 'finished' || !currentUser || !myOnlineColor) {
      return;
    }
    const finishKey = `${activeRoom.id}_${activeRoom.winner}`;
    if (onlineRecordedRef.current === finishKey) return;
    onlineRecordedRef.current = finishKey;

    const opponentElo =
      myOnlineColor === 'white' ? activeRoom.guestElo || 1200 : activeRoom.hostElo || 1200;
    const outcome =
      activeRoom.winner === 'draw'
        ? 'draw'
        : activeRoom.winner === myOnlineColor
        ? 'win'
        : 'loss';

    if (outcome === 'win') soundFX.playVictory();
    else if (outcome === 'loss') soundFX.playDefeat();

    const cats = gameStore.getCategories();
    const cat = cats.find((c) => c.id === activeRoom.categoryId);
    const res = gameStore.recordMatchResult({
      userId: currentUser.id,
      outcome,
      opponentElo,
      isOnline: true,
      promotionsCount: 0,
      eloMultiplier: cat?.eloMultiplier ?? 1.0,
    });
    if (res) {
      setMatchReward({ eloDelta: res.eloDelta, newlyUnlocked: res.newlyUnlocked });
    }
  }, [isOnline, activeRoom, currentUser, myOnlineColor]);

  const finishLocalMatch = (matchWinner: PlayerColor | 'draw', reasonUz: string) => {
    setWinner(matchWinner);
    setWinReasonUz(reasonUz);

    if (mode === 'bot') {
      const won = matchWinner === humanColor;
      const isDraw = matchWinner === 'draw';
      if (won) soundFX.playVictory();
      else if (!isDraw) soundFX.playDefeat();

      if (currentUser) {
        const botEloMap: Record<BotDifficulty, number> = {
          easy: 1050,
          medium: 1220,
          hard: 1420,
        };
        const res = gameStore.recordMatchResult({
          userId: currentUser.id,
          outcome: isDraw ? 'draw' : won ? 'win' : 'loss',
          opponentElo: botEloMap[difficulty],
          isOnline: false,
          botDifficulty: difficulty,
          promotionsCount: promotionsThisGame,
        });
        if (res) {
          setMatchReward({ eloDelta: res.eloDelta, newlyUnlocked: res.newlyUnlocked });
        }
      }
    }
  };

  const executeLocalMove = (move: Move, moverColor: PlayerColor) => {
    const nextBoard = applyMove(board, move);
    const nextTurn: PlayerColor = moverColor === 'white' ? 'black' : 'white';

    if (move.promoted && (mode === 'local' || moverColor === humanColor)) {
      setPromotionsThisGame((p) => p + 1);
    }

    if (move.promoted) soundFX.playPromote();
    else if (move.captures.length > 0) soundFX.playCapture();
    else soundFX.playMove();

    setBoard(nextBoard);
    setLastMove(move);
    setTurn(nextTurn);
    setMoveHistory((prev) => [...prev, move.notation]);

    const nextQuiet = move.captures.length === 0 ? quietMovesCount + 1 : 0;
    setQuietMovesCount(nextQuiet);

    const outcome = checkGameWinner(nextBoard, nextTurn);
    if (outcome.finished && outcome.winner && outcome.reasonUz) {
      finishLocalMatch(outcome.winner, outcome.reasonUz);
    } else if (nextQuiet >= 40) {
      finishLocalMatch('draw', "40 yurish davomida urish bo'lmadi — durang");
    }
  };

  const handlePlayerMove = (move: Move) => {
    if (isOnline && activeRoom && currentUser) {
      if (move.promoted) soundFX.playPromote();
      else if (move.captures.length > 0) soundFX.playCapture();
      else soundFX.playMove();

      onlineClient.sendMove(activeRoom.id, currentUser.id, move);
      return;
    }

    executeLocalMove(move, turn);
  };

  const handleResign = () => {
    if (effectiveWinner) return;
    if (isOnline && activeRoom && currentUser) {
      onlineClient.resign(activeRoom.id, currentUser.id);
      return;
    }
    if (mode === 'bot') {
      finishLocalMatch(botColor, "Siz taslim bo'ldingiz");
    } else {
      const opp: PlayerColor = turn === 'white' ? 'black' : 'white';
      finishLocalMatch(opp, `${turn === 'white' ? 'Oqlar' : 'Qoralar'} taslim bo'ldi`);
    }
  };

  const handleSendChat = (textToSend?: string) => {
    if (!isOnline || !activeRoom || !currentUser) return;
    const msg = (textToSend ?? chatText).trim();
    if (!msg) return;
    onlineClient.sendChat(activeRoom.id, currentUser, msg);
    soundFX.playChat();
    if (!textToSend) setChatText('');
  };

  const handleCopyCode = (type: 'code' | 'link') => {
    if (!activeRoom) return;
    const text =
      type === 'code'
        ? activeRoom.code
        : `${window.location.origin}/?room=${activeRoom.code}`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedType(type);
    window.setTimeout(() => setCopiedType(null), 1800);
  };

  const piecesCount = useMemo(() => countPieces(effectiveBoard), [effectiveBoard]);
  const flippedBoard = isOnline
    ? myOnlineColor === 'black'
    : mode === 'bot' && humanColor === 'black';

  // Build top (opponent) and bottom (player) card data
  const topPlayer = useMemo(() => {
    if (isOnline && activeRoom) {
      const topIsWhite = flippedBoard;
      const name = topIsWhite ? activeRoom.hostName : activeRoom.guestName || 'Kutilmoqda...';
      const elo = topIsWhite ? activeRoom.hostElo : activeRoom.guestElo;
      const color: PlayerColor = topIsWhite ? 'white' : 'black';
      return {
        name,
        subtitle: 'Onlayn raqib',
        elo,
        color,
        capturedCount: color === 'white' ? 12 - piecesCount.black : 12 - piecesCount.white,
        timeLeft: color === 'white' ? liveClocks.white : liveClocks.black,
        isActive: effectiveTurn === color && activeRoom.status === 'playing',
      };
    }

    if (mode === 'bot') {
      return {
        name: `Bot (${botConfigs[difficulty].labelUz})`,
        subtitle: `Chuqurlik: ${botConfigs[difficulty].depth}`,
        elo: difficulty === 'easy' ? 1050 : difficulty === 'medium' ? 1220 : 1420,
        color: botColor,
        capturedCount: botColor === 'white' ? 12 - piecesCount.black : 12 - piecesCount.white,
        timeLeft: null as number | null,
        isActive: !effectiveWinner && effectiveTurn === botColor,
      };
    }

    return {
      name: '2-o‘yinchi (Qoralar)',
      subtitle: 'Mahalliy partiya',
      elo: null as number | null,
      color: 'black' as PlayerColor,
      capturedCount: 12 - piecesCount.white,
      timeLeft: null as number | null,
      isActive: !effectiveWinner && effectiveTurn === 'black',
    };
  }, [
    isOnline,
    activeRoom,
    flippedBoard,
    piecesCount,
    liveClocks,
    effectiveTurn,
    mode,
    botConfigs,
    difficulty,
    botColor,
    effectiveWinner,
  ]);

  const bottomPlayer = useMemo(() => {
    if (isOnline && activeRoom) {
      const bottomIsWhite = !flippedBoard;
      const name = bottomIsWhite ? activeRoom.hostName : activeRoom.guestName || 'Kutilmoqda...';
      const elo = bottomIsWhite ? activeRoom.hostElo : activeRoom.guestElo;
      const color: PlayerColor = bottomIsWhite ? 'white' : 'black';
      return {
        name,
        subtitle: 'Siz',
        elo,
        color,
        capturedCount: color === 'white' ? 12 - piecesCount.black : 12 - piecesCount.white,
        timeLeft: color === 'white' ? liveClocks.white : liveClocks.black,
        isActive: effectiveTurn === color && activeRoom.status === 'playing',
      };
    }

    if (mode === 'bot') {
      return {
        name: currentUser ? currentUser.nickname : 'Mehmon',
        subtitle: 'Siz',
        elo: currentUser?.elo ?? 1200,
        color: humanColor,
        capturedCount: humanColor === 'white' ? 12 - piecesCount.black : 12 - piecesCount.white,
        timeLeft: null as number | null,
        isActive: !effectiveWinner && effectiveTurn === humanColor,
      };
    }

    return {
      name: currentUser ? `${currentUser.nickname} (Oqlar)` : '1-o‘yinchi (Oqlar)',
      subtitle: 'Mahalliy partiya',
      elo: currentUser?.elo ?? null,
      color: 'white' as PlayerColor,
      capturedCount: 12 - piecesCount.black,
      timeLeft: null as number | null,
      isActive: !effectiveWinner && effectiveTurn === 'white',
    };
  }, [
    isOnline,
    activeRoom,
    flippedBoard,
    piecesCount,
    liveClocks,
    effectiveTurn,
    mode,
    currentUser,
    humanColor,
    effectiveWinner,
  ]);

  const movePairs = useMemo(() => {
    const pairs: { num: number; white: string; black?: string }[] = [];
    for (let i = 0; i < effectiveHistory.length; i += 2) {
      pairs.push({
        num: i / 2 + 1,
        white: effectiveHistory[i],
        black: effectiveHistory[i + 1],
      });
    }
    return pairs;
  }, [effectiveHistory]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Board Column (8 cols on desktop) */}
      <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-3">
        {/* Top Opponent Bar */}
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border transition-colors ${
            topPlayer.isActive
              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400/70 dark:border-emerald-600/60'
              : 'bg-white dark:bg-[#131C2A] border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              aria-hidden="true"
              className={`w-7 h-7 rounded-full border-2 shrink-0 ${
                topPlayer.color === 'white'
                  ? 'bg-gradient-to-b from-white to-[#E2DFD7] border-[#B8B0A0]'
                  : 'bg-gradient-to-b from-[#334155] to-[#0F172A] border-[#475569]'
              }`}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {topPlayer.name}
                </span>
                {topPlayer.elo !== null && (
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {topPlayer.elo} ELO
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{topPlayer.subtitle}</span>
                <span>·</span>
                <span>{topPlayer.color === 'white' ? 'Oq toshlar' : 'Qora toshlar'}</span>
                <span>·</span>
                <span className="tabular-nums">Urilgan: {topPlayer.capturedCount}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {topPlayer.isActive && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                {mode === 'bot' && isBotThinking ? "O'ylamoqda..." : 'Navbat'}
              </span>
            )}
            {topPlayer.timeLeft !== null && (
              <span className="font-mono tabular-nums text-base font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                {formatClock(topPlayer.timeLeft)}
              </span>
            )}
          </div>
        </div>

        {/* Waiting Room Banner if Online host waiting */}
        {isOnline && activeRoom?.status === 'waiting' && (
          <div className="px-4 py-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-amber-900 dark:text-amber-200">
              Raqib kutilmoqda · Xona kodi:{' '}
              <span className="font-mono text-base font-bold select-all">
                {activeRoom.code}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopyCode('code')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 transition-colors whitespace-nowrap"
              >
                {copiedType === 'code' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedType === 'code' ? 'Nusxalandi!' : 'Kodni nusxalash'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopyCode('link')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors whitespace-nowrap"
              >
                {copiedType === 'link' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Link2 className="w-3.5 h-3.5" />
                )}
                <span>{copiedType === 'link' ? 'Havola nusxalandi!' : 'Havolani nusxalash'}</span>
              </button>
              <button
                type="button"
                onClick={onExitOnlineRoom}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/50 whitespace-nowrap"
              >
                Lobbiga qaytish
              </button>
            </div>
          </div>
        )}

        {/* 8x8 Shashka Board */}
        <CheckersBoard
          board={effectiveBoard}
          turn={effectiveTurn}
          canInteract={canInteract}
          flipped={flippedBoard}
          boardStyle={boardStyle}
          lastMove={effectiveLastMove}
          onMove={handlePlayerMove}
        />

        {/* Bottom Player Bar */}
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border transition-colors ${
            bottomPlayer.isActive
              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400/70 dark:border-emerald-600/60'
              : 'bg-white dark:bg-[#131C2A] border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              aria-hidden="true"
              className={`w-7 h-7 rounded-full border-2 shrink-0 ${
                bottomPlayer.color === 'white'
                  ? 'bg-gradient-to-b from-white to-[#E2DFD7] border-[#B8B0A0]'
                  : 'bg-gradient-to-b from-[#334155] to-[#0F172A] border-[#475569]'
              }`}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {bottomPlayer.name}
                </span>
                {bottomPlayer.elo !== null && (
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {bottomPlayer.elo} ELO
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{bottomPlayer.subtitle}</span>
                <span>·</span>
                <span>{bottomPlayer.color === 'white' ? 'Oq toshlar' : 'Qora toshlar'}</span>
                <span>·</span>
                <span className="tabular-nums">Urilgan: {bottomPlayer.capturedCount}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {bottomPlayer.isActive && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                Sizning navbatingiz
              </span>
            )}
            {bottomPlayer.timeLeft !== null && (
              <span className="font-mono tabular-nums text-base font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                {formatClock(bottomPlayer.timeLeft)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right Control & Info Sidebar */}
      <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-4">
        {/* Mode Switcher (when not locked inside an active online match) */}
        {!isOnline && (
          <div className="p-4 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              O&apos;yin rejimi
            </h2>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => {
                  onModeChange('bot');
                  resetLocalGame('white');
                }}
                className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'bot'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Bot className="w-3.5 h-3.5 shrink-0" />
                <span>Bot bilan</span>
              </button>
              <button
                type="button"
                onClick={() => onModeChange('online')}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>Onlayn</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onModeChange('local');
                  resetLocalGame('white');
                }}
                className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'local'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Handshake className="w-3.5 h-3.5 shrink-0" />
                <span>2 kishilik</span>
              </button>
            </div>

            {mode === 'bot' && (
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Bot qiyinlik darajasi
                  </label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((lvl) => {
                      const cfg = botConfigs[lvl];
                      const active = difficulty === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => {
                            setDifficulty(lvl);
                            resetLocalGame(humanColor);
                          }}
                          className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left transition-colors ${
                            active
                              ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                              : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span className="text-xs font-semibold">{cfg.labelUz}</span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {cfg.descriptionUz}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Sizning toshlaringiz
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => resetLocalGame('white')}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                        humanColor === 'white'
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Oqlar (1-yurish)
                    </button>
                    <button
                      type="button"
                      onClick={() => resetLocalGame('black')}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                        humanColor === 'black'
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Qoralar (2-yurish)
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Guest prompt for saving progress */}
        {!currentUser && (
          <div className="p-4 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              Natijalar, ELO va yutuqlarni saqlash uchun hisobingizga kiring.
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              Kirish
            </button>
          </div>
        )}

        {/* Match Actions */}
        <div className="p-4 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
          {!isOnline ? (
            <button
              type="button"
              onClick={() => resetLocalGame(humanColor)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Yangi o&apos;yin</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onExitOnlineRoom}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <span>Lobbiga qaytish</span>
            </button>
          )}

          <button
            type="button"
            disabled={Boolean(effectiveWinner)}
            onClick={handleResign}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Taslim bo&apos;lish</span>
          </button>
        </div>

        {/* Game Over Card */}
        {effectiveWinner && (
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700">
            <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-display font-bold text-base">
              <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
              <span>
                {effectiveWinner === 'draw'
                  ? "O'yin durang bilan yakunlandi"
                  : effectiveWinner === 'white'
                  ? "Oqlar g'alaba qozondi!"
                  : "Qoralar g'alaba qozondi!"}
              </span>
            </div>
            {effectiveWinReason && (
              <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">
                {effectiveWinReason}
              </p>
            )}
            {matchReward && (
              <div className="mt-3 pt-3 border-t border-emerald-200 dark:border-emerald-800/60 space-y-2">
                <div className="text-xs font-mono tabular-nums font-semibold text-emerald-900 dark:text-emerald-100">
                  Reyting o&apos;zgarishi:{' '}
                  {matchReward.eloDelta >= 0
                    ? `+${matchReward.eloDelta}`
                    : matchReward.eloDelta}{' '}
                  ELO
                </div>
                {matchReward.newlyUnlocked.length > 0 && (
                  <div className="text-xs text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Yangi yutuq:{' '}
                      {matchReward.newlyUnlocked
                        .map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.titleUz)
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </div>
                )}
              </div>
            )}
            {!isOnline && (
              <button
                type="button"
                onClick={() => resetLocalGame(humanColor)}
                className="mt-3 w-full py-2 px-4 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
              >
                Qayta o&apos;ynash
              </button>
            )}
          </div>
        )}

        {/* Online Quick Chat & Reactions */}
        {isOnline && activeRoom && (
          <div className="p-4 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
              Tezkor chat va reaksiyalar
            </h3>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {QUICK_CHAT_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handleSendChat(opt)}
                  className="px-2.5 py-1 text-xs rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                >
                  {opt}
                </button>
              ))}
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1.5 mb-3 pr-1">
              {activeRoom.chat.length === 0 ? (
                <p className="text-xs text-slate-400">Hozircha xabarlar yo&apos;q.</p>
              ) : (
                activeRoom.chat.map((msg) => (
                  <div key={msg.id} className="text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {msg.senderName}:{' '}
                    </span>
                    <span className="text-slate-600 dark:text-slate-300">{msg.text}</span>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Xabar yozing..."
                maxLength={120}
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                aria-label="Yuborish"
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}

        {/* Move History */}
        <div className="p-4 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Yurishlar tarixi
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {effectiveHistory.length} yurish
            </span>
          </div>
          {movePairs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Birinchi yurishni oq toshlar boshlaydi.
            </p>
          ) : (
            <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 font-mono text-xs tabular-nums">
              {movePairs.map((pair) => (
                <div key={pair.num} className="grid grid-cols-12 py-1.5">
                  <span className="col-span-2 text-slate-400">{pair.num}.</span>
                  <span className="col-span-5 text-slate-800 dark:text-slate-200">
                    {pair.white}
                  </span>
                  <span className="col-span-5 text-slate-600 dark:text-slate-400">
                    {pair.black || '—'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
