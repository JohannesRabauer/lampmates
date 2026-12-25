# Lampmates: design notes

## The idea

The movement is inspired by Gish: you are a soft ball that rolls, squashes, sticks, slips, gets heavy and springs off the ground. The spin is that **there are two of you, and your bodies are the co-op mechanic**. And you are not tar but lava lamp wax, which shimmers and never keeps one colour for long.

- **Strand.** Both hold Stick and touch: a strand of wax forms, up to 7 tiles long. One hangs on, the other swings.
- **Fuse.** One ball with twice the mass and both faces. It breaks slabs and presses plates that one blob cannot. A press waits 4 seconds for the partner's (`FUSE_WAIT`), and a late press within 0.9 seconds of fusing does not split the ball again. The game shows the needed buttons next to the blobs (`src/game/tips.ts`).
- **Split.** The ball bursts in two and throws both halves apart.

Alone, you play the same levels with the same two blobs, but you only look after one (`src/game/solo.ts`):

- The partner follows by itself. On safe ground it rolls after you, makes way when you roll into it and copies Heavy and Slick. Everywhere else it turns into a bubble and floats along until there is safe ground next to you.
- It cannot be hurt and warms up (`Sim.guard`), bosses ignore it, and you take a quarter less damage (`Sim.soft`). If you go cold, you carry on as the other one at once.
- When you press Switch, the one you leave stays and keeps the pose you were holding. It follows again when its job is done: another plate keeps the door open, the swing is over, or you are far away.
- Hold Switch on a ceiling and the partner hangs on below you, ready to swing.

## Story

Club Afterglow closes for good. Mango (warm) and Plum (cool) have lived in the lamp behind the bar for years and only ever waved in passing, because warm wax rises while cool wax sinks. Lumi, the little bulb below them, keeps them warm. On closing night Frost, a cold floodlight, takes Lumi away and locks them up on the roof. Without warmth wax goes hard, so Mango and Plum tip the lamp over and go after them.

The text is in `src/game/story.ts`. Each beat names a moving picture from `src/game/scenes.ts`, which is drawn with Canvas2D. The two blobs in it come from the real game renderer (`src/render/studio.ts`), so they look as in play and wear what the player picked.

## Where things are

```
src/sim/       physics, rules and levels. No browser code, same input gives the same result
src/sim/levels levels, written as code with a small builder
src/render/    WebGL2 drawing: wax, light, backgrounds
src/audio/     music and sounds, all made in code
src/game/      loop, menus, input, story, languages, saving, solo control, versus CPU
src/net/       two devices: finding each other, sending inputs and states
tools/         automatic players
```

There are no image or sound files. Only the fonts come from outside.

## Physics

- Each blob is a ring of 16 points that keeps its area. The step is fixed at 1/60 s with 8 substeps.
- Puffing up grows the area. The jump gets stronger if you hit the ground hard just before.
- Blobs collide point against edge. Point against point let them slip into each other and push each other to absurd speeds.
- Speeds are relative to whatever carries the blob, so it rides moving platforms.
- One simulated frame takes about 0.07 ms on a desktop PC.

Useful measures for level building, in tiles: jump 2.4, timed bounce about 4, running jump about 7 long, split about 5, speaker about 6. One blob needs a corridor of 2 tiles, a fused one needs 3.

## Levels

Every level lists `legs`: the waypoints of the intended route. The automatic player searches for button presses that get it from one to the next, then replays all of them in a fresh game as proof. A level that it cannot finish is a bug in the level until shown otherwise.

It is better than a human at timing, so finishing proves a level is possible, not that it is fair. For that there is the clumsy player, which reacts 0.17 s late and picks a random move about one time in five.

Every level ends at a lamp that both blobs leap into. Four levels have a boss, and each is beaten in its own way, with a move from its chapter:

| Boss | Level | Weak spot |
|---|---|---|
| Ice machine | `bar4` | heavy onto the open lid |
| Air conditioner | `cel4` | dive in the oil, shoot up from below |
| Vacuum cleaner | `dis4` | puff up in the nozzle while it sucks |
| Frost | `roof3` | only both as one ball are heavy enough, and every hit throws them apart again |

 `npx tsx tools/bosses.ts` fights each of them ten times from different starts, alone and for two. With `CLUMSY=1` the clumsy player fights them.

New moves come about three per level: jump, climb and Heavy in `bar1`, plates, ceilings and Slick in `bar2`, fusing in `bar3`, the throw in `cel1`, the swing in `cel2`, where a fall ends in warm oil.

List the lamps of a level in the order of the way: an earlier lamp never takes the way back over from a later one. Keep hazards at least two tiles away from a lamp, because both blobs come back there.

## Start screen

The start screen is a level without rules. Mango and Plum follow a slow orbit (`src/game/drift.ts`) instead of using the jump, which looked like twitching. The faceless wax around them is only drawn (`Renderer.lampWax`), makes room for the two and for the pointer, and has no physics.

## Gish

The game is inspired by Gish but copies no code, levels, art, sound or names. The released Gish code is GPLv2, so porting any of it would put this project under the same licence.

## Texts, looks and dialogs

- English texts are the keys. `src/game/i18n.ts` holds the German ones, `src/game/lang/` the others, which load only when chosen. A test fails when a language lacks a text or a placeholder.
- To add a language: a file in `src/game/lang/`, a line in `LANGS`, a flag in `src/game/flags.ts`, and a font if Josefin Sans and Shrikhand lack the letters.
- `{expand}`, `{heavy}` and so on become the button on the player's own device.
- Hats and extras are drawn by `Renderer` on top of the wax. They tilt with the blob, slide down under a low ceiling, and one pair of headphones goes around the whole fused ball.
- Colours and their palettes are in `src/render/looks.ts`, what unlocks when is in `src/game/skins.ts`.
- A dialog that appears during play ignores input for 0.9 seconds and until all buttons were let go (`UI.lock`).

## Two devices

- `src/net/link.ts` brings the two together. The code is part of a PeerJS name (`lampmates-CODE`), the public PeerJS server passes on the first messages, then a direct WebRTC line takes over and the server is let go. There is no relay server, so networks that forbid direct lines do not work.
- `src/net/online.ts` keeps the two games the same. The host's game is the true one. It sends its whole state every second tick (`src/sim/state.ts`). The guest sends the last twelve inputs every tick, moves at once, and when a state comes in replays the inputs that the host had not seen yet. So a lost packet costs nothing.
- `pack` and `unpack` walk through the same fields. **Whoever adds a field to the simulation that changes during play adds it to `state.ts`**, a test plays every level to check this.
- `VERSION` is a checksum of all levels plus `NET`. **Raise `NET` when rules or messages change without a level changing.** Different versions refuse to play together.
- The code has five characters without I, L, O, 0 and 1.

## Sharpness

`src/game/sharp.ts` lowers the drawing resolution on devices that cannot keep up. It keeps the lower one only if the frames really get faster, and climbs back when there is room. A browser that throttles its frames would otherwise make the game blurry for nothing.

## Saving

`src/game/save.ts` keeps the save in localStorage and nowhere else. The code (`LM1-...`) packs the same data into fewer than 150 characters with a checksum. Levels are stored by their place in `IDS`, so **only ever append to `IDS`**, otherwise old codes load into the wrong levels. Loading merges: the better result per level wins, records are added up.
