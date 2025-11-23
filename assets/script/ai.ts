import { _decorator, Component, Node, Vec3 } from 'cc';
import { ChessPiece, GamePhase } from './types';
import { main } from './main';

const { ccclass, property } = _decorator;

export enum AIDifficulty {
    EASY = 0,
    MEDIUM = 1,
    HARD = 2,
}

@ccclass('GameAI')
export class GameAI {
    private game: main;
    private difficulty: AIDifficulty;

    constructor(game: main, difficulty: AIDifficulty = AIDifficulty.EASY) {
        this.game = game;
        this.difficulty = difficulty;
    }

    public setDifficulty(difficulty: AIDifficulty) {
        this.difficulty = difficulty;
    }

    public makeMove(): { row: number, col: number } | { from: { row: number, col: number }, to: { row: number, col: number } } | null {
        // Special case: Capture during Moving phase
        if (this.game.gamePhase === GamePhase.MOVING && this.game.moveCaptureCounted > 0) {
            return this.decideTaking();
        }

        switch (this.game.gamePhase) {
            case GamePhase.PLACING:
                return this.decidePlacing();
            case GamePhase.TAKING:
                return this.decideTaking();
            case GamePhase.MOVING:
                return this.decideMoving();
            default:
                return null;
        }
    }

    // --- Placing Phase ---

    private decidePlacing(): { row: number, col: number } {
        if (this.difficulty === AIDifficulty.EASY) {
            return this.randomPlacement();
        } else {
            return this.bestPlacement();
        }
    }

    private randomPlacement(): { row: number, col: number } {
        const emptySpots: { row: number, col: number }[] = [];
        for (let r = 0; r < this.game.BOARD_ROWS; r++) {
            for (let c = 0; c < this.game.BOARD_COLS; c++) {
                if (this.game.board[r][c] === ChessPiece.EMPTY) {
                    emptySpots.push({ row: r, col: c });
                }
            }
        }
        if (emptySpots.length === 0) return { row: -1, col: -1 };
        return emptySpots[Math.floor(Math.random() * emptySpots.length)];
    }

    private bestPlacement(): { row: number, col: number } {
        let bestScore = -Infinity;
        let bestMove = { row: -1, col: -1 };
        const myPiece = ChessPiece.OTHER; // AI is always OTHER (Black/Blue)

        for (let r = 0; r < this.game.BOARD_ROWS; r++) {
            for (let c = 0; c < this.game.BOARD_COLS; c++) {
                if (this.game.board[r][c] === ChessPiece.EMPTY) {
                    // Try placing
                    this.game.board[r][c] = myPiece;
                    const score = this.evaluateBoard(myPiece);
                    this.game.board[r][c] = ChessPiece.EMPTY; // Revert

                    if (score > bestScore) {
                        bestScore = score;
                        bestMove = { row: r, col: c };
                    }
                }
            }
        }

        // If no move improves score significantly, fallback to random or center
        if (bestMove.row === -1) return this.randomPlacement();
        return bestMove;
    }

    // --- Taking Phase ---

    private decideTaking(): { row: number, col: number } {
        // AI needs to remove player's piece (ME)
        const targetPiece = ChessPiece.ME;
        const captureable = this.game.findCaptureable(ChessPiece.OTHER); // AI is OTHER

        // captureable.squares contains all pieces that CAN be captured (not protected)
        // Note: main.ts findCaptureable returns pieces that can be captured BY the player passed in.
        // Wait, let's check main.ts findCaptureable logic.
        // findCaptureable(myPiece) -> returns pieces of OPPONENT that can be captured.
        // So if we pass OTHER (AI), it returns ME (Player) pieces that can be captured.

        if (captureable.squares.length === 0) {
        console.log('AI cannot capture any pieces, skipping turn');
        return null;
    }

        if (this.difficulty === AIDifficulty.EASY) {
            return captureable.squares[Math.floor(Math.random() * captureable.squares.length)];
        } else {
            // Prioritize breaking potential squares/lines or high value spots
            // For now, just pick one that might be most annoying (e.g. center)
            // Or use evaluation
            return this.bestCapture(captureable.squares);
        }
    }

