import {
  BoardState,
  BotDifficulty,
  BotDifficultyConfig,
  Move,
  PlayerColor,
} from '../types/game';
import { applyMove, getLegalMoves } from './checkers';

// Positional bonus table for regular pieces (encourages center control & advancement)
const POSITION_BONUS_WHITE = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [20, 0, 22, 0, 22, 0, 20, 0],
  [0, 14, 0, 18, 0, 18, 0, 12],
  [10, 0, 15, 0, 16, 0, 13, 0],
  [0, 10, 0, 14, 0, 14, 0, 8],
  [6, 0, 9, 0, 9, 0, 7, 0],
  [0, 4, 0, 6, 0, 6, 0, 4],
  [5, 0, 8, 0, 8, 0, 5, 0], // back row guard bonus
];

function evaluateBoard(board: BoardState, perspective: PlayerColor): number {
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;

      let value = 0;
      if (piece.isKing) {
        // Damka is dramatically stronger in Russian checkers
        value = 340;
        // Center diagonal dominance for Damka
        const centerDist = Math.abs(3.5 - r) + Math.abs(3.5 - c);
        value += Math.round((7 - centerDist) * 4);
      } else {
        value = 100;
        const posRow = piece.color === 'white' ? r : 7 - r;
        value += POSITION_BONUS_WHITE[posRow][c] ?? 0;
      }

      if (piece.color === perspective) {
        score += value;
      } else {
        score -= value;
      }
    }
  }

  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const scoreA = a.captures.length * 100 + (a.promoted ? 50 : 0);
    const scoreB = b.captures.length * 100 + (b.promoted ? 50 : 0);
    return scoreB - scoreA;
  });
}

function minimax(
  board: BoardState,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  currentTurn: PlayerColor,
  aiColor: PlayerColor
): number {
  const legalMoves = getLegalMoves(board, currentTurn);

  if (legalMoves.length === 0) {
    // Current player has no moves -> loses
    return currentTurn === aiColor ? -100000 - depth : 100000 + depth;
  }

  if (depth <= 0) {
    return evaluateBoard(board, aiColor);
  }

  const ordered = orderMoves(legalMoves);
  const nextTurn: PlayerColor = currentTurn === 'white' ? 'black' : 'white';

  if (maximizing) {
    let maxEval = -Infinity;
    for (const move of ordered) {
      const nextBoard = applyMove(board, move);
      const ev = minimax(nextBoard, depth - 1, alpha, beta, false, nextTurn, aiColor);
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of ordered) {
      const nextBoard = applyMove(board, move);
      const ev = minimax(nextBoard, depth - 1, alpha, beta, true, nextTurn, aiColor);
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function chooseBotMove(
  board: BoardState,
  aiColor: PlayerColor,
  difficulty: BotDifficulty,
  configs: Record<BotDifficulty, BotDifficultyConfig>
): Move | null {
  const legalMoves = getLegalMoves(board, aiColor);
  if (legalMoves.length === 0) return null;
  if (legalMoves.length === 1) return legalMoves[0];

  const cfg = configs[difficulty];
  const depth = Math.max(1, Math.min(7, cfg.depth));
  const nextTurn: PlayerColor = aiColor === 'white' ? 'black' : 'white';
  const ordered = orderMoves(legalMoves);

  const scored: { move: Move; score: number }[] = [];
  let alpha = -Infinity;
  const beta = Infinity;

  for (const move of ordered) {
    const nextBoard = applyMove(board, move);
    const score = minimax(nextBoard, depth - 1, alpha, beta, false, nextTurn, aiColor);
    scored.push({ move, score });
    if (score > alpha) alpha = score;
  }

  scored.sort((a, b) => b.score - a.score);

  if (cfg.randomness > 0 && scored.length > 1) {
    // Allow occasional suboptimal move among top candidates on Easy/Medium
    const roll = Math.random();
    if (roll < cfg.randomness) {
      const poolSize = Math.min(3, scored.length);
      const idx = Math.floor(Math.random() * poolSize);
      return scored[idx].move;
    }
  }

  // Tie-break randomly among equal best scores so bot doesn't play identical openings
  const bestScore = scored[0].score;
  const topMoves = scored.filter((item) => item.score >= bestScore - 2);
  return topMoves[Math.floor(Math.random() * topMoves.length)].move;
}
