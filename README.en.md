# Tank Battle · Ricochet Arena

[Play online](https://raw.githack.com/judy167/ricochet-arena/main/play.html) · [Offline single file](https://github.com/judy167/ricochet-arena/raw/refs/heads/main/index.html) · [Download the source with this guide](https://github.com/judy167/ricochet-arena/archive/refs/heads/main.zip) · [中文说明 / Chinese README](README.md)

English version of [README.md](README.md). The game interface itself is bilingual too: open the rules panel (the ⓘ button in the header) and pick **English** or **中文** at the top — the choice is remembered in the browser.

**Want to compete?** Have an AI write a `bot.js` and give it to the host to import. You do not need to install the game, clone the repository or edit the web page. **Want to change the game?** Go straight to the [source guide](#dev) at the end.

## Send this to an AI: write a new contestant, or improve an existing script

Paste the block below into an AI. If you already have a `.js` of your own, send that too.

```text
Please read https://raw.githubusercontent.com/judy167/ricochet-arena/main/README.en.md first. If you cannot open it, ask me to paste the README — do not guess the interface.

Write a contestant for Tank Battle (Terrain Edition). If I attached an old script, first find where it assumes the old rules, keep the strategies that still work and then change it; if there is no attachment, write it from scratch. Deliver exactly one UTF-8 bot.js, do not modify the referee, the web page or the presets, and do not depend on third-party libraries. If you cannot attach a file, output one complete block of JS.

Implement the synchronous function decide(s, m). Every branch must return finite numbers dx, dy, angle and a boolean fire. Pick mastery on the first frame, plan charging around s.me.ultCd, and decide whether to return ult using s.me.ultReady. Contest terrain of your own element first, watch out for overlapping foreign terrain and for re-positioning after panic. Use m to remember things within the round. Do not assume the spawn corner is fixed, that opponents are always visible, that terrain is a static rectangle, or that every time field is in seconds.

Check yourself: with 2–4 players, non-adjacent seats, every opponent cloaked, empty pickups, overlapping terrain, firing disabled, abilities not ready, or distance zero, it must still return a valid action quickly. Give me only the final script, ready to import.
```

## How to start a match

1. Open the [game](https://raw.githack.com/judy167/ricochet-arena/main/play.html) and click **Import bots**. Four presets are loaded by default, so you can also just start and watch a full match.
2. Click **Import** and choose a `.js` or `.txt` file. Once validation succeeds, the name defaults to the first 16 characters of the file name without its extension. Custom names are preserved. For a duel, remove the other two bots with ×.
3. With at least two contestants ready, click **Done**. Only ready seats take part. Closing the dialog or pressing Esc discards your edits, and reloading the page restores the presets.

Open **Script library** on the home screen to paste, view, save or delete scripts. Drafts are validated when picked for a match. Valid file imports are saved automatically even if you cancel the roster. Choose **Saved scripts** on any seat to reuse one. Identical copies with the same name are skipped. Changed copies get a numbered name. Scripts stay in this browser on this site. Keep your original files because clearing site data deletes the library.
4. Choose **11 / 21 / 31 / 51 games** and click **Start match**. Space pauses or resumes and F toggles fullscreen. In Settings you can adjust the music and sound effects separately without pausing. Music starts muted and effects start at 50%.
5. **Restart** resets the score and starts a new series with the same settings. **Stop** returns to setup and keeps your bots. These controls sit below the arena.

**Live / Replay tracks**: the **Live / Replay** switch before a match selects how that series is computed. Live is the default; neither track changes the game rules.

- **Live** keeps the original mode. Bots think in a separate worker for each round, with 1.8 s for the first decision and 0.6 s for each later one; missing the deadline still counts as a timeout. Thinking overlaps playback, so busy multiplayer matches or high speeds may not fill the playback buffer fast enough.
- **Replay** first computes the whole series in the background, including any tie-breaks, under the real rules. For each round it records only the map, seed and the actions submitted every 0.1 game-seconds; it does not store frame snapshots. A progress card covers the arena while preparing. Pause is unavailable then, but **Stop** cancels the workers at any time. A bot stuck in an infinite decision loop will not time out by itself; stop it manually. Once the series is ready, all computing workers are closed and the saved series plays from round 1 with the same maps and exact recorded actions. Playback still supports pause, resume, speed and scoring, but runs no bot decisions. Replay removes the per-decision thinking limit without changing any other rule.

The **Replay** track means “compute the whole match first, then play it back”, not rerunning a series from a fixed seed. The referee seed you enter applies to the preparation as usual. Bots that use `Math.random()` or wall-clock time may still produce different recordings between preparations, but playback reproduces the recorded run exactly. Use repeated live series with fixed seeds to compare the robustness of two scripts.

**Replay a series** by entering the same seed before each match, for example `crystal`. Keep the same version, seats, bots and game count. Leave the seed blank for random maps. A bot that uses the wall clock or `Math.random()` may still behave differently.

**Scoring**: the last tank alive in a game wins it. If everyone is out, or 60 game-seconds pass with no physics step that reduces the total HP on the field, the game is a draw and scores nothing. After the full number of games the contestant with the most wins takes the title. If the leaders are tied, only those tied contestants keep playing tie-break games until there is a single champion. Drawn tie-breaks continue, so scripts that never engage may loop for a long time.

## Minimal importable example

Copy the code itself, save it as `bot.js`, without the Markdown backticks in the file. This example only proves your setup works — it does not deal with walls. You can also start from [example.js](example.js).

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

## Script interface: `decide(s, m)`

Every **0.1 game-seconds** the referee sends each living contestant its own snapshot `s` taken at the same instant, and once all actions are in, it advances the physics in **0.01 second** steps. `m` is this contestant's memory for the round, `{}` at the start, and it is reset for a new round. Seats do not share memory even when you import the same file. Modifying `s` does not change the referee's state.

| Returned field | Type | Contract |
| --- | --- | --- |
| `dx`, `dy` | required, finite numbers | Movement vector; a length above 1 is normalised. `0, 0` stops. |
| `angle` | required, finite number | Radians. 0 points right, `Math.PI / 2` points down. Movement and facing are independent. |
| `fire` | required, boolean | Request to fire; it will not succeed while on cooldown or while firing is disabled. |
| `mastery` | optional, string | On the **first frame** pick `lava`, `ice` or `storm`, and it locks afterwards. If you never pick, one is assigned from the seed and your seat. |
| `ult` | optional, boolean | Request to release your element's ability. Read `s.me.ultReady` first, not `cd`. |

You cannot set your own HP, damage, position or movement cap. Do not use `async`, `import`, `export`, `require`, the network or the DOM. The entry point must be a synchronous function in a standalone script.

### What is in the snapshot

| Field | How to read it |
| --- | --- |
| `s.W`, `s.H`, `s.t` | The field is 960 × 540, origin at the top-left, +x right and +y down; `t` is the game time in seconds. |
| `s.me` | Yourself. `id` is the contestant's seat, not a spawn corner or an array index. Seats rotate each game, spawn corners are assigned at random and carry a position offset. |
| `s.foes`, `s.foe` | Visible living opponents, sorted by distance and then by `id`. `foe` is the first one, or `null`. The list may be empty; track opponents by `id`, not by list index. |
| `s.paths`, `s.walls` | Straight, L-shaped and T-shaped walls are made of several segments. Each `paths` entry has `points: [[x1,y1],[x2,y2]]`, `width`, `shape`; `walls` holds each segment's rectangular bounding box. |
| `s.zones` | All terrain present, temporary terrain included. `type` is `lava/ice/storm`; `poly` is the outline, `x,y,w,h` are only its bounding box. `growing` marks terrain that is expanding, `boosted` marks boosted terrain. `s.zoneShadows` is an empty array kept for compatibility. |
| `s.items` | Pickups `{x,y,type,ttl,dropped}`, where `ttl` is seconds remaining; may be empty. |
| `s.balls` | Each bullet has `id, owner, mine, x, y, vx, vy, radius, damage, elements, left, bounces, maxBounces`. `left` is remaining range, not seconds. `free` is always 0 in this version. |
| `s.ballLightnings` | Ball lightning from storm abilities, separate from `s.balls`, each with `x,y,owner,ttl`. |
| `s.iceShards` | Always empty, retained for compatibility with older bots. |
| `s.rules`, `s.escalation`, `s.dmgScale` | A copy of the base rules, how many escalations have happened, and the current damage multiplier. `rules` does not include every map modifier. |

**Tank state** (`me` and each visible opponent):

- `x,y,vx,vy,hp,angle,heading`: position, velocity, health, facing and hull direction. `cd` is the estimated seconds of cooldown left; `locked` means firing is disabled, and `lock` is only one of the reasons — prefer `locked` when in doubt.
- `zones` lists every terrain type the hull is touching, while `zone` is only the first one and may be `undefined` on open ground. Do not confuse the string array `s.me.zones` with the array of geometry in `s.zones`.
- `mastery`, `ultStacks`, `ultReady`, `ultFire`, `ultStorm`, `iceArmorHp`: mastery, ability resource, readiness, seconds left on the fire and storm abilities, and remaining ice armor. `mastery` may be `null` on the first frame. `iceArmorMax` is the initial armor value. `iceStasis` is the remaining invulnerability time in seconds.
- `ultCd` is seconds left on the ultimate's cooldown and `panic` is seconds of panic left. Both are read-only snapshots. While panicking, `locked === true` and `ultReady === false`; you must still return valid actions on time — do not spin waiting.
- The keys of `debuffs` are `burn, frost, shock, slow, freeze, paralyze, panic`, each with `stacks, timer, max`. The keys of `ammo` and `ammoCd` are `fire, ice, lightning`. **Maps, masteries, statuses and ammo use different names** — see the table below.
- `shield, power, prism, cloak, haste, ricochet, vamp` are seconds remaining, `shieldHp` is the shield's remaining pool and `spans` is how long a pickup lasts. `shots, hits, misses, picks` are this round's statistics.

> **Unit trap**: `debuffs.*.timer`, `debuffs.*.max` and the `ttl/maxTtl` of temporary terrain are in physics steps — divide by 100 for seconds. `s.t`, `s.me.ultCd`, `s.me.panic`, `ammo.*`, `ammoCd.*`, and the `ttl` of pickups and ball lightning are already seconds. Do not divide everything by 100.

## Terrain rules and migrating older scripts

| Terrain / `mastery` | Stack `debuffs` | Ammo `ammo` | Terrain effect and ability |
| --- | --- | --- | --- |
| `lava` | `burn` | `fire` | Inflicts burn. During the 10 s fire ultimate, every third shot explodes for 1.75× damage within a 100 px radius. |
| `ice` | `frost` | `ice` | Slows non-ice tanks to 10% speed. Ice armor equals current HP, capped at 100. It restores 10% of its initial value every 3 s until broken. Armor limits paralysis to 40% of its usual duration. Ice shots have a 6% freeze chance, or 10% on the enhanced map. |
| `storm` | `shock` | `lightning` | Inflicts shock and disables firing. Chain lightning travels up to 210 px per jump, or 300 px on the enhanced map. The ultimate spawns three lightning orbs for 10 s. |

- **Terrain grows**: the three main fields expand outwards from fixed centres, and a hull counts as inside once its radius touches the outline. Different elements stack, and temporary terrain has its own timer. Every 10 seconds the damage-over-time multiplier and the extra damage of elemental shots are multiplied by 1.5, up to four times. It is not every kind of damage that is multiplied together.
- **Same-element immunity**: fire mastery is immune to burn, panic, and the extra damage and splash of fire bombs; storm mastery is immune to the firing lock, shock, paralysis, chains and ball lightning of storm fields; ice mastery is immune to the slowdown and frostbite from ice fields and the slow and freeze effects of ice shots. This holds for main and temporary terrain alike. Hits still deal the base damage of a normal shot and other elements, and in an overlapping zone only your own element is ignored.
- **Same-element charging, two rates**: you gain the first stack 0.1 s after entering and one every 0.5 s after that; other elements take 0.2 s and 1 s. Leaving and re-entering restarts the first delay. Overlapping zones of the same element do not count twice. For compatibility with older scripts these stacks still live under the matching `debuffs` key, they are harmless charging, and the display marks them with a green number border. Being hit by an opponent of the same element does not give you stacks.
- **Ammo and ultimates** share stacks. Every tank starts with ordinary bullets, zero stacks and no negative effects. Each element caps at 6 stacks. At 3 stacks you gain the matching ammunition if its cooldown has ended. Firing uses a stack of each active ammo type when available. An ultimate spends 6 stacks across all elements, using your own element first. All three ultimates have a 20 s cooldown starting on cast. Check `ultReady` before casting.
- **Ice stasis** starts immediately when armor breaks, absorbing any excess damage from that hit. For 3 s the tank cannot take damage, gain negative effects, move, turn, fire or cast. Existing timers keep counting down. Ordinary freezing from ice shots does not protect a tank from damage.
- **Lightning orbs** start at least 400 px apart and wander at 42 px/s. Within 108 px they chase the lowest-HP eligible opponent at 48.3 px/s and discharge every 1.5 s. At 2, 4, 6, 8 and 10 seconds, all three orbs from the same caster briefly connect. A tank touching one or more edges takes 52 damage once per pulse, independent of direct orb attacks. Storm mastery grants immunity. The referee controls all movement and targeting.
- **Burn and panic**: while burning continuously, a check is made once per full game-second with a 10% chance, independent of the number of stacks. When it triggers it lasts 3 seconds and can neither stack nor be refreshed. The referee takes over movement and facing, forces a flight, and refuses firing and ultimate requests; a script cannot cancel it. If you are still burning when it ends, another full second is accumulated before the next check. An orange countdown ring shows the panic.
- **Base stats**: 200 HP, hull radius 16, base speed 150 px/s. A normal shot has radius 4, speed 400, damage 20, cooldown 0.6 s and range 480. A normal ricochet costs an extra 150 range, and the default maximum is one bounce. Point-blank hits take a penalty; elements and pickups change the actual numbers, so read the snapshot instead.
- **Pickups**: every 5 seconds the game tries to place a buff, and every 10 seconds a health pack, limited by the number and positions on the field. You can pick up within a centre distance of 29; the nearest contestant wins and an exact tie is left unassigned. `medkit` restores up to 40 HP, and `shield` absorbs up to 65 damage — it is not invulnerability. `power` boosts damage, `prism` adds a third projectile, `haste` speeds you up, `ricochet` adds bounces and `vamp` steals health. A normal buff lasts between 3.5 and 8 seconds depending on the distance to the nearest living opponent when picked up; `cloak` multiplies that by 0.72. A cloaked contestant does not appear in opponents' lists, and the cloak breaks on a successful shot or on losing at least 0.5 health in one hit.

## Fixing a failed import

| Symptom | Check first |
| --- | --- |
| Script error or empty file | Use nonempty UTF-8 text without Markdown or module syntax. The game imposes no file size limit. Browser and memory limits still apply. |
| The import says the return value is wrong | Every branch must return an action. Check the second frame in particular: the import first runs a scenario where an opponent is visible, then one with `foe === null`. Avoid dividing by zero, `NaN` and `Infinity`. |
| Decision timed out | The first decision gets 1.8 seconds, later ones 0.6 seconds each. Limit loops and search depth. A successful import only means that test run passed, not that a whole match will. |
| This environment cannot start sandboxed bot scripts | A file previewer may have disabled Workers. Open the online version or the downloaded `index.html` in Chrome or Edge. |

A runtime error in a script aborts the match — it is not scored as a loss. Fix it and import again. The same host loads both scripts on the original page; the isolated Worker is not a complete security sandbox against arbitrary malicious code, so import only scripts you trust and never run an unknown script in Node.

<a id="dev"></a>
## Source guide: have an AI change the game itself

Use the block below only when you actually intend to change the rules, the interface or a built-in preset. Ordinary contestants do not need it.

```text
Please change my local copy of https://github.com/judy167/ricochet-arena: [write your request here].
Read the source guide in the README first and check the corresponding source files. Do not edit the generated index.html directly and do not change other contestants' strategies along the way. Keep the existing decide(s,m) compatible with older scripts. When you change a rule, update the snapshot, the documentation and the tests together. Run node build.js, run the affected tests, and deliver the changed sources, the generated index.html, the measured results and anything you could not verify. Do not publish anything on your own.
```

| What you want to change | Start here | Also check |
| --- | --- | --- |
| Your own contestant script | Copy [example.js](example.js) to `bot.js`, or edit your old script | Import it directly, no build step. |
| The four built-in presets | [rush](rush.js), [sniper](sniper.js), [phantom](phantom.js), [guardian](guardian.js) | When adding or renaming one, also see `PRESETS` in [app.js](app.js) and `sources` in [build.js](build.js). The old `neon.js` and `astra.js` are not part of this build. |
| Maps, walls, spawn points, expansion | `arena`, `generateZones`, `growthProfile`, `expandZone` in [arena.js](arena.js) | [engine.js](engine.js) handles contact and status; changing only the textures will not change collisions. |
| Stats, abilities, referee and script interface | `RULES`, `game`, `snap`, `view`, `action` in [engine.js](engine.js) | A new return field also needs the Worker message in [runner.js](runner.js); a new input field must be provided in the snapshot. |
| Import, formats, seeds and win conditions | `choose`, `randomMap`, `nextRound`, `result` in [app.js](app.js); [series.js](series.js) | The game-count buttons are in [template.html](template.html), and legal counts also need changing in `series.js`. |
| Interface, animation, icons, materials | [template.html](template.html), [draw.js](draw.js), [icons.js](icons.js), [surfaces.js](surfaces.js) | Terrain transparency is in `surfaceColors`. `materials/` already contains the WebP files; only redoing the textures needs [materials.py](materials.py) with Python, NumPy, SciPy and Pillow. Icon licences are listed in `icons.js`. |
| Sound effects and the two map tracks | [sound.js](sound.js), [music.js](music.js) | Check pause, resume, volume, mute and switching maps. |

### Build and acceptance

Run these commands in the repository root. `node build.js` needs no npm packages. It creates `index.html` for offline play and `play.html` for online play. Keep `materials/` and `audio/` beside the web version. Browser tests require Chrome. Set `CHROME` if it is installed in a different location.

```sh
node build.js
node terrain-test.js
node mastery-test.js
node element-test.js
node storm-test.js
node preset-test.js
node preset-test.js --series
npm install --no-save --package-lock=false playwright-core@1.66.0
node controls-test.js
node match-ui-test.js
node mix-test.js
node bot-import-test.js
node library-test.js
node dual-track-test.js
```

- `terrain-test.js`: 500 seeds, terrain spacing and expansion, stacking, ice armor and damage multipliers.
- `mastery-test.js`: same-element immunity, mixed damage, temporary terrain, the two charge rates, cooldown boundaries, panic checks and forced movement.
- `preset-test.js`: decision checks for the four built-in presets. Adding `--series` runs a fixed-seed rotation of seats and checks reproducibility; `zone` counts decision frames standing on own-element terrain, not seconds. Only run the trusted presets in this repository.
- `mix-test.js`: samples the two tracks and dense sound effects in Chrome, then checks the peak of the mix at full volume.
- `controls-test.js`: materials, narrow screens, fullscreen, pause, volume, the two tracks and a full series.
- `library-test.js` checks saving, reuse after reload, duplicate names, deletion and importing when storage is unavailable.
- `bot-import-test.js`: extracts the example from this README and actually imports it, then checks recovery from invalid files, separate seats, cloaking, abilities, a fixed seed and tie-breaks. Set `GAME_URL` to re-run it against a deployed page.
- `dual-track-test.js`: runs in a real browser and checks that live timeouts still fire, replay never triggers a thinking timeout and Stop terminates an infinite-loop script. It computes a full 11-game series, replays it with zero workers, checks equal wins, progress UI and a live smoke match, then checks narrow-screen footer buttons.
- The package also keeps older `map/rules/buff/veil/multi/series/match/browser/embed-test.js` tests. They assume fixed spawn corners, 100 HP, old presets or old scoring, and they are **not the acceptance criteria for this version**. When migrating, compare them against the rules one by one — do not change the gameplay back just to make an old assertion pass.
