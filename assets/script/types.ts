export enum ChessPiece {
    /**空*/
    EMPTY = 0,
    /**玩家*/
    ME = 1,
    /**AI*/
    OTHER = 2,
}

export enum GamePhase {
    /**放子阶段*/
    PLACING = 0,
    /**拿子阶段*/
    TAKING = 1,
    /**走子阶段 */
    MOVING = 2,
}
