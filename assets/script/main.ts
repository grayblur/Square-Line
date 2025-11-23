import { _decorator, Component, Node, Prefab, resources, input, Input, EventTouch, Vec3, instantiate, UITransform, tween, Label } from 'cc';
import { ChessPiece, GamePhase } from './types';
import { GameAI, AIDifficulty } from './ai';
const { ccclass, property } = _decorator;

@ccclass('main')
export class main extends Component {
    /**棋盘行数*/
    readonly BOARD_ROWS = 6;
    /**棋盘列数*/
    readonly BOARD_COLS = 6;

    /**无方块直线时的默认删除限制*/
    readonly DEFAULT_CAPTURE_LIMIT = 1;

    /**棋盘 6x6*/
    board: ChessPiece[][] = [];

    /**棋盘格子横向距离*/
    readonly GRID_WIDTH = 108;
    /**棋盘格子纵向距离*/
    readonly GRID_HEIGHT = 90;

    /**所有棋子的基准节点*/
    @property(Node)
    pawnWrap: Node = null;

    /**提示框节点*/
    @property(Node)
    tipsNode: Node = null;

    /**棋子预制体*/
    pawnPrefab: Prefab = null;

    /**当前是否为玩家回合*/
    isPlayerTurn: boolean = true;

    /**游戏阶段*/
    gamePhase: GamePhase = GamePhase.PLACING;

    /**记录所有棋子节点的位置*/
    pawnNodes: Map<string, Node> = new Map();

    /**当前可以拿掉的棋子组合*/
    captureablePawns: { squares: Array<{ row: number, col: number }>, lines: Array<{ row: number, col: number }> } = { squares: [], lines: [] };

    /**当前回合可以删除的棋子数量限制*/
    captureLimit: number = 0;

    /**玩家是否已执行过拿子操作*/
    playerHasCaptureTurn: boolean = false;

    /**对方是否已执行过拿子操作*/
    otherHasCaptureTurn: boolean = false;

    /**玩家可拿对方的棋子个数*/
    playerCanCaptureCount: number = 0;

    /**对方可拿我方的棋子个数*/
    otherCanCaptureCount: number = 0;

    /**走子阶段选中的棋子位置*/
    selectedPawnPos: { row: number; col: number } | null = null;

    /**走子阶段剩余可拿的棋子个数*/
    moveCaptureCounted: number = 0;

    /**是否允许重新开始游戏*/
    allowRestart: boolean = false;

    /**AI是否启用*/
    @property
    aiEnabled: boolean = true;

    /**AI难度*/
    @property({ type: AIDifficulty })
    aiDifficulty: AIDifficulty = AIDifficulty.EASY;

    /**AI实例*/
    gameAI: GameAI = null;

    start() {
        this.initBoard();
        this.loadPawnPrefab();
        this.setupInputListener();

        this.gameAI = new GameAI(this, this.aiDifficulty);
        console.log('Game started, pawnWrap:', this.pawnWrap);

        // 显示初始游戏提示
        if (this.tipsNode) {
            const label = this.tipsNode.getComponent(Label);
            if (label) {
                label.string = '红子先放，黑子后放';
            }
            this.tipsNode.active = true;
        }
    }

    /**设置输入监听*/
    setupInputListener() {
        if (!this.pawnWrap) {
            console.error('pawnWrap is not set, cannot setup input listener');
            return;
        }

        // 使用全局输入监听
        input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
        console.log('Global input listener setup complete');
    }

    /**触摸开始处理*/
    onTouchStart(event: EventTouch) {
        const touchPos = event.getUILocation();
        console.log('Touch at UI position:', touchPos);

        if (!this.pawnWrap) {
            console.error('pawnWrap is not set');
            return;
        }

        // 获取pawnWrap的UITransform
        const pawnWrapTransform = this.pawnWrap.getComponent(UITransform);
        if (!pawnWrapTransform) {
            console.error('pawnWrap has no UITransform');
            return;
        }

        // 将UI坐标转换为pawnWrap的本地坐标
        const localPos = pawnWrapTransform.convertToNodeSpaceAR(new Vec3(touchPos.x, touchPos.y, 0));
        console.log('Local position:', localPos);

        // 计算点击的格子坐标
        const gridPos = this.getGridPosition(localPos);
        console.log('Grid position:', gridPos);

        if (this.gamePhase === GamePhase.PLACING) {
            // 放子阶段
            this.handlePlacingPhase(gridPos);
        } else if (this.gamePhase === GamePhase.TAKING) {
            // 拿子阶段
            this.handleTakingPhase(gridPos);
        } else if (this.gamePhase === GamePhase.MOVING) {
            // 走子阶段
            // 检查是否游戏已结束，允许重新开始
            if (this.allowRestart) {
                console.log('Restarting game...');
                this.restartGame();
            } else {
                this.handleMovingPhase(gridPos);
            }
        }
    }

    /**重新开始游戏*/
    restartGame() {
        console.log('Game restarting...');

        // 清空棋盘数据
        this.board = [];
        this.initBoard();

        // 清空棋子节点
        for (const node of this.pawnNodes.values()) {
            node.destroy();
        }
        this.pawnNodes.clear();

        // 重置游戏状态
        this.gamePhase = GamePhase.PLACING;
        this.isPlayerTurn = true;
        this.selectedPawnPos = null;
        this.moveCaptureCounted = 0;
        this.allowRestart = false;
        this.playerHasCaptureTurn = false;
        this.otherHasCaptureTurn = false;
        this.playerCanCaptureCount = 0;
        this.otherCanCaptureCount = 0;

        // 显示放子阶段提示
        if (this.tipsNode) {
            const label = this.tipsNode.getComponent(Label);
            if (label) {
                label.string = '红子先放，黑子后放';
            }
            this.tipsNode.active = true;
        }

        console.log('Game restarted, ready to place pieces');
    }

