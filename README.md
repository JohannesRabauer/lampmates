# Lampmates

Two blobs of lava lamp wax. One cold night. Stick together.

A soft-body physics platformer for the browser. Roll, squash, climb, swing and melt into each other, with two gamepads on one screen, alone, or against each other.

**[Play it in the browser](https://johannesrabauer.github.io/lampmates/)**

## Run it yourself

```
npm install
npm run dev
```

Then open http://localhost:5199. `npm run build` puts a static site into `dist/` that any web server can host.

- **14 levels in 4 chapters**, with an animated story and three bosses. Each level has three hidden records and a gold time.
- **Together:** two players on one screen with any mix of gamepads, keyboard and mouse.
- **Alone:** you steer one blob and the other comes along by itself. It cannot be hurt, and if you go cold you carry on as the other one. Switch when a puzzle needs both: whoever stays behind holds the plate or the ceiling, and follows again when that is done.
- **Looks:** every finished level unlocks a colour, a hat, a pair of eyes or an extra, for either blob. Records unlock more looks and pictures for the wall.
- **Six languages:** German, English, Spanish, Simplified Chinese, Russian and Arabic. The game starts in the language of your browser. Switch on the title screen or in the settings.
- **Versus:** four arenas, for two players or against the house.

## Controls

| Action | Gamepad | Keyboard | Mouse only | Touch |
|---|---|---|---|---|
| Roll | left stick or d-pad | A D | blob follows the pointer | left thumb |
| Puff up (jump) | A | Space | right button | Puff |
| Stick | X or RT | J or E | left button | Stick |
| Heavy | B or LT | K | wheel down | Heavy |
| Slick | Y | L | wheel up | Slick |
| Fuse or split | RB | F | wheel click | Fuse |
| Alone: switch blob | LB | Q or Tab | click the other blob | Switch |
| Call partner | hold LB | hold Q | hold wheel button | hold Switch |

A second player on the same keyboard uses the arrow keys, Enter (puff up), M (stick), full stop (heavy), comma (slick) and the key right of the full stop (fuse: `-` on a German keyboard, `/` on an English one). Shift is unused on purpose: Windows opens its Sticky Keys dialog when it is tapped or held.

Good to know:

- Puff up right as you land and you bounce higher.
- Hold Stick to climb walls and ceilings. Not glass.
- When both blobs hold Stick and touch, a strand of wax forms between them. One hangs on, the other swings.
- To fuse, both press Fuse within 4 seconds. The wax pulls you together when you are close. You stay one ball until somebody presses it again.
- Fused you are heavy enough to break slabs: jump, and one of you holds Heavy while falling. Splitting throws both of you, which is the highest jump in the game.

## Your saved game

Progress is stored only in your browser. The game has no accounts and sends your progress nowhere. If you clear the browser's data, the progress is gone, so keep a copy: **Settings, Save game** gives you a short code to copy and a file to save. The game reminds you after each chapter.

Load the code or the file in any browser to carry on there. Loading never loses anything: for every level the better result of the two is kept.

## Check

| Command | What it does |
|---|---|
| `npm test` | physics, solo control, versus and level tests |
| `npm run playthrough` | an automatic player finishes all 14 levels using only button presses |
| `npm run solo-check` | the same for one person alone, with the partner that follows |
| `npm run difficulty` | a slow, clumsy player tries every section, to find unfair spots (run `playthrough` first) |
| `npm run records-check` | searches a way to each hidden record (run `playthrough` first, takes a few minutes) |
| `npm run versus-check` | CPU against CPU in every arena |

Every push to `main` runs the tests and the playthrough on GitHub, then publishes the game to GitHub Pages (`.github/workflows/ci.yml`).

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE.md). You may use, change and share the game and its code for free, as long as it is not for making money. Pass the licence and its `Required Notice` line on with every copy. For commercial use, ask first.

This is a "source available" licence, not an open source one, because open source licences have to allow commercial use. The fonts are not part of it and keep their own licence, see below.

## Credits

Inspired by the 2004 game Gish. Lampmates is an independent project, not connected to its makers, and uses none of its code, levels, art or sound.

Fonts: Shrikhand, Josefin Sans, Lobster, Rubik, Lalezar and ZCOOL KuaiLe, all under the SIL Open Font License. Their authors and the licence text are in [public/licenses.txt](public/licenses.txt). Everything else, including graphics, music and sounds, is made in code for this game.

How it is built: [docs/DESIGN.md](docs/DESIGN.md).
