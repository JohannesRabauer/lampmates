# Lampmates: design notes

## The idea

The movement is inspired by Gish: you are a soft ball that rolls, squashes, sticks, slips, gets heavy and springs off the ground. The spin is that **there are two of you, and your bodies are the co-op mechanic**. And you are not tar but lava lamp wax, which shimmers and never keeps one colour for long.

- **Strand.** Both hold Stick and touch: a strand of wax forms, up to 7 tiles long. One hangs on, the other swings.
- **Fuse.** One ball with twice the mass and both faces. It breaks slabs and presses plates that one blob cannot. A press waits 4 seconds for the partner's (`FUSE_WAIT`), and a late press within 0.9 seconds of fusing does not split the ball again. The game shows the needed buttons next to the blobs (`src/game/tips.ts`).
- **Split.** The ball bursts in two and throws both halves apart.

Alone, you play the same levels with the same two blobs. The one you leave keeps its pose, so a parked blob becomes your anchor. What you hold when you press Switch is what it keeps holding.

## Story

Club Afterglow closes for good. Mango (warm) and Plum (cool) have lived in the lamp behind the bar for years and only ever waved in passing, because warm wax rises while cool wax sinks. With the power off they will go hard, so they climb to the last hot coil in the building: the neon sign on the roof. Frost, a cold floodlight, guards it. The text is in `src/game/story.ts`.

## Where things are

```
src/sim/       physics, rules and levels. No browser code, same input gives the same result
src/sim/levels levels, written as code with a small builder
src/render/    WebGL2 drawing: wax, light, backgrounds
src/audio/     music and sounds, all made in code
src/game/      loop, menus, input, solo control, versus CPU
tools/         automatic players
```

There are no image or sound files. Only the two fonts come from outside.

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

## Gish

The game is inspired by Gish but copies no code, levels, art, sound or names. The released Gish code is GPLv2, so porting any of it would put this project under the same licence.

## Texts, looks and dialogs

- English texts are the keys and `src/game/i18n.ts` holds the German ones. A test fails when a text has no German version. `{expand}`, `{heavy}` and so on become the button on the player's own device.
- Colours and their palettes are in `src/render/looks.ts`, what unlocks when is in `src/game/skins.ts`.
- A dialog that appears during play ignores input for 0.9 seconds and until all buttons were let go (`UI.lock`).