    /**处理放子阶段*/
    handlePlacingPhase(gridPos: { row: number; col: number } | null, bypassTurnCheck: boolean = false) {
        // 只允许玩家在自己的回合进行操作
        if (!bypassTurnCheck && !this.isPlayerTurn && this.aiEnabled) {
            console.log('Not player turn, ignoring input');
            return;
        }

        if (gridPos && gridPos.row >= 0 && gridPos.row < this.BOARD_ROWS && gridPos.col >= 0 && gridPos.col < this.BOARD_COLS) {
            // 检查该位置是否为空
            if (this.board[gridPos.row][gridPos.col] === ChessPiece.EMPTY) {
                // 根据当前是否为玩家回合判断棋子颜色
                const piece = this.isPlayerTurn ? ChessPiece.ME : ChessPiece.OTHER;
                const isRed = this.isPlayerTurn;  // 玩家方为红色
                this.placePawn(gridPos.row, gridPos.col, piece, isRed);

                // 检查是否棋盘已放满
                if (this.isBoardFull()) {
                    console.log('Board is full, switching to taking phase');
                    this.gamePhase = GamePhase.TAKING;
                    // 后手方先拿（isPlayerTurn = false 表示对方先拿）
                    this.isPlayerTurn = false;
                    // 检查可拿子的组合并显示提示
                    this.checkCaptureable();

                    // 如果开启了AI，且轮到AI拿子（isPlayerTurn = false）
                    if (this.aiEnabled) {
                        this.scheduleOnce(() => {
                            this.executeAITurn();
                        }, 0.5);
                    }
                } else {
                    // 切换回合
                    this.isPlayerTurn = !this.isPlayerTurn;

                    // 如果轮到AI回合
                    if (!this.isPlayerTurn && this.aiEnabled) {
                        this.scheduleOnce(() => {
                            this.executeAITurn();
                        }, 0.5);
                    }
                }
            } else {
                console.log('Position already occupied:', this.board[gridPos.row][gridPos.col]);
            }
        } else {
            console.log('Click outside board range:', gridPos);
        }
    }

    /**处理拿子阶段*/
    handleTakingPhase(gridPos: { row: number; col: number } | null, bypassTurnCheck: boolean = false) {
        // 只允许玩家在自己的回合进行操作
        if (!bypassTurnCheck && !this.isPlayerTurn && this.aiEnabled) {
            console.log('Not player turn, ignoring input');
            return;
        }

        if (!gridPos) return;

        console.log('Taking phase - clicked at:', gridPos);

        // 检查是否还有删除次数
        if (this.captureLimit <= 0) {
            console.log('No more pieces can be captured this turn');
            // 切换到对方
            this.isPlayerTurn = !this.isPlayerTurn;
            this.checkCaptureable();
            return;
        }

        // 检查点击位置是否有棋子
        const targetPiece = this.board[gridPos.row][gridPos.col];
        if (targetPiece === ChessPiece.EMPTY) {
            console.log('No piece at this position');
            return;
        }

        // 如果是玩家回合，只能删除对方(OTHER)的棋子；否则只能删除我方(ME)的棋子
        const myPiece = this.isPlayerTurn ? ChessPiece.ME : ChessPiece.OTHER;
        const opponentPiece = myPiece === ChessPiece.ME ? ChessPiece.OTHER : ChessPiece.ME;

        if (targetPiece !== opponentPiece) {
            console.log(`Can only capture opponent pieces (${opponentPiece}), clicked piece is ${targetPiece}`);
            return;
        }

        // 检查对方的棋子是否可以被删除（即是否在对方自己的方块或直线中）
        const captureable = this.findCaptureable(myPiece);
        const canCapture = captureable.squares.some(pos => pos.row === gridPos.row && pos.col === gridPos.col);

        console.log(`Target piece at (${gridPos.row},${gridPos.col}) - can capture: ${canCapture}`);

        // 只能删除可以被拿掉的棋子
        if (!canCapture) {
            console.log('Cannot capture this piece, it is protected by a square or line');
            return;
        }

        // 删除棋子
        this.removePawn(gridPos.row, gridPos.col);
        this.captureLimit--;

        // 同时减少对应方的可拿棋子个数
        if (this.isPlayerTurn) {
            this.playerCanCaptureCount--;
        } else {
            this.otherCanCaptureCount--;
        }

        console.log(`Piece captured! Remaining captures: ${this.captureLimit}, Player can capture: ${this.playerCanCaptureCount}, Other can capture: ${this.otherCanCaptureCount}`);

        // 检查是否还有删除次数
        if (this.captureLimit <= 0) {
            console.log('All captures used, marking turn as complete');
            // 标记当前方已执行过拿子操作
            if (this.isPlayerTurn) {
                this.playerHasCaptureTurn = true;
            } else {
                this.otherHasCaptureTurn = true;
            }
            // 切换到对方
            this.isPlayerTurn = !this.isPlayerTurn;
            this.checkCaptureable();

            // 如果轮到AI回合
            if (!this.isPlayerTurn && this.aiEnabled) {
                this.scheduleOnce(() => {
                    this.executeAITurn();
                }, 0.5);
            }
        }
    }

