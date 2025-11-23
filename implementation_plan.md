# AI Opponent System Implementation

为 Square&Line 游戏添加 AI 对弈功能,支持三个难度级别:简单、中等、困难。

## User Review Required

> [!IMPORTANT]
> AI 逻辑将写入新文件 `assets/script/ai.ts`,不会修改现有的双人对战逻辑。需要在 [main.ts](file:///e:/Users/cc_vv/Square&Line/assets/script/main.ts) 中添加 AI 模式开关和 AI 回合调用。

> [!NOTE]
> **AI 难度设计**:
> - **简单**: 优先形成方块/直线,防守对手的阵型（基础策略）
> - **中等**: 使用评分系统,考虑进攻、防守、位置价值等多个因素
> - **困难**: 在中等基础上,使用 minimax 思想评估未来 5 步,选择最优策略

## Proposed Changes

### AI Logic Module

#### [NEW] [ai.ts](file:///e:/Users/cc_vv/Square&Line/assets/script/ai.ts)

创建新的 AI 逻辑文件,包含:

**核心类和枚举**:
- `AIDifficulty` 枚举: `EASY`, `MEDIUM`, `HARD`
- `GameAI` 类: 主要 AI 决策引擎

**AI 决策方法**:
- `makeMove()`: 根据游戏阶段和难度返回 AI 的下一步行动
- `decidePlacing()`: 放子阶段的决策
- `decideTaking()`: 拿子阶段的决策
- `decideMoving()`: 走子阶段的决策

**简单难度 (EASY)**:
- 放子: 优先完成自己的方块/直线,其次阻止对手
- 拿子: 优先吃掉对手关键位置的棋子
- 走子: 优先移动形成方块/直线,其次破坏对手阵型

**中等难度 (MEDIUM)**:
- 使用评分系统评估每个位置
- 考虑因素:
  - 形成方块/直线的价值 (+高分)
  - 阻止对手形成阵型 (+中分)
  - 棋盘中心位置 (+小分)
  - 保护自己的棋子 (+中分)
- 基于当前局面选择最优行动

**困难难度 (HARD)**:
- 在中等难度基础上增强
- 使用 minimax 算法评估未来 5 步
- 模拟双方最优对弈,选择长期最优策略
- 包含剪枝优化以提高性能

**辅助方法**:
- `evaluatePosition()`: 评估棋盘位置价值
- `findBestPlacement()`: 找到最佳放子位置
- `findBestCapture()`: 找到最佳吃子目标
- `findBestMove()`: 找到最佳移动
- `canFormSquare()`: 检查是否能形成方块
- `canFormLine()`: 检查是否能形成直线
- `countPotentialPatterns()`: 计算潜在阵型数量
- `minimax()`: minimax 算法实现（困难难度专用）
- `alphaBetaPruning()`: Alpha-Beta 剪枝优化（困难难度专用）

---

### Game Controller Integration

#### [MODIFY] [main.ts](file:///e:/Users/cc_vv/Square&Line/assets/script/main.ts)

在主游戏逻辑中集成 AI:

**新增属性**:
- `aiEnabled: boolean`: 是否启用 AI 模式
- `aiDifficulty: AIDifficulty`: AI 难度级别
- `gameAI: GameAI`: AI 实例

**修改方法**:
- [start()](file:///e:/Users/cc_vv/Square&Line/assets/script/main.ts#87-93): 初始化 AI 实例
- [handlePlacingPhase()](file:///e:/Users/cc_vv/Square&Line/assets/script/main.ts#186-215): 在对手回合时调用 AI
- [handleTakingPhase()](file:///e:/Users/cc_vv/Square&Line/assets/script/main.ts#216-286): 在对手回合时调用 AI
- [handleMovingPhase()](file:///e:/Users/cc_vv/Square&Line/assets/script/main.ts#287-345): 在对手回合时调用 AI

**新增方法**:
- `executeAITurn()`: 执行 AI 的回合
- `setAIDifficulty()`: 设置 AI 难度
- `enableAI()`: 启用/禁用 AI 模式

**AI 回合流程**:
1. 检查 `isPlayerTurn` 和 `aiEnabled`
2. 如果是 AI 回合,调用 `executeAITurn()`
3. 添加延迟 (0.5-1秒) 使 AI 行动更自然
4. 执行 AI 决策的动作
5. 继续正常的游戏流程

---

### Documentation

#### [MODIFY] [CLAUDE.md](file:///e:/Users/cc_vv/Square&Line/CLAUDE.md)

更新项目文档:

**新增章节**:
- **AI System**: 描述 AI 架构和难度级别
- **AI Decision Making**: 说明各难度的决策逻辑
- **AI Integration**: 说明如何在 main.ts 中使用 AI

**更新章节**:
- **Project Structure**: 添加 `ai.ts` 文件说明
- **Game Architecture**: 添加 AI 模式说明

## Verification Plan

### Manual Verification

由于这是 Cocos Creator 项目,需要在编辑器中手动测试:

1. **在 Cocos Creator 3.8.7 中打开项目**
2. **测试简单难度 AI**:
   - 在 main.ts 的 [start()](file:///e:/Users/cc_vv/Square&Line/assets/script/main.ts#87-93) 方法中设置: `this.aiEnabled = true; this.aiDifficulty = AIDifficulty.EASY;`
   - 运行游戏,观察 AI 是否随机下棋
   - 验证三个阶段 (放子、拿子、走子) AI 都能正常运行
3. **测试中等难度 AI**:
   - 修改为 `AIDifficulty.MEDIUM`
   - 观察 AI 是否有策略性 (优先形成方块/直线)
4. **测试困难难度 AI**:
   - 修改为 `AIDifficulty.HARD`
   - 观察 AI 是否表现出高级策略
5. **测试双人模式**:
   - 设置 `this.aiEnabled = false`
   - 验证原有的双人对战功能不受影响

### Code Review Checklist

- [ ] AI 逻辑独立在 `ai.ts` 文件中
- [ ] 不破坏现有的双人对战功能
- [ ] 三个难度级别都能正常工作
- [ ] AI 决策有适当的延迟,体验自然
- [ ] 代码注释清晰,易于理解和维护
- [ ] CLAUDE.md 文档已同步更新
