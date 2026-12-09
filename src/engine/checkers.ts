import type { BoardState, Move, Piece, PlayerColor, SquareCoord } from '../types/game.ts';

const DIRS: [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

export function isInsideBoard(row: number, col: number): boolean {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

export function isDarkSquare(row: number, col: number): boolean {
  return (row + col) % 2 === 1;
}

export function coordKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function sameCoord(a: SquareCoord, b: SquareCoord): boolean {
  return a.row === b.row && a.col === b.col;
}

export function coordToNotation(row: number, col: number): string {
  const files = 'abcdefgh';
  const rank = 8 - row;
  return `${files[col]}${rank}`;
}

export function cloneBoard(board: BoardState): BoardState {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function createInitialBoard(): BoardState {
  const board: BoardState = Array.from({ length: 8 }, () => Array<Piece | null>(8).fill(null));
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (!isDarkSquare(r, c)) continue;
      if (r < 3) {
        board[r][c] = { color: 'black', isKing: false };
      } else if (r > 4) {
        board[r][c] = { color: 'white', isKing: false };
      }
    }
  }
  return board;
}

function isPromotionRow(row: number, color: PlayerColor): boolean {
  return (color === 'white' && row === 0) || (color === 'black' && row === 7);
}

interface CaptureBranch {
  path: SquareCoord[];
  captures: SquareCoord[];
  promoted: boolean;
}

function findCaptureSequences(
  board: BoardState,
  row: number,
  col: number,
  color: PlayerColor,
  isKing: boolean,
  alreadyCaptured: Set<string>,
  promotedSoFar: boolean
): CaptureBranch[] {
  const branches: CaptureBranch[] = [];
  const enemyColor: PlayerColor = color === 'white' ? 'black' : 'white';

  if (!isKing) {
    // Regular piece captures 1 step over adjacent enemy in ALL 4 diagonal directions (Russian Checkers)
    for (const [dr, dc] of DIRS) {
      const midR = row + dr;
      const midC = col + dc;
      const landR = row + dr * 2;
      const landC = col + dc * 2;

      if (!isInsideBoard(landR, landC)) continue;

      const midPiece = board[midR][midC];
      const midKey = coordKey(midR, midC);
      if (!midPiece || midPiece.color !== enemyColor || alreadyCaptured.has(midKey)) {
        continue;
      }

      if (board[landR][landC] !== null) continue;

      const nextPromoted = isPromotionRow(landR, color);
      const nextIsKing = isKing || nextPromoted;
      const nextCaptured = new Set(alreadyCaptured);
      nextCaptured.add(midKey);

      const subBranches = findCaptureSequences(
        board,
        landR,
        landC,
        color,
        nextIsKing,
        nextCaptured,
        promotedSoFar || nextPromoted
      );

      if (subBranches.length === 0) {
        branches.push({
          path: [{ row: landR, col: landC }],
          captures: [{ row: midR, col: midC }],
          promoted: promotedSoFar || nextPromoted,
        });
      } else {
        for (const sub of subBranches) {
          branches.push({
            path: [{ row: landR, col: landC }, ...sub.path],
            captures: [{ row: midR, col: midC }, ...sub.captures],
            promoted: sub.promoted || promotedSoFar || nextPromoted,
          });
        }
      }
    }
  } else {
    // Flying King ("Damka") captures along diagonals at any distance
    for (const [dr, dc] of DIRS) {
      let scanR = row + dr;
      let scanC = col + dc;
      let foundEnemy: SquareCoord | null = null;

      while (isInsideBoard(scanR, scanC)) {
        const cell = board[scanR][scanC];
        const key = coordKey(scanR, scanC);
        if (cell !== null) {
          if (cell.color === enemyColor && !alreadyCaptured.has(key)) {
            foundEnemy = { row: scanR, col: scanC };
          }
          break;
        }
        scanR += dr;
        scanC += dc;
      }

      if (!foundEnemy) continue;

      // Scan all empty squares beyond foundEnemy along this diagonal
      const landingOptions: { coord: SquareCoord; continuations: CaptureBranch[] }[] = [];
      let landR = foundEnemy.row + dr;
      let landC = foundEnemy.col + dc;

      const nextCaptured = new Set(alreadyCaptured);
      nextCaptured.add(coordKey(foundEnemy.row, foundEnemy.col));

      while (isInsideBoard(landR, landC)) {
        if (board[landR][landC] !== null) break;
        const continuations = findCaptureSequences(
          board,
          landR,
          landC,
          color,
          true,
          nextCaptured,
          promotedSoFar
        );
        landingOptions.push({ coord: { row: landR, col: landC }, continuations });
        landR += dr;
        landC += dc;
      }

      // Russian Checkers rule: if any landing square has a continuation capture, must pick one with continuation
      const hasAnyContinuation = landingOptions.some((opt) => opt.continuations.length > 0);
      for (const opt of landingOptions) {
        if (hasAnyContinuation) {
          if (opt.continuations.length === 0) continue;
          for (const sub of opt.continuations) {
            branches.push({
              path: [opt.coord, ...sub.path],
              captures: [foundEnemy, ...sub.captures],
              promoted: sub.promoted || promotedSoFar,
            });
          }
        } else {
          branches.push({
            path: [opt.coord],
            captures: [foundEnemy],
            promoted: promotedSoFar,
          });
        }
      }
    }
  }

  return branches;
}

export function getLegalMoves(board: BoardState, turn: PlayerColor): Move[] {
  const captureMoves: Move[] = [];
  const normalMoves: Move[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece.color !== turn) continue;

      // Temporarily lift piece from starting square so a king/piece can loop back through its own start square if valid
      const tempBoard = cloneBoard(board);
      tempBoard[r][c] = null;

      const captureBranches = findCaptureSequences(
        tempBoard,
        r,
        c,
        piece.color,
        piece.isKing,
        new Set<string>(),
        false
      );

      for (const branch of captureBranches) {
        const to = branch.path[branch.path.length - 1];
        const notationParts = [
          coordToNotation(r, c),
          ...branch.path.map((sq) => coordToNotation(sq.row, sq.col)),
        ];
        captureMoves.push({
          from: { row: r, col: c },
          to,
          path: branch.path,
          captures: branch.captures,
          promoted: branch.promoted,
          notation: notationParts.join(':'),
        });
      }

      // Only collect quiet moves if no captures found yet (we still need to check all pieces for captures first)
      if (!piece.isKing) {
        const forwardDr = piece.color === 'white' ? -1 : 1;
        for (const dc of [-1, 1]) {
          const nr = r + forwardDr;
          const nc = c + dc;
          if (isInsideBoard(nr, nc) && board[nr][nc] === null) {
            normalMoves.push({
              from: { row: r, col: c },
              to: { row: nr, col: nc },
              path: [{ row: nr, col: nc }],
              captures: [],
              promoted: isPromotionRow(nr, piece.color),
              notation: `${coordToNotation(r, c)}-${coordToNotation(nr, nc)}`,
            });
          }
        }
      } else {
        for (const [dr, dc] of DIRS) {
          let nr = r + dr;
          let nc = c + dc;
          while (isInsideBoard(nr, nc) && board[nr][nc] === null) {
            normalMoves.push({
              from: { row: r, col: c },
              to: { row: nr, col: nc },
              path: [{ row: nr, col: nc }],
              captures: [],
              promoted: false,
              notation: `${coordToNotation(r, c)}-${coordToNotation(nr, nc)}`,
            });
            nr += dr;
            nc += dc;
          }
        }
      }
    }
  }

  // Mandatory capture rule (Urish majburiy)
  return captureMoves.length > 0 ? captureMoves : normalMoves;
}

