# Purrgo Pileup

A cat on a pogo stick. Spin to aim, bounce where you point, get the cat into the box.

You get 9 cats per level. Every wipeout leaves a cat behind that you can bounce off like a trampoline, and ↓ does a cat jump: your cat kicks off the pogo and you launch off it in whatever direction you're pointing. Some ledges are too high for a normal jump, so you either land a flip first (boosts your next bounce) or spend a cat as a launch pad. Finish with 7+ cats left for 3 stars.

## Run it

You need Python. From this folder:

```
python serve.py
```

Then open http://localhost:47322

- **Test levels:** http://localhost:47322/game/?dev unlocks every level. Press `[` and `]` to jump between levels, and `R` to restart. Add `&level=7` to start on a given level.
- **Thumbnails:** http://localhost:47322/promo/promo.html redraws the Poki thumbnails, and adding `?save` writes them into `promo/`.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Spin | A / D or ← / → | the two arrow buttons |
| Big bounce | hold Space / W / ↑, let go | hold the orange button |
| Cat jump | S / ↓ (kick your cat off and launch off it, costs a cat) | the cat button |
| Pause | Esc or P | pause button |
| Restart level | R | pause menu |

2 player: P1 uses A D + W, P2 uses ← → + ↑.

## Folders

- `game/` is the actual game and the thing you upload. `purrgo-pileup.zip` is that folder zipped.
- `promo/` has the thumbnails and the three gameplay screenshots for the Poki form.
- `poki-submission.md` has answers for the Poki form.
- `serve.py` is the local test server.

## Tuning

Physics numbers are at the top of `game/js/game.js` in the `C` block: bounce power, spin speed, charge time, flip boost. Levels are in `game/js/levels.js`. Each one is a short list of platforms using `t` for height above the start, so they're easy to move around.
