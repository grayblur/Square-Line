# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a **Cocos Creator 3.8.7** game project implementing a two-player board game called "Square&Line" (方块与直线). The game is played on a 6x6 grid with three distinct phases: placing pieces, capturing opponent pieces, and moving pieces.

## Technology Stack

- **Engine**: Cocos Creator 3.8.7
- **Language**: TypeScript (ES2015)
- **Build System**: Cocos Creator's built-in build system

## Project Structure

```
Square&Line/
├── assets/                    # Game assets
│   ├── resources/            # Runtime-loadable resources
│   │   ├── imgs/            # Image assets (red.png, black.png)
│   │   └── pawn.prefab      # Chess piece prefab
│   ├── script/              # TypeScript game scripts
│    │   ├── main.ts          # Main game logic
    │   └── ai.ts            # AI opponent logic
│   └── scene.scene          # Main game scene
├── library/                  # Cocos Creator asset library (auto-generated)
├── temp/                     # Temporary build files (auto-generated)
│   └── tsconfig.cocos.json  # Generated TypeScript config
├── profiles/                 # Editor profiles
├── settings/                 # Project settings
├── .creator/                 # Creator metadata
├── package.json             # Project metadata
└── tsconfig.json            # TypeScript configuration
```

## Game Architecture

### Core Game Logic (assets/script/main.ts)

The main game component (`main` class) manages all game state and logic:

**Game Phases**:
1. **PLACING (0)**: Players alternate placing pieces on empty squares until the board is full
2. **TAKING (1)**: Players capture opponent pieces based on square/line formations
3. **MOVING (2)**: Players move pieces to adjacent squares and may capture based on new formations

**Key Game Mechanics**:
- **Board**: 6x6 grid with two piece types (ME/red and OTHER/black)
- **Square Formation**: 2x2 block of same-colored pieces → allows capturing 1 opponent piece
- **Line Formation**: 6 same-colored pieces in a row/column/diagonal → allows capturing 2 opponent pieces
- **Protection**: Pieces within their own square or line formations cannot be captured
- **Win Condition**: Game ends when one player has fewer than 4 pieces or no pieces remaining

**Important Constants**:
- `BOARD_ROWS = 6`, `BOARD_COLS = 6`
- `GRID_WIDTH = 108`, `GRID_HEIGHT = 90` (pixel spacing between grid positions)
- `DEFAULT_CAPTURE_LIMIT = 1` (default captures when no formations exist)

**State Management**:
- `board: ChessPiece[][]` - 2D array tracking piece positions
- `pawnNodes: Map<string, Node>` - Maps grid positions to visual nodes
- `gamePhase: GamePhase` - Current phase of the game
- `isPlayerTurn: boolean` - Tracks whose turn it is
- `captureLimit: number` - Number of pieces that can be captured this turn
- `aiEnabled: boolean` - Whether AI opponent is active
- `aiDifficulty: AIDifficulty` - Current AI difficulty level
- `gameAI: GameAI` - AI decision engine instance

### Input Handling

The game uses global touch input (`Input.EventType.TOUCH_START`) and converts UI coordinates to grid positions. Touch handling is phase-dependent:
- **PLACING**: Place piece at touched grid position
- **TAKING**: Capture opponent piece at touched position (if valid)
- **MOVING**: Select own piece, then move to adjacent empty square

### Resource Loading

Prefabs and assets are loaded from the `resources/` directory using Cocos Creator's resource system:
```typescript
resources.load('pawn', Prefab, callback)
```

## Development Commands

Since this is a Cocos Creator project, development is primarily done through the Cocos Creator Editor GUI. There are no npm scripts or command-line build tools configured.

**Opening the Project**:
1. Launch Cocos Creator 3.8.7
2. Open this project directory
3. The editor will load the project and generate necessary files in `temp/`

**TypeScript Compilation**:
- TypeScript is compiled automatically by Cocos Creator
- Configuration is in `tsconfig.json` (extends `temp/tsconfig.cocos.json`)
- `strict: false` is configured to allow more flexible typing

**Building the Game**:
- Use Cocos Creator's "Build" menu to build for target platforms
- Build settings are stored in `settings/v2/packages/builder.json`

## Code Conventions

### Coordinate System

- **Grid Coordinates**: `(row, col)` where row 0 is top, col 0 is left
- **World Coordinates**: Calculated from `pawnWrap.position` + grid offsets
- **UI Coordinates**: Touch positions are converted to local coordinates via `UITransform.convertToNodeSpaceAR()`

### Node Mapping

Pieces are tracked using string keys: `"${row},${col}"` in the `pawnNodes` Map.

### Piece Identification

- `ChessPiece.ME (1)` = Player/Red pieces
- `ChessPiece.OTHER (2)` = AI/Black pieces
- `ChessPiece.EMPTY (0)` = Empty squares

### Visual Representation

The pawn prefab contains a child node `red_pawn` that is shown/hidden to display red vs black pieces.

## Important Implementation Details

### Formation Detection

- **Square Detection**: Checks all 2x2 blocks using `isSquarePattern()`
- **Line Detection**: Checks horizontal, vertical, and diagonal lines of 6 pieces using `isLinePattern()`
- **Capture Calculation**: Pieces NOT in their own formations can be captured

### Movement Rules

- Pieces can move to adjacent squares (including diagonals)
- After moving, check if new formations were created
- If formations exist, player can capture opponent pieces before turn ends

### Turn Flow

1. Player performs action (place/capture/move)
2. Check for formations and calculate capture opportunities
3. If captures available, allow capturing before switching turns
4. Switch to opponent's turn
5. Check win conditions

## Debugging

The code includes extensive `console.log()` statements for debugging game state, formations, and player actions. Key logged events:
- Piece placement/removal
- Formation detection (squares and lines)
- Capture calculations
- Phase transitions
- Game end conditions

## AI System

### Architecture
The AI logic is encapsulated in the `GameAI` class (`assets/script/ai.ts`), which is instantiated by the main game controller. The AI operates as the "OTHER" player (Black pieces).

### Difficulty Levels
1. **EASY**:
   - Random moves for placement and movement
   - Random valid captures
2. **MEDIUM**:
   - Greedy strategy based on immediate board evaluation
   - Prioritizes moves that maximize own score (squares/lines) and minimize opponent score
3. **HARD**:
   - Advanced strategy (currently enhanced greedy/minimax-lite)
   - Looks ahead to find optimal moves

### Integration
The AI is integrated into the main game loop via `executeAITurn()` in `main.ts`. This method is triggered automatically when `isPlayerTurn` becomes false and `aiEnabled` is true. It handles:
- Calculating the best move using `GameAI.makeMove()`
- Executing the move (Place/Take/Move)
- Handling multi-step actions (e.g., Move then Capture)
- Adding artificial delay for natural feel