    /**处理走子阶段*/
    handleMovingPhase(gridPos: { row: number; col: number } | null, bypassTurnCheck: boolean = false) {
        // 只允许玩家在自己的回合进行操作，除非是bypassTurnCheck
        if (!bypassTurnCheck && !this.isPlayerTurn && this.aiEnabled) {
            console.log('Not player turn, ignoring input');
            return;
        }

        if (!gridPos) return;

        console.log('Moving phase - clicked at:', gridPos);

        // 如果还有拿子机会，优先处理拿子
        if (this.moveCaptureCounted > 0) {
            this.handleMoveCapture(gridPos);
            return;
        }

        // 检查点击位置是否有棋子
        const targetPiece = this.board[gridPos.row][gridPos.col];

        // 如果没有选中棋子
        if (this.selectedPawnPos === null) {
            // 检查是否点击了自己的棋子
            const myPiece = this.isPlayerTurn ? ChessPiece.ME : ChessPiece.OTHER;

            if (targetPiece === myPiece) {
                // 选中这个棋子
                this.selectedPawnPos = gridPos;
                this.showMovingTipsSelected(gridPos);
                console.log(`Selected piece at ${gridPos.row},${gridPos.col}`);
            } else {
                console.log('Can only move your own pieces');
            }
            return;
        }

        // 如果已经选中了一个棋子
        // 检查目标位置是否是相邻的空位
        if (!this.isAdjacentEmpty(this.selectedPawnPos, gridPos)) {
            console.log('Can only move to adjacent empty positions');
            this.selectedPawnPos = null;
            return;
        }

        // 移动棋子
        this.movePawn(this.selectedPawnPos, gridPos);

        // 检查移动后是否形成方块或直线
        this.moveCaptureCounted = this.checkMoveFormation(gridPos);
        console.log(`After move, can capture: ${this.moveCaptureCounted}`);

        // 清除选中状态
        this.selectedPawnPos = null;

        // 如果有可拿的棋子，显示拿子提示
        if (this.moveCaptureCounted > 0) {
            this.showMoveCaptureTips();
        } else {
            // 否则轮到对方
            this.isPlayerTurn = !this.isPlayerTurn;
            this.checkGameEnd();

            // 如果轮到AI回合
            if (!this.isPlayerTurn && this.aiEnabled && this.gamePhase === GamePhase.MOVING) {
                this.scheduleOnce(() => {
                    this.executeAITurn();
                }, 0.5);
            }
        }
    }

    /**检查是否为相邻空位*/
    isAdjacentEmpty(from: { row: number; col: number }, to: { row: number; col: number }): boolean {
        // 检查是否相邻（横纵坐标各相差1）
        const rowDiff = Math.abs(from.row - to.row);
        const colDiff = Math.abs(from.col - to.col);

        // 相邻包括4方向和8方向（对角线）
        if ((rowDiff === 1 && colDiff === 0) || (rowDiff === 0 && colDiff === 1) ||
            (rowDiff === 1 && colDiff === 1)) {

            // 检查目标位置是否为空
            return this.board[to.row][to.col] === ChessPiece.EMPTY;
        }

        return false;
    }

    /**移动棋子*/
    movePawn(from: { row: number; col: number }, to: { row: number; col: number }) {
        const piece = this.board[from.row][from.col];
        this.board[to.row][to.col] = piece;
        this.board[from.row][from.col] = ChessPiece.EMPTY;

        // 更新节点映射
        const fromKey = `${from.row},${from.col}`;
        const toKey = `${to.row},${to.col}`;

        const pawnNode = this.pawnNodes.get(fromKey);
        if (pawnNode) {
            // 更新棋子的显示位置（使用绝对坐标）
            const posX = this.pawnWrap.position.x + to.col * this.GRID_WIDTH;
            const posY = this.pawnWrap.position.y - to.row * this.GRID_HEIGHT;

            pawnNode.setPosition(posX, posY, 0);

            this.pawnNodes.delete(fromKey);
            this.pawnNodes.set(toKey, pawnNode);
        }

        console.log(`Pawn moved from (${from.row},${from.col}) to (${to.row},${to.col})`);
    }

    /**检查移动后是否形成方块或直线，返回可拿的棋子个数*/
    checkMoveFormation(pos: { row: number; col: number }): number {
        const myPiece = this.isPlayerTurn ? ChessPiece.ME : ChessPiece.OTHER;
        const opponentPiece = myPiece === ChessPiece.ME ? ChessPiece.OTHER : ChessPiece.ME;

        let captureCount = 0;

        // 检查是否形成了方块
        const squareCount = this.countSquaresAroundPosition(pos, myPiece);
        captureCount += squareCount * 1;

        // 检查是否形成了直线
        const lineCount = this.countLinesAroundPosition(pos, myPiece);
        captureCount += lineCount * 2;

        return captureCount;
    }

    /**计算指定位置周围形成的方块个数*/
    countSquaresAroundPosition(pos: { row: number; col: number }, piece: ChessPiece): number {
        let count = 0;
        const counted = new Set<string>();

        // 检查包含该位置的所有2x2方块（该位置可能在方块的4个位置中的任何一个）
        for (let dr = 0; dr <= 1; dr++) {
            for (let dc = 0; dc <= 1; dc++) {
                const row = pos.row - dr;
                const col = pos.col - dc;

                // 检查方块的有效范围
                if (row >= 0 && row + 1 < this.BOARD_ROWS && col >= 0 && col + 1 < this.BOARD_COLS) {
                    if (this.isSquarePattern(row, col, piece)) {
                        const key = `${row},${col}`;
                        if (!counted.has(key)) {
                            counted.add(key);
                            count++;
                            console.log(`Found square pattern at (${row},${col})`);
                        }
                    }
                }
            }
        }

        return count;
    }

    /**计算指定位置周围形成的直线个数*/
    countLinesAroundPosition(pos: { row: number; col: number }, piece: ChessPiece): number {
        let count = 0;

        // 检查横线
        if (this.checkLineContainsPosition(pos, 0, 1, piece)) {
            count++;
        }

        // 检查竖线
        if (this.checkLineContainsPosition(pos, 1, 0, piece)) {
            count++;
        }

        // 检查斜线 /
        if (this.checkLineContainsPosition(pos, 1, -1, piece)) {
            count++;
        }

        // 检查斜线 \
        if (this.checkLineContainsPosition(pos, 1, 1, piece)) {
            count++;
        }

        return count;
    }

