# 坦克大战 · Ricochet Arena

[在线开赛](https://raw.githack.com/judy167/ricochet-arena/feat/battle-audio-settings/play.html) · [离线单文件](https://github.com/judy167/ricochet-arena/raw/refs/heads/feat/battle-audio-settings/index.html) · [下载含本指南的源码](https://github.com/judy167/ricochet-arena/archive/refs/heads/feat/battle-audio-settings.zip) · [English](README.en.md) · [README 纯文本](https://raw.githubusercontent.com/judy167/ricochet-arena/feat/battle-audio-settings/README.md)

**想参赛？** 让 AI 写一个 `bot.js`，交给主持人导入即可。不需要安装游戏、克隆仓库或修改网页。**想改游戏？** 直接看文末的[源码修改指南](#dev)。

## 发给 AI：写一个新选手，或改进已有脚本

把下面这段发给 AI。如果已有自己的 `.js`，一起发过去。

```text
请先读 https://raw.githubusercontent.com/judy167/ricochet-arena/feat/battle-audio-settings/README.md 。打不开就请我粘贴 README，不要猜测接口。

为《坦克大战》地形版制作一名参赛选手。如果我附了旧脚本，请先找出它对旧规则的错误假设，保留有效的策略再改；没有附件就新写。只交付一个 UTF-8 的 bot.js，不要修改裁判、网页或预设，不依赖第三方库。无法附文件时只输出一段完整的 JS。

实现同步函数 function decide(s, m)。每条分支都返回有限数字 dx、dy、angle 和布尔值 fire。首帧选择 mastery，根据 s.me.ultCd 规划充能，按 s.me.ultReady 决定是否返回 ult。优先争夺同系地形，注意异系重叠与恐慌后的重新定位。用 m 保存本局记忆。不要假设出生角固定、对手永远可见、地形是静态矩形或所有时间字段都是秒。

请自查：2–4 人、非连续席位、所有对手隐身、空补给、重叠地形、禁射、技能未就绪以及距离为零时，都能快速返回有效动作。只给我可直接导入的最终脚本。
```

## 如何开赛

1. 打开[游戏](https://raw.githack.com/judy167/ricochet-arena/feat/battle-audio-settings/play.html)，点 **导入选手**。默认有四个预设，直接开始也能看一场完整比赛。
2. 给自己的格子改名，点 **导入**，选择 `.js` 或 `.txt`。看到 **导入成功 · 文件名** 才算通过。默认用文件名去掉扩展名后的前 16 个字符作为选手名。手动填写的昵称会保留。换另一个格子不会覆盖前一个。同一预设可以重复选。**只想双人对战，就点另外两个格子里的 × 移除它们。**
3. 至少两人就绪后点 **完成导入**。只有就绪的席位参赛。关闭弹窗或按 Esc 会放弃本次修改。刷新页面会恢复预设。

主页的 **脚本库** 可以粘贴、查看、保存和删除脚本。手动保存的草稿在参赛导入时校验。通过校验的文件会自动入库，即使取消选手配置也会保留。在任一选手位点 **已存脚本** 即可复用。同名同内容只存一份，修改后保存会自动编号。脚本仅保存在当前浏览器的当前站点，清除站点数据会删除脚本，请保留原文件。
4. 选择 **11 / 21 / 31 / 51 局**，点 **开始比赛**。顶部中央显示局数、地图和元素强化，右上角依次为倍速（0.5×–8×）、暂停、规则说明和设置。每次打开游戏时背景音乐默认静音，音效为 50%。点击设置里的音符可开启音乐，初始音量为 50%。设置面板可分别调节背景音乐和音效，点击音符或喇叭可分别静音或恢复，打开面板时比赛继续。空格暂停或继续，F 切换全屏。浏览器不允许全屏时使用紧凑布局。
5. 比赛中点场地下方的 **重新开始** 可清空战绩、从第一局重赛。点 **停止** 返回赛前设置，保留当前选手。点右上角 ⓘ 可在中文和英语之间切换，浏览器会记住选择。

**复测**：裁判种子留空则随机。比较新旧脚本时，在两次开赛前填同一段文字，例如 `crystal`，保持席位、其他脚本、版本和局数不变。输入内容与局号共同决定每局地图，比赛画面隐藏种子编号。脚本若依赖 `Math.random()` 或现实时间，比赛结果仍可能不同。

**计分**：每局最后存活者得 1 胜。全部出局，或连续 60 游戏秒没有一次物理步让场上总 HP 减少，记平局，不加分。打满规定局数，胜场最多者夺冠；榜首同分时仅并列者继续加赛，直到出现唯一冠军。加赛平局会继续，完全不交战的脚本可能导致反复加赛。

## 最小可导入示例

复制代码本身，保存为 `bot.js`，文件里不要带 Markdown 的反引号。这个示例用于验证接入，并不处理绕墙。也可从 [example.js](example.js) 开始改。

```js
function decide(s, m) {
  const { me, foe } = s;
  if (foe) m.last = { x: foe.x, y: foe.y };
  const goal = foe || m.last || { x: s.W / 2, y: s.H / 2 };
  const x = goal.x - me.x, y = goal.y - me.y;
  const d = Math.hypot(x, y);
  return {
    dx: x / Math.max(1, d),
    dy: y / Math.max(1, d),
    angle: d ? Math.atan2(y, x) : me.angle,
    fire: !!foe && !me.locked && me.cd <= 0,
    mastery: "ice",
    ult: me.ultReady
  };
}
```

## 脚本接口：`decide(s, m)`

每 **0.1 游戏秒**，裁判向每名存活选手发送同一时刻的独立快照 `s`，收齐动作后按 **0.01 秒** 的物理步推进。`m` 是本局自己的记忆，开局为 `{}`；新一局重置。即使导入同一文件，各席位也不共享记忆。修改 `s` 不会改变裁判状态。

| 返回字段 | 类型 | 约定 |
| --- | --- | --- |
| `dx`, `dy` | 必填，有限数字 | 移动向量；长度大于 1 会归一化。`0, 0` 停止。 |
| `angle` | 必填，有限数字 | 弧度。0 向右，`Math.PI / 2` 向下。移动方向和朝向独立。 |
| `fire` | 必填，布尔值 | 请求开火；冷却或禁射时不会成功。 |
| `mastery` | 可选，字符串 | **第一帧**选 `lava`、`ice` 或 `storm`，随后锁定。首帧不选则按种子与席位自动分配。 |
| `ult` | 可选，布尔值 | 请求释放对应元素技能。先看 `s.me.ultReady`，不是看 `cd`。 |

不能指定自己的 HP、伤害、位置或移动上限。不要用 `async`、`import`、`export`、`require`、网络或 DOM。入口必须是独立脚本里的同步函数。

### 快照里有什么

| 字段 | 读取方式 |
| --- | --- |
| `s.W`, `s.H`, `s.t` | 场地 960 × 540，左上角为原点，右为 +x，下为 +y；`t` 为本局游戏秒数。 |
| `s.me` | 自己。`id` 是选手席位，不是出生角或数组下标。每局轮转顺序、随机分配出生角并加位置偏移。 |
| `s.foes`, `s.foe` | 可见且存活的对手按距离升序排列，同距按 `id` 排序。`foe` 是首位或 `null`。列表可能为空；用 `id` 跟踪，不能把列表下标当身份。 |
| `s.paths`, `s.walls` | 直线、L 和 T 形墙由多个线段组成。`paths` 每段有 `points: [[x1,y1],[x2,y2]]`、`width`、`shape`；`walls` 为各段的矩形包围盒。 |
| `s.zones` | 当前全部地形，包括临时地形。`type` 为 `lava/ice/storm`；`poly` 是轮廓点数组，`x,y,w,h` 仅为包围盒。`growing` 标识扩张地形，`boosted` 标识强化。`s.zoneShadows` 是兼容用空数组。 |
| `s.items` | 补给 `{x,y,type,ttl,dropped}`，`ttl` 为剩余秒数；可能为空。 |
| `s.balls` | 每颗弹有 `id, owner, mine, x, y, vx, vy, radius, damage, elements, left, bounces, maxBounces`。`left` 是剩余射程，不是秒。`free` 在本版恒为 0。 |
| `s.iceShards` | 兼容旧脚本，固定返回空数组。 |
| `s.ballLightnings` | 雷系技能的球状闪电，独立于 `s.balls`，含 `x,y,owner,ttl`。 |
| `s.rules`, `s.escalation`, `s.dmgScale` | 基础规则副本、已发生的强化次数、当前伤害倍率。`rules` 不包含所有地图修正。 |

**坦克状态**（`me` 和每个可见对手）：

- `x,y,vx,vy,hp,angle,heading`：位置、速度、生命、朝向和车体方向。`cd` 为当前冷却估计秒数；`locked` 表示禁射，`lock` 只是一部分限制，判断时优先用 `locked`。
- `zones` 是车体接触的所有地形类型，`zone` 只取第一种，空地上可能为 `undefined`。不要混淆 `s.me.zones` 的字符串数组和 `s.zones` 的几何对象数组。
- `mastery`、`ultStacks`、`ultReady`、`ultFire`、`ultStorm`、`iceArmorHp`：精通、技能资源、就绪状态、火雷技能剩余秒数及冰甲余量，`iceArmorMax` 为本次施放的冰甲上限。首帧 `mastery` 可以为 `null`。
- `ultCd` 是大招剩余冷却秒数，`panic` 是恐慌剩余秒数。两者都是只读快照。恐慌时 `locked === true`、`ultReady === false`；仍须按时返回合法动作，不要用循环等待。
- `debuffs` 的键为 `burn, frost, shock, slow, freeze, paralyze, panic`，各有 `stacks, timer, max`。`ammo` 和 `ammoCd` 的键为 `fire, ice, lightning`。**地图、精通、状态、弹药的名字不同**，见下表。
- `shield, power, prism, cloak, haste, ricochet, vamp` 为剩余秒数，`shieldHp` 是护盾余量，`spans` 是拾取时长。`shots, hits, misses, picks` 是本局统计。

> **单位陷阱**：`debuffs.*.timer`、`debuffs.*.max` 和临时地形的 `ttl/maxTtl` 是物理步数，要除以 100 才是秒。`s.t`、`s.me.ultCd`、`s.me.panic`、`ammo.*`、`ammoCd.*`、补给与球状闪电的 `ttl` 已经是秒。不要全部除以 100。

## 地形版规则与旧脚本迁移

| 地形 / `mastery` | 层数 `debuffs` | 弹药 `ammo` | 地形效果与技能 |
| --- | --- | --- | --- |
| `lava` | `burn` | `fire` | 灼烧；火系技能强化 10 秒，每第三次开火产生一枚 1.75 倍伤害的火爆弹，溅射半径 100 像素，范围内其他非火系对手承受等额伤害。 |
| `ice` | `frost` | `ice` | 非冰精通移速降至 10%，冰精通不减速；冰系技能按施放时的生命值生成冰甲，上限 100 点，每 3 秒恢复初始冰甲的 10%，最多回到初始值。冰甲期间麻痹时长最多为常规值的 40%。冰弹冻结概率为 6%，易冻地图为 10%。 |
| `storm` | `shock` | `lightning` | 感电、禁射。雷弹连锁每跳最多 210 像素，连锁强化地图为 300 像素。雷系技能生成 3 个持续 10 秒的球状闪电。 |

- **地形会长大**：三块主地形从固定中心向外扩张，车体半径接触轮廓就算进入。不同元素可叠加，临时地形另有时限。每 10 秒，持续伤害和元素弹的附加伤害倍率乘 1.5，最多提升四次。并非所有伤害一起乘。
- **同系免疫**：火精通免灼烧、恐慌和火爆弹附加伤害与溅射；雷精通免雷区禁射、感电、麻痹、连锁和球状闪电伤害；冰精通免冰面减速、霜蚀、减速、敌方冰弹的冻结。主地形和临时地形都适用。命中仍结算普通弹的基础伤害及其他元素，重叠区也只免自己的那一系。
- **同系双速叠层**：入场后 0.1 秒获得首层，此后每 0.5 秒 1 层；异系分别为 0.2 秒、1 秒。离开后再进入重计首次延迟。同一元素的重叠区域不会重复计数。为兼容旧脚本，同系层数仍在 `debuffs` 对应键里，属于无害充能，画面用绿色数字边框区分。敌方同系命中不会给你送层。
- **弹药和大招共享层数**：每局开场只有普通子弹，三系弹药、负面状态和充能层数全部清零。每系最多 6 层，达到 3 层且弹药冷却结束可升级；开火会消耗激活弹药对应的层数。三系合计满 6 层才能释放大招，每次消耗 6 层，优先扣同系。**三系冷却均为 20 秒**，从释放瞬间按游戏时间计算。还要满足当前技能结束、冰甲及冰封已结束、未恐慌等条件，以 `ultReady` 为准。血条下方的细线显示冷却进度，就绪时变为亮色。
- **冰封**在冰甲破裂时立即生效，挡下破盾一击的溢出伤害。接下来 3 秒内坦克固定在原地，不能移动、转向、开火或释放大招，免疫所有伤害和新增负面状态。已有状态和冷却继续计时。脚本可读 `iceStasis` 获取剩余秒数，归零后恢复正常。普通冰弹造成的冻结没有无敌效果。
- **雷球连线**在施放后第 2、4、6、8、10 秒瞬间连接同一组的三颗球。车体碰到任意一条边就受到一次 52 点伤害，雷精通免疫。连线和雷球自身的追击攻击独立结算。
- **球状闪电**由裁判引擎托管。脚本只能通过 `ult` 请求施放，无法指定雷球位置、方向、速度或目标。每次生成的三颗雷球两两间距至少 400 像素，随机游走速度为每秒 42 像素。进入 108 像素内会自动追踪生命最低的可受影响对手，各自放电间隔 1.5 秒，追击速度为每秒 48.3 像素，失去目标后恢复游走速度。
- **灼烧与恐慌**：连续灼烧每满 1 游戏秒独立判定一次，概率 10%，不随层数增加。触发后持续 3 秒，不能叠加、不能刷新。裁判接管移动和朝向、强制逃窜，拒绝射击和大招请求；脚本不能取消。若结束后仍在灼烧，重新累计 1 秒再判定。橙色倒计时环表示恐慌。
- **基础属性**：200 HP，车体半径 16，基础速度 150 像素/秒。普通弹半径 4、速度 400、伤害 20、冷却 0.6 秒、射程 480。普通反弹一次额外扣 150 射程，默认最多反弹一次。贴身时有命中惩罚；元素和补给会改变实际数值，优先读快照。墙厚 8。
- **补给**：每 5 秒尝试补充增益，每 10 秒尝试补充血包，受场上数量和位置限制。中心距不超过 29 可拾取；最近者优先，最近距离相同暂不分配。`medkit` 恢复最多 40 HP，`shield` 吸收最多 65 点伤害，不是无敌。`power` 强化，`prism` 三弹道，`haste` 加速，`ricochet` 增加反弹，`vamp` 吸血。普通增益按拾取时最近存活对手的距离持续 3.5–8 秒；`cloak` 再乘 0.72。隐身者不出现在对手列表里，成功开火或单次实际掉血至少 0.5 时解除隐身。

## 导入失败怎么改

| 现象 | 先检查 |
| --- | --- |
| 脚本错误或文件为空 | 请使用非空的 UTF-8 纯文本脚本。游戏不设文件大小上限，实际可用大小取决于浏览器和设备内存。移除 Markdown 标记、模块语法和解释文字。 |
| 导入时提示返回值错误 | 每条分支都必须返回动作。尤其检查第二帧：导入先试跑对手可见的局面，再试跑 `foe === null` 的局面。避免除零、`NaN`、`Infinity`。 |
| 决策超时 | 首次限 1.8 秒，之后每次限 0.6 秒。限制循环与搜索深度。导入成功仅代表试跑通过，不保证整场无异常。 |
| 当前环境无法启动独立脚本 | 文件预览器可能禁用了 Worker。用 Chrome / Edge 打开在线版或下载的 `index.html`。 |

脚本运行时报错会中止比赛，不按错误判胜负。修好后重新导入。由同一位主持人在原版页面加载双方脚本；独立 Worker 不是任意恶意代码的完整安全沙箱，只导入可信脚本，不要把陌生脚本放进 Node 执行。

<a id="dev"></a>
## 源码修改指南：让 AI 改游戏本体

只有你明确要修改游戏规则、界面或内置预设时，才用下面这段。普通参赛不需要这一步。

```text
请在 https://github.com/judy167/ricochet-arena 的本地副本上修改：[在这里写具体需求]。
先读 README 的源码修改指南，核对对应源文件。不要直接编辑生成的 index.html，不要顺带改其他选手策略。保留现有 decide(s,m) 对旧脚本的兼容性。改规则时同步更新快照、文档和测试。运行 node build.js，执行受影响的测试，并交付修改过的源码、生成的 index.html、实测结果和未验证项。不要擅自发布。
```

| 想改什么 | 从这里开始 | 还要检查 |
| --- | --- | --- |
| 自己的参赛脚本 | 复制 [example.js](example.js) 为 `bot.js`，或修改自己的旧脚本 | 直接导入，不用构建。 |
| 四个内置预设 | [突击](rush.js)、[弹射](sniper.js)、[刺客](phantom.js)、[守卫](guardian.js) | 新增或改名时同时看 [app.js](app.js) 的 `PRESETS` 和 [build.js](build.js) 的 `sources`。旧 `neon.js`、`astra.js` 不参与本版构建。 |
| 地图、墙、出生点、扩张 | [arena.js](arena.js) 的 `arena`、`generateZones`、`growthProfile`、`expandZone` | [engine.js](engine.js) 负责接触和状态判定；只改贴图不会改碰撞。 |
| 属性、技能、裁判与脚本接口 | [engine.js](engine.js) 的 `RULES`、`game`、`snap`、`view`、`action` | 新增返回字段还要改 [runner.js](runner.js) 的 Worker 消息；新增输入字段要在快照中提供。 |
| 导入、赛制、种子与胜负 | [app.js](app.js) 的 `choose`、`randomMap`、`nextRound`、`result`；[series.js](series.js) | 局数按钮在 [template.html](template.html)，合法局数还要改 `series.js`。 |
| 界面、动画、图标、材质 | [template.html](template.html)、[draw.js](draw.js)、[icons.js](icons.js)、[surfaces.js](surfaces.js) | 地形透明度在 `surfaceColors`。`materials/` 已含 WebP，只有重做纹理才需用 Python + NumPy、SciPy、Pillow 运行 [materials.py](materials.py)。图标许可见 `icons.js`。 |
| 音效和两首地图配乐 | [sound.js](sound.js)、[music.js](music.js) | 检查暂停、恢复、音量、静音以及切换地图。 |

### 构建与验收

在仓库根目录运行。配乐《破晓行军》（152 BPM）和《追光疾驰》（164 BPM）均不使用鼓组，按地图切换，回到同一曲目时续播。音频文件已在 `audio/` 中，可选用 Python、NumPy、SciPy 与 SoundFile 运行 `python audio/render.py` 重新生成。构建不需要 npm 依赖。`node build.js` 同时生成两个入口。离线版 `index.html` 内嵌全部资源，可以单独保存。在线版 `play.html` 先启动游戏，再加载贴图，开启音乐后按需播放当前曲目。部署在线版时保留同目录的 `materials/` 和 `audio/`。浏览器测试需要 Chrome；如果不在默认位置，设置 `CHROME` 环境变量为浏览器可执行文件路径。

```sh
node build.js
node terrain-test.js
node mastery-test.js
node storm-test.js
node element-test.js
node preset-test.js
node preset-test.js --series
npm install --no-save --package-lock=false playwright-core@1.66.0
node controls-test.js
node match-ui-test.js
node mix-test.js
node bot-import-test.js
node library-test.js
```

- `terrain-test.js`：500 个种子、地形间距与扩张、叠加、冰甲和伤害倍率。
- `element-test.js` 验证初始普通弹、地形充能、冰甲回复、破盾冰封与无敌时长和多组雷球连线。
- `storm-test.js` 验证雷球间距、游走与追击速度、锁定和脚本隔离。
- `mastery-test.js`：同系免疫、混合伤害、临时地形、双速叠层、冷却边界、恐慌判定和强制移动。
- `preset-test.js`：四个内置预设的决策检查。加 `--series` 会跑固定种子轮换席位并检查复现；`zone` 统计踩同系地形的决策帧数，不是秒数。只运行仓库内可信预设。
- `mix-test.js`：用 Chrome 采样两首音乐和密集音效的输出电平，再检查满音量混合峰值。
- `controls-test.js`：材质、窄屏、全屏、暂停、设置面板、双路音量、两首曲目与完整系列赛。
- `library-test.js` 检查脚本库的保存、刷新复用、同名处理、删除和存储不可用时的导入。
- `bot-import-test.js`：从本 README 提取示例并实际导入，检查无效文件恢复、独立席位、隐身、技能、固定种子和加赛。设置 `GAME_URL` 可对部署后的页面复测。
- 包内还保留旧版 `map/rules/buff/veil/multi/series/match/browser/embed-test.js` 等历史测试。它们包含固定出生角、100 HP、旧预设或旧结算假设，**不作为本版验收标准**。迁移时请逐项对照规则，不要为了让旧断言通过而改回旧玩法。
