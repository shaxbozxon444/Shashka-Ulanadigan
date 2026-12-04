import React, { useEffect, useMemo, useState } from 'react';
import { Crown } from 'lucide-react';
import {
  applyPartialMove,
  getLegalMoves,
  isDarkSquare,
  sameCoord,
} from '../engine/checkers';
import { BoardState, BoardStyle, Move, PlayerColor, SquareCoord } from '../types/game';
import { soundFX } from '../utils/sound';

interface CheckersBoardProps {
  board: BoardState;
  turn: PlayerColor;
  canInteract: boolean;
  flipped?: boolean;
  boardStyle: BoardStyle;
  lastMove: Move | null;
  onMove: (move: Move) => void;
}

export const CheckersBoard: React.FC<CheckersBoardProps> = ({
  board,
  turn,
  canInteract,
  flipped = false,
  boardStyle,
  lastMove,
  onMove,
}) => {
  const [selectedFrom, setSelectedFrom] = useState<SquareCoord | null>(null);
  const [chainSteps, setChainSteps] = useState<SquareCoord[]>([]);

  // Reset selection when board or turn changes externally
  useEffect(() => {
    setSelectedFrom(null);
    setChainSteps([]);
  }, [board, turn]);

  const legalMoves = useMemo(() => {
    if (!canInteract) return [];
    return getLegalMoves(board, turn);
  }, [board, turn, canInteract]);

  const mustCapture = useMemo(
    () => legalMoves.length > 0 && legalMoves[0].captures.length > 0,
    [legalMoves]
  );

  // Moves matching currently selected piece & partial multi-jump prefix
  const activeMatchingMoves = useMemo(() => {
    if (!selectedFrom) return [];
    return legalMoves.filter((m) => {
      if (!sameCoord(m.from, selectedFrom)) return false;
      for (let i = 0; i < chainSteps.length; i++) {
        if (!m.path[i] || !sameCoord(m.path[i], chainSteps[i])) return false;
      }
      return true;
    });
  }, [legalMoves, selectedFrom, chainSteps]);

  // Compute preview board if mid-chain
  const displayBoard = useMemo(() => {
    if (chainSteps.length === 0 || activeMatchingMoves.length === 0) {
      return board;
    }
    return applyPartialMove(board, activeMatchingMoves[0], chainSteps.length).board;
  }, [board, chainSteps, activeMatchingMoves]);

  // Next valid landing squares for current step
  const nextTargets = useMemo(() => {
    const map = new Map<string, { coord: SquareCoord; isCapture: boolean }>();
    const stepIdx = chainSteps.length;
    for (const m of activeMatchingMoves) {
      const sq = m.path[stepIdx];
      if (!sq) continue;
      map.set(`${sq.row},${sq.col}`, {
        coord: sq,
        isCapture: m.captures.length > 0,
      });
    }
    return map;
  }, [activeMatchingMoves, chainSteps.length]);

  // Pieces that can legally move
  const movableOriginKeys = useMemo(() => {
    const set = new Set<string>();
    if (!canInteract || chainSteps.length > 0) return set;
    for (const m of legalMoves) {
      set.add(`${m.from.row},${m.from.col}`);
    }
    return set;
  }, [legalMoves, canInteract, chainSteps.length]);

  const activePieceCoord = useMemo(() => {
    if (chainSteps.length > 0) return chainSteps[chainSteps.length - 1];
    return selectedFrom;
  }, [chainSteps, selectedFrom]);

  const handleSquareClick = (row: number, col: number) => {
    if (!canInteract) return;
    const clicked: SquareCoord = { row, col };
    const key = `${row},${col}`;

    // 1. Check if clicked a valid next target square
    if (selectedFrom && nextTargets.has(key)) {
      const nextStepIdx = chainSteps.length;
      const nextMatches = activeMatchingMoves.filter(
        (m) => m.path[nextStepIdx] && sameCoord(m.path[nextStepIdx], clicked)
      );

      // Check if there is a longer continuation beyond this square
      const hasFurtherSteps = nextMatches.some((m) => m.path.length > nextStepIdx + 1);

      if (!hasFurtherSteps && nextMatches.length > 0) {
        // Move complete!
        const completedMove = nextMatches[0];
        setSelectedFrom(null);
        setChainSteps([]);
        onMove(completedMove);
        return;
      } else if (hasFurtherSteps) {
        // Multi-jump intermediate step
        soundFX.playCapture();
        setChainSteps([...chainSteps, clicked]);
        return;
      }
    }

    // 2. If mid-chain, clicking elsewhere cancels chain only if player wants to pick another piece?
    // Actually allow canceling partial chain if clicking the original or another movable piece
    const piece = board[row][col];
    if (piece && piece.color === turn && movableOriginKeys.has(key)) {
      if (selectedFrom && sameCoord(selectedFrom, clicked) && chainSteps.length === 0) {
        setSelectedFrom(null);
      } else {
        setSelectedFrom(clicked);
        setChainSteps([]);
      }
      return;
    }

    if (chainSteps.length > 0 && piece && piece.color === turn) {
      if (legalMoves.some((m) => sameCoord(m.from, clicked))) {
        setSelectedFrom(clicked);
        setChainSteps([]);
      }
      return;
    }

    if (chainSteps.length === 0) {
      setSelectedFrom(null);
    }
  };

  const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const fileLabels = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  const frameClass =
    boardStyle === 'wood'
      ? 'bg-[#4E2F1B] p-2.5 sm:p-3.5 rounded-xl border border-[#3B2212] shadow-lg'
      : 'bg-slate-200/80 dark:bg-slate-800/70 backdrop-blur-md p-2.5 sm:p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 shadow-lg';

  return (
    <div className="w-full max-w-[560px] mx-auto select-none">
      {mustCapture && canInteract && (
        <div className="mb-2 flex items-center justify-between px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-medium">
          <span>
            {chainSteps.length > 0
              ? "Ketma-ket urishni davom ettiring!"
              : "Urish majburiy — raqib toshini urib oling."}
          </span>
          {chainSteps.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedFrom(null);
                setChainSteps([]);
              }}
              className="underline hover:no-underline whitespace-nowrap shrink-0 ml-2"
            >
              Bekor qilish
            </button>
          )}
        </div>
      )}

      <div className={frameClass}>
        <div className="grid grid-cols-8 aspect-square w-full overflow-hidden rounded-md border border-black/15 dark:border-white/10">
          {rows.map((r) =>
            cols.map((c) => {
              const dark = isDarkSquare(r, c);
              const key = `${r},${c}`;
              const piece = displayBoard[r][c];
              const isSelected = activePieceCoord ? sameCoord(activePieceCoord, { row: r, col: c }) : false;
              const target = nextTargets.get(key);
              const isLastFrom = lastMove ? sameCoord(lastMove.from, { row: r, col: c }) : false;
              const isLastTo = lastMove ? sameCoord(lastMove.to, { row: r, col: c }) : false;
              const isMandatoryPiece =
                mustCapture && canInteract && chainSteps.length === 0 && movableOriginKeys.has(key);

              let squareBg = '';
              if (boardStyle === 'wood') {
                squareBg = dark ? 'bg-[#865432]' : 'bg-[#EED7B4]';
              } else {
                squareBg = dark
                  ? 'bg-slate-700/85 dark:bg-slate-800/95'
                  : 'bg-slate-100/90 dark:bg-slate-700/35';
              }

              const showRankLabel = c === cols[0];
              const showFileLabel = r === rows[rows.length - 1];

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSquareClick(r, c)}
                  disabled={!dark && !target}
                  aria-label={`${fileLabels[c]}${8 - r}`}
                  className={`relative flex items-center justify-center aspect-square transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-emerald-500 ${squareBg} ${
                    isLastFrom || isLastTo
                      ? 'after:absolute after:inset-0 after:bg-emerald-400/20 after:pointer-events-none'
                      : ''
                  } ${
                    isSelected
                      ? 'ring-2 ring-inset ring-emerald-400 bg-emerald-600/25'
                      : ''
                  } ${target ? 'cursor-pointer' : piece && movableOriginKeys.has(key) ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {/* Algebraic coordinates */}
                  {showRankLabel && (
                    <span
                      className={`absolute top-0.5 left-1 text-[10px] font-mono leading-none pointer-events-none ${
                        dark
                          ? 'text-white/55'
                          : boardStyle === 'wood'
                          ? 'text-[#6E4223]/70'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {8 - r}
                    </span>
                  )}
                  {showFileLabel && (
                    <span
                      className={`absolute bottom-0.5 right-1 text-[10px] font-mono leading-none pointer-events-none ${
                        dark
                          ? 'text-white/55'
                          : boardStyle === 'wood'
                          ? 'text-[#6E4223]/70'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {fileLabels[c]}
                    </span>
                  )}

                  {/* Valid destination indicator */}
                  {target && !piece && (
                    <span
                      className={`z-10 rounded-full transition-transform duration-150 ${
                        target.isCapture
                          ? 'w-5 h-5 sm:w-6 sm:h-6 border-[3px] border-amber-400 bg-amber-400/25 scale-105'
                          : 'w-3.5 h-3.5 sm:w-4 sm:h-4 bg-emerald-400/85 shadow-sm'
                      }`}
                    />
                  )}

                  {/* Checkers Piece */}
                  {piece && (
                    <div
                      className={`relative z-10 w-[76%] h-[76%] rounded-full flex items-center justify-center transition-transform duration-150 ${
                        isSelected ? 'scale-108 -translate-y-0.5' : ''
                      } ${
                        isMandatoryPiece && !isSelected
                          ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-transparent'
                          : ''
                      } ${
                        piece.color === 'white'
                          ? 'bg-gradient-to-b from-[#FFFFFF] to-[#E2DFD7] border-2 border-[#B8B0A0] shadow-[0_3px_6px_rgba(0,0,0,0.35),inset_0_2px_3px_rgba(255,255,255,0.9)]'
                          : 'bg-gradient-to-b from-[#334155] to-[#0F172A] border-2 border-[#475569] shadow-[0_3px_6px_rgba(0,0,0,0.45),inset_0_2px_3px_rgba(255,255,255,0.18)]'
                      }`}
                    >
                      {/* Turned concentric inner ring */}
                      <div
                        className={`w-[68%] h-[68%] rounded-full flex items-center justify-center border ${
                          piece.color === 'white'
                            ? 'border-[#C9C1B2]/80 bg-[#F4F1EA]'
                            : 'border-[#475569]/70 bg-[#1E293B]'
                        }`}
                      >
                        {piece.isKing && (
                          <Crown
                            className={`w-4 h-4 sm:w-5 sm:h-5 ${
                              piece.color === 'white'
                                ? 'text-amber-600 fill-amber-500/30'
                                : 'text-amber-400 fill-amber-400/30'
                            }`}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