    /**检查指定方向的直线是否包含该位置*/
    checkLineContainsPosition(pos: { row: number; col: number }, rowStep: number, colStep: number, piece: ChessPiece): boolean {
        // 尝试找到包含该位置的6棋子直线
        // 向前遍历所有可能的起点
        for (let offset = -5; offset <= 0; offset++) {
            const startRow = pos.row + offset * rowStep;
            const startCol = pos.col + offset * colStep;

            // 检查起点是否在有效范围内
            if (startRow < 0 || startCol < 0 || startRow >= this.BOARD_ROWS || startCol >= this.BOARD_COLS) {
                continue;
            }

            // 检查结束点是否在有效范围内
            const endRow = startRow + 5 * rowStep;
            const endCol = startCol + 5 * colStep;

            if (endRow < 0 || endRow >= this.BOARD_ROWS || endCol < 0 || endCol >= this.BOARD_COLS) {
                continue;
            }

            if (this.isLinePattern(startRow, startCol, rowStep, colStep, piece)) {
                console.log(`Found line pattern containing (${pos.row},${pos.col}) with direction (${rowStep},${colStep})`);
                return true;
            }
        }

        return false;
    }

    /**处理走子后的拿子操作*/
    handleMoveCapture(gridPos: { row: number; col: number }) {
        const targetPiece = this.board[gridPos.row][gridPos.col];
        const myPiece = this.isPlayerTurn ? ChessPiece.ME : ChessPiece.OTHER;
        const opponentPiece = myPiece === ChessPiece.ME ? ChessPiece.OTHER : ChessPiece.ME;

        if (targetPiece !== opponentPiece) {
            console.log('Can only capture opponent pieces');
            return;
        }

        // 检查对方的棋子是否可以被删除
        const captureable = this.findCaptureable(myPiece);
        const canCapture = captureable.squares.some(pos => pos.row === gridPos.row && pos.col === gridPos.col);

        if (!canCapture) {
            console.log('Cannot capture this piece, it is protected');
            return;
        }

        // 删除棋子
        this.removePawn(gridPos.row, gridPos.col);
        this.moveCaptureCounted--;

        console.log(`Piece captured! Remaining captures: ${this.moveCaptureCounted}`);

        // 如果没有更多拿子机会，轮到对方
        if (this.moveCaptureCounted <= 0) {
            this.isPlayerTurn = !this.isPlayerTurn;
            this.checkGameEnd();

            // 如果轮到AI回合
            if (!this.isPlayerTurn && this.aiEnabled && this.gamePhase === GamePhase.MOVING) {
                this.scheduleOnce(() => {
                    this.executeAITurn();
                }, 0.5);
            }
        }
    }

    /**显示选中棋子的提示*/
    showMovingTipsSelected(pos: { row: number; col: number }) {
        const tipText = this.isPlayerTurn ?
            `红子已选中，请选择移动位置` :
            `黑子已选中，请选择移动位置`;

        console.log(`=== ${tipText} ===`);

        if (this.tipsNode) {
            const label = this.tipsNode.getComponent(Label);
            if (label) {
                label.string = tipText;
            }
            this.tipsNode.active = true;
        }
    }

    /**显示走子后可拿子的提示*/
    showMoveCaptureTips() {
        const tipText = this.isPlayerTurn ?
            `红子可删除黑子 (可删除${this.moveCaptureCounted}个)` :
            `黑子可删除红子 (可删除${this.moveCaptureCounted}个)`;

        console.log(`=== ${tipText} ===`);

        if (this.tipsNode) {
            const label = this.tipsNode.getComponent(Label);
            if (label) {
                label.string = tipText;
            }
            this.tipsNode.active = true;
        }
    }

    /**检查游戏是否结束*/
    checkGameEnd() {
        const playerPieces = this.getAllPiecesOfType(ChessPiece.ME);
        const otherPieces = this.getAllPiecesOfType(ChessPiece.OTHER);

        console.log(`Player pieces: ${playerPieces.length}, Other pieces: ${otherPieces.length}`);

        // 检查游戏结束条件：一方没有棋子或少于4个棋子
        if (playerPieces.length === 0 || otherPieces.length === 0 ||
            playerPieces.length < 4 || otherPieces.length < 4) {

            let resultText = '';
            if (playerPieces.length === 0) {
                resultText = '黑子胜利！红子已全部被拿掉\n(点击任意位置重新开始)';
            } else if (otherPieces.length === 0) {
                resultText = '红子胜利！黑子已全部被拿掉\n(点击任意位置重新开始)';
            } else if (playerPieces.length < 4) {
                resultText = '黑子胜利！红子少于4个\n(点击任意位置重新开始)';
            } else {
                resultText = '红子胜利！黑子少于4个\n(点击任意位置重新开始)';
            }

            console.log(`Game Over! ${resultText}`);

            if (this.tipsNode) {
                const label = this.tipsNode.getComponent(Label);
                if (label) {
                    label.string = resultText;
                }
                this.tipsNode.active = true;
            }

            // 设置游戏结束状态，准备重新开始
            this.gamePhase = GamePhase.MOVING; // 用一个特殊值标记游戏已结束
            this.isPlayerTurn = true; // 重置为玩家先手

            // 1秒后允许重新开始
            this.scheduleOnce(() => {
                this.allowRestart = true;
            }, 1);
        } else {
            // 游戏继续，显示当前走子玩家提示
            this.showMovingTips();
        }
    }

    /**显示走子提示*/
    showMovingTips() {
        const tipText = this.isPlayerTurn ?
            `红子走棋` :
            `黑子走棋`;

        console.log(`=== ${tipText} ===`);

        if (this.tipsNode) {
            const label = this.tipsNode.getComponent(Label);
            if (label) {
                label.string = tipText;
                console.log('Tips text set to:', tipText);
            }
            this.tipsNode.active = true;
        }
    }

    /**获取对方可拿的棋子*/
    getOtherCaptureable() {
        const myPiece = this.isPlayerTurn ? ChessPiece.ME : ChessPiece.OTHER;
        const opponent = myPiece === ChessPiece.ME ? ChessPiece.OTHER : ChessPiece.ME;
        return this.findCaptureable(opponent);
    }

