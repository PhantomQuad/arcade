# Arcade

Three small games in vanilla JavaScript, each drawn on a single `<canvas>`. No engine, no libraries, no build step.

**[Play them on my site](https://nathanganderson.com/arcade/)**, where the high scores are shared.

![On-Call, Load Balancer and Snake](docs/screenshot.png)

| Game | What you do | Source |
| --- | --- | --- |
| On-Call | Shoot the incidents before they reach you | [`src/onCall.js`](src/onCall.js) |
| Load Balancer | Keep the ball up and clear the bricks | [`src/loadBalancer.js`](src/loadBalancer.js) |
| Snake | Queue jobs without crossing your own pipeline | [`src/snake.js`](src/snake.js) |

## Run it

```bash
npm start
```

Then open http://localhost:8000. It needs Python 3, or any other static file server. Scores are saved in your browser.

Arrows or WASD to move, Space to fire or launch, Enter to retry. Touch controls appear on phones.

## How it fits together

- `src/engine.js` runs the `requestAnimationFrame` loop, passes on input and pauses when the tab loses focus.
- Each game exports a factory that returns `update(dt)`, `draw(ctx)` and its key handlers, so games know nothing about the page.
- `src/sound.js` makes every effect with Web Audio oscillators. There are no audio files.

## Tests

```bash
npm test
```

Needs a recent Node.js. Each game gets five simulated minutes of random button mashing, the keyboard handling is checked for stuck keys, and the scoreboard for ordering and ranking.

## Licence

[MIT](LICENSE)