export function applyMove(board: BoardState, move: Move): BoardState {
  const next = cloneBoard(board);
  const movingPiece = next[move.from.row][move.from.col];
  if (!movingPiece) return next;

  next[move.from.row][move.from.col] = null;

  for (const cap of move.captures) {
    next[cap.row][cap.col] = null;
  }

  const finalKingState = movingPiece.isKing || move.promoted;
  next[move.to.row][move.to.col] = {
    color: movingPiece.color,
    isKing: finalKingState,
  };

  return next;
}

/**
 * Preview board state midway through an interactive multi-jump chain
 * (up to stepCount jumps completed).
 */
export function applyPartialMove(
  board: BoardState,
  move: Move,
  stepCount: number
): { board: BoardState; currentPos: SquareCoord } {
  const next = cloneBoard(board);
  const movingPiece = next[move.from.row][move.from.col];
  if (!movingPiece || stepCount <= 0) {
    return { board: next, currentPos: move.from };
  }

  next[move.from.row][move.from.col] = null;
  let becameKing = movingPiece.isKing;

  for (let i = 0; i < stepCount; i++) {
    const cap = move.captures[i];
    if (cap) {
      next[cap.row][cap.col] = null;
    }
    const landing = move.path[i];
    if (landing && isPromotionRow(landing.row, movingPiece.color)) {
      becameKing = true;
    }
  }

  const pos = move.path[stepCount - 1];
  next[pos.row][pos.col] = {
    color: movingPiece.color,
    isKing: becameKing,
  };

  return { board: next, currentPos: pos };
}

export function countPieces(board: BoardState): {
  white: number;
  black: number;
  whiteKings: number;
  blackKings: number;
} {
  let white = 0;
  let black = 0;
  let whiteKings = 0;
  let blackKings = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.color === 'white') {
        white++;
        if (p.isKing) whiteKings++;
      } else {
        black++;
        if (p.isKing) blackKings++;
      }
    }
  }
  return { white, black, whiteKings, blackKings };
}

export function checkGameWinner(
  board: BoardState,
  nextTurn: PlayerColor
): { finished: boolean; winner: PlayerColor | null; reasonUz: string | null } {
  const counts = countPieces(board);
  if (counts.white === 0) {
    return {
      finished: true,
      winner: 'black',
      reasonUz: "Oq toshlar tugadi",
    };
  }
  if (counts.black === 0) {
    return {
      finished: true,
      winner: 'white',
      reasonUz: "Qora toshlar tugadi",
    };
  }
  const legal = getLegalMoves(board, nextTurn);
  if (legal.length === 0) {
    return {
      finished: true,
      winner: nextTurn === 'white' ? 'black' : 'white',
      reasonUz:
        nextTurn === 'white'
          ? "Oqlar uchun yurish qolmadi"
          : "Qoralar uchun yurish qolmadi",
    };
  }
  return { finished: false, winner: null, reasonUz: null };
}