    /**获取指定类型的所有棋子位置*/
    getAllPiecesOfType(piece: ChessPiece): Array<{ row: number, col: number }> {
        const result: Array<{ row: number, col: number }> = [];
        for (let row = 0; row < this.BOARD_ROWS; row++) {
            for (let col = 0; col < this.BOARD_COLS; col++) {
                if (this.board[row][col] === piece) {
                    result.push({ row, col });
                }
            }
        }
        return result;
    }

    /**删除棋子*/
    removePawn(row: number, col: number) {
        const key = `${row},${col}`;
        const pawnNode = this.pawnNodes.get(key);

        if (!pawnNode) {
            console.error(`Pawn at ${row},${col} not found`);
            return;
        }

        // 播放删除动画
        this.playRemoveAnimation(pawnNode);

        // 更新棋盘数据
        this.board[row][col] = ChessPiece.EMPTY;
        this.pawnNodes.delete(key);

        console.log(`Pawn removed at row: ${row}, col: ${col}`);
    }

    /**播放删除动画*/
    playRemoveAnimation(pawnNode: Node) {
        // 方案1：缩放到消失
        tween(pawnNode)
            .to(0.3, { scale: new Vec3(0, 0, 1) })
            .call(() => {
                pawnNode.destroy();
            })
            .start();
    }

    /**检查棋盘是否已放满*/
    isBoardFull(): boolean {
        for (let row = 0; row < this.BOARD_ROWS; row++) {
            for (let col = 0; col < this.BOARD_COLS; col++) {
                if (this.board[row][col] === ChessPiece.EMPTY) {
                    return false;
                }
            }
        }
        return true;
    }

    /**检查可拿掉的棋子*/
    checkCaptureable() {
        // 检查我方能拿掉的对方棋子
        const myCaptureable = this.findCaptureable(ChessPiece.ME);
        console.log('My side can capture pieces:', myCaptureable.squares.length);

        // 检查对方能拿掉的我方棋子
        const otherCaptureable = this.findCaptureable(ChessPiece.OTHER);
        console.log('Other side can capture pieces:', otherCaptureable.squares.length);

        // 计算双方自己拥有的方块和直线的个数
        const playerSquareCount = this.countSquares(ChessPiece.ME);
        const playerLineCount = this.countLines(ChessPiece.ME);
        const otherSquareCount = this.countSquares(ChessPiece.OTHER);
        const otherLineCount = this.countLines(ChessPiece.OTHER);

        console.log(`Player has ${playerSquareCount} squares, ${playerLineCount} lines`);
        console.log(`Other has ${otherSquareCount} squares, ${otherLineCount} lines`);

        // 判断双方是否都有可拿的棋子（成方或成线）
        const playerHasPattern = playerSquareCount > 0 || playerLineCount > 0;
        const otherHasPattern = otherSquareCount > 0 || otherLineCount > 0;

        console.log(`Player has pattern: ${playerHasPattern}, Other has pattern: ${otherHasPattern}`);

        // 计算玩家能拿对方的棋子个数
        // = 玩家自己有多少个方块 × 1 + 玩家自己有多少条直线 × 2
        this.playerCanCaptureCount = playerHasPattern ?
            (playerSquareCount * 1 + playerLineCount * 2) :
            this.DEFAULT_CAPTURE_LIMIT;

        // 计算对方能拿玩家的棋子个数
        // = 对方自己有多少个方块 × 1 + 对方自己有多少条直线 × 2
        this.otherCanCaptureCount = otherHasPattern ?
            (otherSquareCount * 1 + otherLineCount * 2) :
            this.DEFAULT_CAPTURE_LIMIT;

        console.log(`Player can capture: ${this.playerCanCaptureCount}, Other can capture: ${this.otherCanCaptureCount}`);

        // 如果一方有可拿的棋子而另一方没有，两方都加1次拿子机会
        if (playerHasPattern !== otherHasPattern) {
            console.log('One side has pattern but the other does not, adding 1 extra capture count for both');
            this.playerCanCaptureCount++;
            this.otherCanCaptureCount++;
        }

        console.log(`After balance - Player can capture: ${this.playerCanCaptureCount}, Other can capture: ${this.otherCanCaptureCount}`);

        // 根据当前回合设置拿子限制
        if (this.isPlayerTurn) {
            this.captureLimit = this.playerCanCaptureCount;
        } else {
            this.captureLimit = this.otherCanCaptureCount;
        }

        console.log(`Current player (${this.isPlayerTurn ? 'player' : 'other'}) delete limit: ${this.captureLimit}`);

        // 检查两方是否都已执行过拿子操作
        if (this.playerHasCaptureTurn && this.otherHasCaptureTurn) {
            console.log('Both players have completed their capture turns, switching to moving phase');
            this.gamePhase = GamePhase.MOVING;
            this.isPlayerTurn = true;  // 先手方先走
            this.showMovingTips();
            return;
        }

        // 检查当前玩家是否能拿取对方的棋子
        const currentPlayerCaptureable = this.isPlayerTurn ? myCaptureable : otherCaptureable;

        if (currentPlayerCaptureable.squares.length === 0) {
            console.log(`Current player (${this.isPlayerTurn ? 'player' : 'other'}) cannot capture any pieces, skipping turn`);

            // 标记当前方已执行过拿子操作（即使没有实际拿子）
            if (this.isPlayerTurn) {
                this.playerHasCaptureTurn = true;
            } else {
                this.otherHasCaptureTurn = true;
            }

            // 切换到对方
            this.isPlayerTurn = !this.isPlayerTurn;

            // 检查是否两方都已执行过拿子操作
            if (this.playerHasCaptureTurn && this.otherHasCaptureTurn) {
                console.log('Both players have completed their capture turns, switching to moving phase');
                this.gamePhase = GamePhase.MOVING;
                this.isPlayerTurn = true;  // 先手方先走
                this.showMovingTips();
                return;
            }

            // 重新检查可拿子情况（为新的当前玩家）
            this.checkCaptureable();
            return;
        }

        // 显示当前应该谁删除的提示
        this.showTakingTips();
    }

