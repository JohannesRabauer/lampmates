# Tarmates: design and implementation plan

Working title. Status: proposal, nothing built yet.

## The idea

You are a ball of tar, and it should feel like Gish: you roll, squash, stick, slip, get heavy and spring off the ground.
The spin is that **there are two of you, and your bodies are the co-op mechanic**.

- **Tar strand.** When both balls are sticky and touch, they bond. Move apart and the bond stretches into an elastic strand. One player clings to the ceiling, the other swings. Either player letting go of Stick drops the strand.
- **Fuse.** Touch and both press Fuse to become one big ball: twice the mass, enough to smash floors and press plates that one ball cannot. Each player still controls their own half, so one half can grip a wall while the other goes slick.
- **Split.** Either player presses Fuse again and the ball bursts in two, throwing both halves apart. Timed well, it is the highest jump in the game.

### Solo

The same levels and the same two balls. You control one and swap to the other. The ball you leave keeps holding whatever it was doing, so a parked sticky ball becomes your swing anchor. Fuse needs only one press.

### Characters and look

Pitch (amber glow, round eyes) and Patch (teal glow, narrow eyes) are leftovers from a night-time road crew. They climb from the sewers through a half-paved city to the asphalt plant. Glossy black tar, dark silhouettes, warm street light. They differ by eye shape as well as colour, so they can be told apart without colour vision.

## Controls

| Action | Gamepad | Keyboard | Mouse only | Touch |
|---|---|---|---|---|
| Roll | left stick / d-pad | A D or arrows | ball rolls toward the pointer | left thumb stick |
| Expand (jump) | A | Space | hold right button | button |
| Stick | X or RT | J | hold left button | button |
| Heavy | B or LT | K | wheel down, toggles | button |
| Slick | Y | L | wheel up, toggles | button |
| Fuse / split | RB | F | wheel click | button |
| Swap (solo) | LB | Tab | click the other ball | tap the other ball |

- Stick and Heavy are also on the triggers, because you often hold them while jumping.
- Co-op: each player presses a button to join. Any mix works: two pads, or one pad plus keyboard or mouse. Browsers only reveal a pad after a button press, so the join screen is needed anyway.
- Unplugging a pad pauses the game and waits for it.
- Co-op uses one shared camera that zooms to fit both balls. No split screen.
- Phones are solo at first. The mouse-only scheme is the least proven and needs early testing.

## What we learn from Gish

There is no repository named OpenGish. The sources studied are [freegish/freegish](https://github.com/freegish/freegish), based on the released Gish code; [blinry/gish](https://github.com/blinry/gish) is another copy of it.

| In the original | Where | What we take from it |
|---|---|---|
| The ball is 16 particles in a ring, each linked to its neighbours at 1 and 2 steps and to the opposite particle | `gameobject.c`, `createtarboy` | Same general structure |
| There is no jump impulse. Expand makes the weak cross springs run 32 times as often, so a squashed ball springs back | `objfunc.c`, `physics.c` | The key to the feel: jump height comes from timing the squash |
| Heavy raises gravity from 4 to 10, doubles mass and stiffens the ball | `objfunc.c` | Same idea |
| Slick drops friction from 1.2 to 0.01 | `objfunc.c` | Same idea |
| Stick creates contact bonds that break when overstretched, slightly sooner on walls than floors | `physics.c`, `objectcollision` | Same idea, extended to strands |
| Balls can already stick to each other, unless one is slick | `physics.c`, `objectcollisionobject` | The starting point for our co-op |

**Licensing.** The Gish code is GPLv2, and FreeGish content is CC BY-SA unless noted. We write our own code, levels, art and sound and copy none of theirs, nor the Gish name or character. If we ever port their code directly, the game has to be GPLv2 as well.

## Technology

- **TypeScript and Vite**, a static site with no server.
- **Our own physics**, position-based (XPBD) with a fixed time step and substeps. General engines such as Box2D or Matter are built around rigid bodies, and the feel depends on controlling every spring and contact.
- **PixiJS (WebGL)** for drawing, with a shader for the glossy tar and the strands.
- **Vitest** for physics tests without a browser: the ball stays intact, does not pass through walls, and clears a set jump height.
- Levels are data files, edited in Tiled at first.

```
src/sim/      physics and game rules, no browser code
src/input/    pad, keyboard, mouse, touch -> one shared set of actions per player
src/render/   PixiJS drawing, camera
src/game/     menus, join screen, level flow
levels/       level data
```

Keeping the simulation separate from the browser makes it testable. It also leaves online co-op possible later, though that is not planned.

## Order of work

1. **Feel.** One ball, one grey test level, all four abilities, on pad, keyboard, mouse and touch, with live tuning sliders. Done when rolling around is fun with no goal.
2. **Co-op.** Second player and join screen, shared camera, strand, fuse and split, solo swap. Done when two people on two pads finish a test level that needs all of them.
3. **One finished slice.** Three levels with final look, sound, hazards and checkpoints.
4. **Content.** About 12 levels, enemies and a boss.
5. **Release.** Phone performance, installable web app, hosting.

## Main risks

- **Feel.** This decides whether the game works, so it comes first.
- **Fusing** rebuilds two 16-particle rings into one of 32 during play. If that proves unstable, the fallback is two balls held tightly together and drawn as one.
- **Solo swap** may be fiddly in timing puzzles. Test it in step 2, before building levels on it.