    private bestCapture(candidates: { row: number, col: number }[]): { row: number, col: number } {
        // Simple heuristic: remove piece that is most central or part of a potential pattern
        // For now, just random is fine for medium, but let's try to be smart.
        // Maybe remove piece that has most neighbors?
        let bestCandidate = candidates[0];
        let maxNeighbors = -1;

        for (const pos of candidates) {
            let neighbors = 0;
            // Count neighbors logic...
            // Simplified: just random for now as "best" needs complex lookahead
            // But let's try to evaluate board AFTER removal

            const originalPiece = this.game.board[pos.row][pos.col];
            this.game.board[pos.row][pos.col] = ChessPiece.EMPTY;
            const score = this.evaluateBoard(ChessPiece.OTHER); // Evaluate for AI
            this.game.board[pos.row][pos.col] = originalPiece; // Revert

            // We want to MAXIMIZE our advantage (score)
            // Removing a player piece should increase our relative score
            if (score > maxNeighbors) { // Reusing variable for score
                maxNeighbors = score;
                bestCandidate = pos;
            }
        }
        return bestCandidate;
    }


    // --- Moving Phase ---

    private decideMoving(): { from: { row: number, col: number }, to: { row: number, col: number } } {
        const myPiece = ChessPiece.OTHER;
        const myPieces = this.game.getAllPiecesOfType(myPiece);
        const validMoves: { from: { row: number, col: number }, to: { row: number, col: number } }[] = [];

        // Find all valid moves (4-directional only, no diagonals)
        for (const from of myPieces) {
            const neighbors = [
                { r: from.row - 1, c: from.col },     // Up
                { r: from.row + 1, c: from.col },     // Down
                { r: from.row, c: from.col - 1 },     // Left
                { r: from.row, c: from.col + 1 },     // Right
            ];

            for (const to of neighbors) {
                if (to.r >= 0 && to.r < this.game.BOARD_ROWS && to.c >= 0 && to.c < this.game.BOARD_COLS) {
                    if (this.game.board[to.r][to.c] === ChessPiece.EMPTY) {
                        validMoves.push({ from, to: { row: to.r, col: to.c } });
                    }
                }
            }
        }

        if (validMoves.length === 0) return null;

        if (this.difficulty === AIDifficulty.EASY) {
            return validMoves[Math.floor(Math.random() * validMoves.length)];
        } else if (this.difficulty === AIDifficulty.MEDIUM) {
            return this.bestMove(validMoves, 1); // Depth 1
        } else {
            return this.bestMove(validMoves, 3); // Depth 3 (Minimax-ish)
        }
    }

    private bestMove(moves: { from: { row: number, col: number }, to: { row: number, col: number } }[], depth: number): { from: { row: number, col: number }, to: { row: number, col: number } } {
        // For HARD difficulty (depth >= 3), use Minimax with Alpha-Beta pruning
        if (this.difficulty === AIDifficulty.HARD && depth >= 3) {
            return this.minimaxMove(moves, depth);
        }

        // For MEDIUM difficulty, use simple greedy evaluation
        let bestScore = -Infinity;
        let bestMove = moves[0];
        const myPiece = ChessPiece.OTHER;

        for (const move of moves) {
            // Simulate move
            this.game.board[move.to.row][move.to.col] = myPiece;
            this.game.board[move.from.row][move.from.col] = ChessPiece.EMPTY;

            // Simple evaluation
            let score = this.evaluateBoard(myPiece);

            this.game.board[move.from.row][move.from.col] = myPiece;
            this.game.board[move.to.row][move.to.col] = ChessPiece.EMPTY; // Revert

            if (score > bestScore) {
                bestScore = score;
                bestMove = move;
            }
        }
        return bestMove;
    }

    /**
     * Minimax algorithm with Alpha-Beta pruning for HARD difficulty
     * Returns the best move for the AI using game tree search
     */
    private minimaxMove(moves: { from: { row: number, col: number }, to: { row: number, col: number } }[], maxDepth: number): { from: { row: number, col: number }, to: { row: number, col: number } } {
        let bestScore = -Infinity;
        let bestMove = moves[0];
        const myPiece = ChessPiece.OTHER;
        const alpha = -Infinity;
        const beta = Infinity;

        for (const move of moves) {
            // Simulate move
            this.game.board[move.to.row][move.to.col] = myPiece;
            this.game.board[move.from.row][move.from.col] = ChessPiece.EMPTY;

            // Call minimax for opponent's turn (minimizing player)
            const score = this.minimax(maxDepth - 1, alpha, beta, false);

            // Revert move
            this.game.board[move.from.row][move.from.col] = myPiece;
            this.game.board[move.to.row][move.to.col] = ChessPiece.EMPTY;

            if (score > bestScore) {
                bestScore = score;
                bestMove = move;
            }
        }
        return bestMove;
    }