    /**显示删除提示*/
    showTakingTips() {
        const tipText = this.isPlayerTurn ?
            `红子删除黑子 (可删除${this.captureLimit}个)` :
            `黑子删除红子 (可删除${this.captureLimit}个)`;

        console.log(`=== ${tipText} ===`);
        console.log('tipsNode:', this.tipsNode);
        console.log('isPlayerTurn:', this.isPlayerTurn);

        if (this.tipsNode) {
            const label = this.tipsNode.getComponent(Label);
            if (label) {
                label.string = tipText;
                console.log('Tips text set to:', tipText);
            } else {
                console.warn('Label component not found on tipsNode');
            }
            this.tipsNode.active = true;
        } else {
            console.warn('tipsNode is not assigned');
        }
    }

    /**找出指定方可以拿掉对方的棋子*/
    findCaptureable(myPiece: ChessPiece): { squares: Array<{ row: number, col: number }>, lines: Array<{ row: number, col: number }> } {
        const opponent = myPiece === ChessPiece.ME ? ChessPiece.OTHER : ChessPiece.ME;
        const result = { squares: [], lines: [] };

        // 首先找出对方在自己的方块中的棋子（受保护的棋子）
        const protectedInSquares = [];

        // 查找所有对方方块中的棋子
        for (let row = 0; row < this.BOARD_ROWS - 1; row++) {
            for (let col = 0; col < this.BOARD_COLS - 1; col++) {
                if (this.isSquarePattern(row, col, opponent)) {
                    // 记录这个方块内对方的棋子位置
                    for (let r = row; r < row + 2; r++) {
                        for (let c = col; c < col + 2; c++) {
                            if (this.board[r][c] === opponent) {
                                protectedInSquares.push({ row: r, col: c });
                            }
                        }
                    }
                }
            }
        }

        // 查找所有对方直线中的棋子
        const protectedInLines = this.findLinePatterns(opponent);

        // 现在找出对方**不在**自己的方块或直线中的棋子（可以被拿掉的棋子）
        for (let row = 0; row < this.BOARD_ROWS; row++) {
            for (let col = 0; col < this.BOARD_COLS; col++) {
                if (this.board[row][col] === opponent) {
                    // 检查这个棋子是否在受保护的位置
                    const inSquares = protectedInSquares.some(pos => pos.row === row && pos.col === col);
                    const inLines = protectedInLines.some(pos => pos.row === row && pos.col === col);

                    // 如果不在受保护的位置，就可以被拿掉
                    if (!inSquares && !inLines) {
                        // 分别记录在方块和直线中的棋子还是不在的棋子
                        // 这里统一放在 squares 中，因为它们都不受保护
                        result.squares.push({ row, col });
                    }
                }
            }
        }

        return result;
    }

    /**计算指定方有多少个2x2方块*/
    countSquares(piece: ChessPiece): number {
        let count = 0;
        for (let row = 0; row < this.BOARD_ROWS - 1; row++) {
            for (let col = 0; col < this.BOARD_COLS - 1; col++) {
                if (this.isSquarePattern(row, col, piece)) {
                    count++;
                }
            }
        }
        return count;
    }

    /**计算指定方有多少条6棋子直线*/
    countLines(piece: ChessPiece): number {
        const linePositions = this.findLinePatterns(piece);
        if (linePositions.length === 0) {
            return 0;
        }

        // 计算有多少条不同的直线
        const lines = new Set<string>();

        // 检查横线
        for (let row = 0; row < this.BOARD_ROWS; row++) {
            for (let col = 0; col <= 0; col++) {
                if (this.isLinePattern(row, col, 0, 1, piece)) {
                    lines.add(`horizontal-${row}`);
                }
            }
        }

        // 检查竖线
        for (let col = 0; col < this.BOARD_COLS; col++) {
            for (let row = 0; row <= 0; row++) {
                if (this.isLinePattern(row, col, 1, 0, piece)) {
                    lines.add(`vertical-${col}`);
                }
            }
        }

        // 检查斜线
        for (let row = 0; row <= 0; row++) {
            for (let col = 0; col <= 0; col++) {
                if (this.isLinePattern(row, col, 1, 1, piece)) {
                    lines.add(`diagonal-1`);
                }
            }
        }

        for (let row = this.BOARD_ROWS - 1; row >= this.BOARD_ROWS - 1; row--) {
            for (let col = 0; col <= 0; col++) {
                if (this.isLinePattern(row, col, -1, 1, piece)) {
                    lines.add(`diagonal-2`);
                }
            }
        }

        return lines.size;
    }

    /**计算指定方在自己方块中的棋子个数*/
    countPiecesInSquares(piece: ChessPiece): number {
        let count = 0;
        for (let row = 0; row < this.BOARD_ROWS - 1; row++) {
            for (let col = 0; col < this.BOARD_COLS - 1; col++) {
                if (this.isSquarePattern(row, col, piece)) {
                    // 计算这个方块内该颜色的棋子个数
                    for (let r = row; r < row + 2; r++) {
                        for (let c = col; c < col + 2; c++) {
                            if (this.board[r][c] === piece) {
                                count++;
                            }
                        }
                    }
                }
            }
        }
        return count;
    }

    /**计算指定方在自己直线中的棋子个数*/
    countPiecesInLines(piece: ChessPiece): number {
        const linePositions = this.findLinePatterns(piece);
        // 计算直线中该颜色的棋子个数
        const uniquePositions = new Set(linePositions.map(p => `${p.row},${p.col}`));
        return uniquePositions.size;
    }

    /**检查2x2方块是否由指定颜色的棋子组成*/
    isSquarePattern(row: number, col: number, piece: ChessPiece): boolean {
        if (row + 1 >= this.BOARD_ROWS || col + 1 >= this.BOARD_COLS) return false;

        return this.board[row][col] === piece &&
            this.board[row][col + 1] === piece &&
            this.board[row + 1][col] === piece &&
            this.board[row + 1][col + 1] === piece;
    }

