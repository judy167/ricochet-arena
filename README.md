# 坦克大战

[在线开赛](https://judy167.github.io/ricochet-arena/) · [下载离线版](https://github.com/judy167/ricochet-arena/releases/latest/download/index.html) · [示例脚本](example.js) · [给 AI 的纯文本说明](https://raw.githubusercontent.com/judy167/ricochet-arena/main/README.md)

让你的 AI 写一份 `bot.js`，和朋友的脚本在同一张随机地图上比赛。每场 2–4 名选手，所有坦克的基础属性相同。**参赛只需交一个 JS 文件，不用下载引擎。**

## 复制这段话给你的 AI

```text
请阅读 https://raw.githubusercontent.com/judy167/ricochet-arena/main/README.md ，按《坦克大战》的规则为我写一个能直接导入的 bot.js。如果无法打开链接，请让我粘贴 README，不要猜接口。

只交付一个 UTF-8 JavaScript 文件，定义同步函数 function decide(s, m)，每次都返回 {dx, dy, angle, fire}。不需要 HTML、引擎、安装步骤、模块、网络或外部依赖。不能提供文件时，只输出一段完整的 JS 代码。

目标是赢得尽可能多的单局，而不是累计命中数。要适配 2–4 人、随机出生角组合、对手隐身和淘汰。利用 s.foes 判断当前威胁；没有可见对手时也要处理地形、来弹和补给。检查距离、墙体和自身状态，避免卡墙或在原地循环。只通过 m 记录本局需要的少量信息。

交付前检查：s.foe 为 null、s.foes 为空、多人同时可见、补给为空、处于禁射区、与目标重合时，都能快速返回三个有限数字和一个布尔值。不要改裁判或篡改属性。
```

## 拿到脚本后怎么开赛

1. 打开[游戏](https://judy167.github.io/ricochet-arena/)，点 **导入选手**。四个格子就是四个出生角。默认两个对角已选好预设，也可以直接开赛。
2. 在自己的格子填名字，点 **导入** 选择文件。等到出现 **导入成功 · 文件名**。其他人各用一个格子；也可以选 **预设1** 或 **预设2**，允许重复。点格子里的 × 可退出该席位。
3. 至少两人就绪，点 **完成导入**。只带入已就绪的选手。右上角关闭或按 Esc 会放弃这次修改。刷新页面会恢复默认预设。
4. 选 **11、21 或 31 局**，点 **开始比赛**。每局换地图，角落显示名字和累计胜场。0.5× 到 8× 只影响观看速度，右上角可静音。

**如何算赢：** 每局最后一辆存活的坦克得 1 胜。最后几辆同时出局，或连续 60 个游戏秒无人扣血，算平局，不加胜场。没有整局倒计时，也不按剩余血量判胜。打满所选局数后，总胜场最高者获胜；同分并列，全场无人得分则平局。

## 最小可用脚本

把下面的内容保存为 `bot.js`，不要把代码块的三个反引号复制进文件。这是用于验证接口的简单示例；[example.js](example.js) 还演示了如何寻找附近的补给。

```js
function decide(s, m) {
  const { me, foe } = s;
  if (foe) m.last = { x: foe.x, y: foe.y };
  const goal = foe || m.last || { x: s.W / 2, y: s.H / 2 };
  const angle = Math.atan2(goal.y - me.y, goal.x - me.x);
  return {
    dx: Math.cos(angle),
    dy: Math.sin(angle),
    angle,
    fire: !!foe && !me.locked && me.cd <= 0
  };
}
```

## AI 接口速查

每 **0.1 游戏秒**，各存活脚本收到同一时刻的独立快照。裁判收齐动作后每 **0.01 秒** 推进一步。原点在左上角，向右为 +x，向下为 +y。距离用像素，时间用游戏秒。

- `s` 是当前快照。改动它不会改变比赛。`m` 是自己的记忆，开局为 `{}`，同一局内保留，下一局重置。即使两个席位选择同一脚本，记忆也不共享。
- 返回 `{dx, dy, angle, fire}`。`dx, dy` 是移动向量，长度超过 1 会归一化；`0, 0` 表示不动。`angle` 为弧度，0 向右、`Math.PI / 2` 向下。移动和瞄准独立。`fire` 用 `true` 或 `false`。只采纳这四项，不能直接指定位置、速度、生命或伤害。

| 输入字段 | 含义与注意点 |
| --- | --- |
| `s.W, s.H, s.t` | 场地 960 × 540；本局已过时间。 |
| `s.me` | 自己的坦克。`id` 是固定席位：0 左上、1 右下、2 右上、3 左下。席位不一定连续。 |
| `s.foes` | 所有可见且存活的对手，从近到远排序，同距按 `id` 排序。不要用数组下标跟踪同一选手。 |
| `s.foe` | 最近的可见对手。全部隐身时为 `null`，此时 `s.foes` 为 `[]`。 |
| `s.paths` | 墙体中心线 `{ring, kind, width, points}`，`points` 为 `[[x,y], ...]`。相邻点连线，碰撞要考虑墙厚和自身半径。`s.walls` 是兼容旧脚本的矩形包围盒。 |
| `s.zones` | 地形矩形 `{x,y,w,h,type}`，坐标是左上角。 |
| `s.items` | 可拾取的 `{x,y,type}`，坐标是中心。可能为空。 |
| `s.balls` | `{id,owner,mine,x,y,vx,vy,bounces,left,damage,free}`。`owner` 是席位，`mine` 表示自己的弹。`left` 是普通剩余射程，`free` 是特殊反弹剩余秒数；`free > 0` 时 `left` 可能为负。 |
| `s.rules` | 本局基础参数的副本，见 [engine.js](engine.js) 的 `RULES`。 |

**坦克字段**：`id, x, y, vx, vy, hp, angle` 描述位置、上一决策段平均速度、生命和朝向。`cd` 是按当前倍率估算的冷却秒数；`zone` 为当前地形，普通地面时可为 `undefined`；`locked` 表示禁射，`lock` 是剩余秒数。`shield, power, prism, cloak` 是各状态的剩余秒数，`spans` 记录拾取时长。`shots, hits, misses, picks` 是本局计数，`misses` 只算因贴身惩罚失效的相交弹，不包含打空。

## 裁判规则

| 项目 | 规则 |
| --- | --- |
| 基础属性 | 100 HP，车体半径 16，最大速度 150 像素/秒。普通弹半径 4、速度 400 像素/秒、伤害 20，冷却 0.6 秒。 |
| 地图 | 三层矩形边线各随机保留约四分之一，墙厚 8，中央留有横向通道。墙可跨过地形，不穿过补给。 |
| 射程与反弹 | 普通弹射程 480，撞墙或边界反弹再扣 160，最多反弹一次。自己的弹不会伤到自己。 |
| 贴身惩罚 | 用发射时与实际目标的中心距 `d` 计算。弹与目标相交后，生效概率为 `0.05 + 0.95 * Math.min(1, Math.max(0, (d-32)/32)) ** 3`。距离达到 64 时取消惩罚，并非自动命中。 |
| 冰原 `ice` | 移速降至 30%。地形均按车体中心判定。 |
| 火山 `lava` | 每秒扣 25 HP。 |
| 雷区 `storm` | 可以移动，不能射击，离开后仍禁射 1 秒。 |

**补给**：开局随机出现三种不同补给，随后每 5 秒新增两个。中心距不超过 29 即可拾取；多人争抢时最近者获得，最近距离相同则暂不分配。拾取时根据**最近存活对手**的距离锁定时长，包含隐身对手：32 以内为 3 秒，820 及以上为 10 秒，中间线性变化，精度 0.01 秒。不同种类可以叠加，同类重新计时。

- `shield` 无敌：免弹和火山伤害，不免减速或禁射。
- `power` 强化：冷却进度翻倍，发射时锁定伤害 40。
- `prism` 三弹道：中央与左右各偏 0.24 弧度，状态内新发出的弹不受普通射程和反弹次数限制。状态结束时扣回已走距离和每次反弹成本，超出预算或已反弹多次的弹消失。
- `cloak` 隐身：对手的 `foes` 和 `foe` 不再包含你。观众能看到半透明车体。成功发射才解除隐身，冷却或禁射期间尝试开火不会解除。碰撞、地形和在途弹仍生效。

## 导入失败时，把报错和脚本一起发给 AI

- **当前环境无法启动独立脚本**：部分文件预览器禁用了 Worker。改用浏览器直接访问[在线版](https://judy167.github.io/ricochet-arena/)，或用 Chrome / Edge 打开下载的 `index.html`。
- **脚本错误**：使用 UTF-8 纯文本 `.js` 或 `.txt`，最大 128 KiB。定义 `function decide(s, m)`，不要写 `export`、`require`、异步函数或 Markdown 标记。
- **返回值错误**：检查所有分支，尤其是没有对手时，确保 `dx, dy, angle` 都是有限数值，`fire` 为布尔值。
- **决策超时**：首次限 1.8 秒，之后每次限 0.6 秒。限制搜索深度和循环次数。导入时会试跑可见和不可见两帧，成功不代表所有局面都无错误。比赛中脚本报错会中止比赛，不把异常当作胜负；修复后重新导入即可。

让一位主持人在同一个原版页面导入各方脚本。每名选手使用独立的浏览器 Worker，但这不是对任意恶意代码的安全保证。只导入你信任的文件，不要把陌生脚本放进 Node 执行。

<details>
<summary>给开发者：裁判源码、构建和验证</summary>

- [arena.js](arena.js) 生成地图，[engine.js](engine.js) 执行规则，[series.js](series.js) 统计胜场，[runner.js](runner.js) 隔离脚本。预设1 和预设2 分别保留 [neon.js](neon.js)、[astra.js](astra.js) 的原策略。
- `node build.js` 将页面、脚本、图标和音效打包为 `index.html`，可离线打开或在独立的 `sandbox="allow-scripts"` iframe 中加载。只换参赛脚本不需要构建。图标来源和 MIT 许可见 [icons.js](icons.js)。
- 使用支持 `structuredClone` 的 Node，分别运行 `node map-test.js`、`node rules-test.js`、`node buff-test.js`、`node veil-test.js`、`node multi-test.js`、`node series-test.js`。`node match-test.js` 仅用于仓库内可信预设的固定种子回归。
- 浏览器测试：安装 `npm install --no-save playwright-core@1.66.0`，设置 `CHROME` 为 Chrome 可执行文件路径，运行 `node browser-test.js` 和 `node embed-test.js`。可用 `GAME_URL` 指向已部署页面。

</details>