    /**
     * Minimax algorithm with Alpha-Beta pruning
     * @param depth - Current depth in the game tree
     * @param alpha - Alpha value for pruning
     * @param beta - Beta value for pruning
     * @param isMaximizing - True if maximizing player (AI), false if minimizing player (Human)
     * @returns Evaluation score
     */
    private minimax(depth: number, alpha: number, beta: number, isMaximizing: boolean): number {
        // Base case: reached max depth or game over
        if (depth === 0) {
            return this.evaluateBoard(ChessPiece.OTHER);
        }

        const currentPiece = isMaximizing ? ChessPiece.OTHER : ChessPiece.ME;
        const myPieces = this.game.getAllPiecesOfType(currentPiece);
        const validMoves: { from: { row: number, col: number }, to: { row: number, col: number } }[] = [];

        // Generate all valid moves for current player (4-directional only, no diagonals)
        for (const from of myPieces) {
            const neighbors = [
                { r: from.row - 1, c: from.col },     // Up
                { r: from.row + 1, c: from.col },     // Down
                { r: from.row, c: from.col - 1 },     // Left
                { r: from.row, c: from.col + 1 },     // Right
            ];

            for (const to of neighbors) {
                if (to.r >= 0 && to.r < this.game.BOARD_ROWS && to.c >= 0 && to.c < this.game.BOARD_COLS) {
                    if (this.game.board[to.r][to.c] === ChessPiece.EMPTY) {
                        validMoves.push({ from, to: { row: to.r, col: to.c } });
                    }
                }
            }
        }

        // If no valid moves, return current evaluation
        if (validMoves.length === 0) {
            return this.evaluateBoard(ChessPiece.OTHER);
        }

        if (isMaximizing) {
            // Maximizing player (AI)
            let maxEval = -Infinity;
            for (const move of validMoves) {
                // Simulate move
                this.game.board[move.to.row][move.to.col] = currentPiece;
                this.game.board[move.from.row][move.from.col] = ChessPiece.EMPTY;

                const eval_score = this.minimax(depth - 1, alpha, beta, false);

                // Revert move
                this.game.board[move.from.row][move.from.col] = currentPiece;
                this.game.board[move.to.row][move.to.col] = ChessPiece.EMPTY;

                maxEval = Math.max(maxEval, eval_score);
                alpha = Math.max(alpha, eval_score);

                // Alpha-Beta pruning
                if (beta <= alpha) {
                    break; // Beta cutoff
                }
            }
            return maxEval;
        } else {
            // Minimizing player (Human)
            let minEval = Infinity;
            for (const move of validMoves) {
                // Simulate move
                this.game.board[move.to.row][move.to.col] = currentPiece;
                this.game.board[move.from.row][move.from.col] = ChessPiece.EMPTY;

                const eval_score = this.minimax(depth - 1, alpha, beta, true);

                // Revert move
                this.game.board[move.from.row][move.from.col] = currentPiece;
                this.game.board[move.to.row][move.to.col] = ChessPiece.EMPTY;

                minEval = Math.min(minEval, eval_score);
                beta = Math.min(beta, eval_score);

                // Alpha-Beta pruning
                if (beta <= alpha) {
                    break; // Alpha cutoff
                }
            }
            return minEval;
        }
    }

    // --- Evaluation ---

    private evaluateBoard(perspective: ChessPiece): number {
        const opponent = perspective === ChessPiece.ME ? ChessPiece.OTHER : ChessPiece.ME;

        const mySquares = this.game.countSquares(perspective);
        const myLines = this.game.countLines(perspective);
        const opSquares = this.game.countSquares(opponent);
        const opLines = this.game.countLines(opponent);

        // Weights
        const W_SQUARE = 100;
        const W_LINE = 200;
        const W_PIECE = 10;

        // Count pieces (optional, but good to have more pieces)
        const myPiecesCount = this.game.getAllPiecesOfType(perspective).length;
        const opPiecesCount = this.game.getAllPiecesOfType(opponent).length;

        let score = (mySquares * W_SQUARE + myLines * W_LINE + myPiecesCount * W_PIECE) -
            (opSquares * W_SQUARE + opLines * W_LINE + opPiecesCount * W_PIECE);

        return score;
    }
}