    /**查找所有可形成直线的位置（6个相同棋子成一条线）*/
    findLinePatterns(piece: ChessPiece): Array<{ row: number, col: number }> {
        const result: Array<{ row: number, col: number }> = [];

        // 检查所有可能的6个棋子的连线
        // 横线：同一行的6个棋子
        for (let row = 0; row < this.BOARD_ROWS; row++) {
            for (let col = 0; col <= 0; col++) {  // 只有一种方式放6个棋子在横线上
                if (this.isLinePattern(row, col, 0, 1, piece)) {
                    for (let c = col; c < col + 6; c++) {
                        if (c >= 0 && c < this.BOARD_COLS) {
                            result.push({ row, col: c });
                        }
                    }
                }
            }
        }

        // 竖线：同一列的6个棋子
        for (let col = 0; col < this.BOARD_COLS; col++) {
            for (let row = 0; row <= 0; row++) {
                if (this.isLinePattern(row, col, 1, 0, piece)) {
                    for (let r = row; r < row + 6; r++) {
                        if (r >= 0 && r < this.BOARD_ROWS) {
                            result.push({ row: r, col });
                        }
                    }
                }
            }
        }

        // 斜线（只穿过棋盘中点）
        // 主对角线：从左上到右下
        if (this.isLinePattern(0, 0, 1, 1, piece)) {
            for (let i = 0; i < 6; i++) {
                if (i < this.BOARD_ROWS && i < this.BOARD_COLS) {
                    result.push({ row: i, col: i });
                }
            }
        }

        // 副对角线：从右上到左下
        if (this.isLinePattern(0, 5, 1, -1, piece)) {
            for (let i = 0; i < 6; i++) {
                if (i < this.BOARD_ROWS && (5 - i) >= 0) {
                    result.push({ row: i, col: 5 - i });
                }
            }
        }

        return result;
    }

    /**检查是否有6个相同棋子成一条线*/
    isLinePattern(startRow: number, startCol: number, rowStep: number, colStep: number, piece: ChessPiece): boolean {
        for (let i = 0; i < 6; i++) {
            const r = startRow + i * rowStep;
            const c = startCol + i * colStep;

            if (r < 0 || r >= this.BOARD_ROWS || c < 0 || c >= this.BOARD_COLS) {
                return false;
            }

            if (this.board[r][c] !== piece) {
                return false;
            }
        }
        return true;
    }

    /**根据触摸位置获取格子坐标*/
    getGridPosition(localPos: Vec3): { row: number; col: number } | null {
        console.log('Local position:', localPos);
        console.log('Grid width:', this.GRID_WIDTH, 'Grid height:', this.GRID_HEIGHT);

        // 计算格子索引 (本地坐标已经是相对于pawnWrap的)
        // col: 横向，正值向右
        // row: 纵向，需要考虑UI坐标系统的方向
        const col = Math.round(localPos.x / this.GRID_WIDTH);
        const row = Math.round(-localPos.y / this.GRID_HEIGHT);  // 取反Y轴

        console.log('Calculated - col:', col, 'row:', row);

        return { row, col };
    }

    /**在棋盘上摆放棋子*/
    placePawn(row: number, col: number, piece: ChessPiece, isRed: boolean) {
        if (!this.pawnPrefab) {
            console.error('Pawn prefab is not loaded');
            return;
        }

        // 更新棋盘数据
        this.board[row][col] = piece;

        // 创建棋子实例
        const pawnNode = instantiate(this.pawnPrefab) as Node;

        // 计算棋子位置
        const posX = this.pawnWrap.position.x + col * this.GRID_WIDTH;
        const posY = this.pawnWrap.position.y - row * this.GRID_HEIGHT;

        pawnNode.setPosition(posX, posY, 0);

        // 控制red_pawn的显隐
        const redPawn = pawnNode.getChildByName('red_pawn');
        if (redPawn) {
            redPawn.active = isRed;
            console.log(`red_pawn visibility set to: ${isRed}`);
        } else {
            console.warn('red_pawn child node not found');
        }

        // 添加到场景
        this.pawnWrap.parent.addChild(pawnNode);

        // 记录棋子节点
        const key = `${row},${col}`;
        this.pawnNodes.set(key, pawnNode);

        console.log(`Pawn placed at row: ${row}, col: ${col}, isRed: ${isRed}`);
    }

    /**加载棋子预制体*/
    loadPawnPrefab() {
        resources.load('pawn', Prefab, (err, prefab) => {
            if (err) {
                console.error('Failed to load pawn prefab:', err);
                return;
            }
            this.pawnPrefab = prefab;
            console.log('Pawn prefab loaded successfully');
        });
    }

    /**初始化棋盘*/
    initBoard() {
        this.board = Array(this.BOARD_ROWS).fill(null).map(() => Array(this.BOARD_COLS).fill(ChessPiece.EMPTY));
    }

    /**执行AI回合*/
    executeAITurn() {
        if (this.isPlayerTurn || !this.aiEnabled) {
            console.log('AI Turn skipped: isPlayerTurn=', this.isPlayerTurn, 'aiEnabled=', this.aiEnabled);
            return;
        }

        console.log('=== AI Turn executing === gamePhase:', this.gamePhase, 'isPlayerTurn:', this.isPlayerTurn);
        const move = this.gameAI.makeMove();

        if (!move) {
            console.log('AI cannot make a move');
            return;
        }

        console.log('AI decided move:', move, 'phase:', this.gamePhase);

        if (this.gamePhase === GamePhase.PLACING) {
            const pos = move as { row: number, col: number };
            this.handlePlacingPhase(pos, true);  // bypassTurnCheck = true
        } else if (this.gamePhase === GamePhase.TAKING) {
            const pos = move as { row: number, col: number };
            if (!pos || pos.row === -1 || pos.col === -1) {
                console.log('AI cannot capture any pieces, ending AI turn');
                // 标记AI已执行过拿子操作
                this.otherHasCaptureTurn = true;
                // 切换到玩家回合
                this.isPlayerTurn = true;
                this.checkCaptureable();
                return;
            }
            this.handleTakingPhase(pos, true);  // bypassTurnCheck = true

            // 如果还需要继续拿子（captureLimit > 0），继续执行
            if (this.captureLimit > 0 && !this.isPlayerTurn) {
                this.scheduleOnce(() => {
                    this.executeAITurn();
                }, 0.5);
            }
        } else if (this.gamePhase === GamePhase.MOVING) {
            // 特殊处理：如果是拿子阶段
            if (this.moveCaptureCounted > 0) {
                const capturePos = move as { row: number, col: number };
                if (!capturePos || capturePos.row === -1 || capturePos.col === -1) {
                    console.log('AI cannot capture any pieces in moving phase, ending AI turn');
                    // 拿子完成，轮到对方
                    this.isPlayerTurn = !this.isPlayerTurn;
                    this.checkGameEnd();

                    // 如果轮到AI（在拿子阶段对方也是AI的情况），触发AI
                    if (!this.isPlayerTurn && this.aiEnabled && this.gamePhase === GamePhase.MOVING) {
                        this.scheduleOnce(() => {
                            this.executeAITurn();
                        }, 0.5);
                    }
                    return;
                }
                this.handleMoveCapture(capturePos);
                // 检查是否还需要继续拿子
                if (this.moveCaptureCounted > 0) {
                    // 检查是否还有可拿的棋子
                    const myPiece = ChessPiece.OTHER; // AI是OTHER
                    const captureable = this.findCaptureable(myPiece);

                    if (captureable.squares.length === 0) {
                        console.log('AI has capture count but no capturable pieces, ending AI turn');
                        // 强制结束拿子阶段，轮到对方
                        this.moveCaptureCounted = 0;
                        this.isPlayerTurn = !this.isPlayerTurn;
                        this.checkGameEnd();

                        // 如果轮到AI（在拿子阶段对方也是AI的情况），触发AI
                        if (!this.isPlayerTurn && this.aiEnabled && this.gamePhase === GamePhase.MOVING) {
                            this.scheduleOnce(() => {
                                this.executeAITurn();
                            }, 0.5);
                        }
                        return;
                    }

                    this.scheduleOnce(() => {
                        this.executeAITurn();
                    }, 0.5);
                } else {
                    // 拿子完成，轮到对方
                    this.isPlayerTurn = !this.isPlayerTurn;
                    this.checkGameEnd();

                    // 如果轮到AI（在拿子阶段对方也是AI的情况），触发AI
                    if (!this.isPlayerTurn && this.aiEnabled && this.gamePhase === GamePhase.MOVING) {
                        this.scheduleOnce(() => {
                            this.executeAITurn();
                        }, 0.5);
                    }
                }
                return;
            }

            // 正常移动阶段
            const moveAction = move as { from: { row: number, col: number }, to: { row: number, col: number } };

            // 检查移动对象的有效性
            if (!moveAction || !moveAction.from || !moveAction.to) {
                console.log('Invalid move action from AI:', moveAction);
                // 移动失败，给AI一次重试机会
                this.scheduleOnce(() => {
                    this.executeAITurn();
                }, 0.5);
                return;
            }

            // 1. 先选择棋子
            const myPiece = this.isPlayerTurn ? ChessPiece.ME : ChessPiece.OTHER;
            const targetPiece = this.board[moveAction.from.row][moveAction.from.col];

            console.log(`AI trying to select piece at ${moveAction.from.row},${moveAction.from.col}`);
            console.log(`myPiece: ${myPiece}, targetPiece: ${targetPiece}, isPlayerTurn: ${this.isPlayerTurn}`);

            if (targetPiece === myPiece) {
                this.selectedPawnPos = moveAction.from;
                console.log(`AI selected piece at ${moveAction.from.row},${moveAction.from.col}`);

                // 2. 移动棋子（延迟执行）
                this.scheduleOnce(() => {
                    if (this.selectedPawnPos &&
                        this.selectedPawnPos.row === moveAction.from.row &&
                        this.selectedPawnPos.col === moveAction.from.col) {

                        // 检查目标位置是否为相邻空位
                        if (this.isAdjacentEmpty(this.selectedPawnPos, moveAction.to)) {
                            this.movePawn(this.selectedPawnPos, moveAction.to);

                            // 检查移动后是否形成方块或直线
                            this.moveCaptureCounted = this.checkMoveFormation(moveAction.to);
                            console.log(`AI moved piece, can capture: ${this.moveCaptureCounted}`);

                            // 清除选中状态
                            this.selectedPawnPos = null;

                            // 如果有可拿的棋子，继续拿子
                            if (this.moveCaptureCounted > 0) {
                                this.scheduleOnce(() => {
                                    this.executeAITurn();
                                }, 0.5);
                            } else {
                                // 否则轮到对方
                                console.log('AI move completed, switching turn. isPlayerTurn was:', this.isPlayerTurn);
                                this.isPlayerTurn = !this.isPlayerTurn;
                                console.log('AI move completed, isPlayerTurn now:', this.isPlayerTurn);
                                this.checkGameEnd();
                            }
                        } else {
                            console.log('AI move failed: not adjacent or not empty');
                            this.selectedPawnPos = null;
                            // 如果移动失败，给AI一次重试机会
                            this.scheduleOnce(() => {
                                this.executeAITurn();
                            }, 0.5);
                        }
                    }
                }, 0.5);
            } else {
                console.log('AI failed to select own piece');
                // 如果选择失败，给AI一次重试机会
                this.scheduleOnce(() => {
                    this.executeAITurn();
                }, 0.5);
            }
        }
    }

    update(deltaTime: number) {

    }

}


