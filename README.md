# The Last Train

**A 51-second first-person short film. Every frame is made in code with Three.js.**

A man with a camcorder for a head walks into a dead subway station. The train wakes up. Then he sees the fire.

[![Fire rolls along the ceiling of the train toward the camera](docs/film/ceiling.jpg)](https://github.com/Foxybotyy/the-last-train/releases/latest)

**[Watch or download the film](https://github.com/Foxybotyy/the-last-train/releases/latest)** in 4K or 1080p, with sound. Use headphones.

> The film has loud impacts, bright flashes and flickering light.

![Moments from the film](docs/film/preview.webp)

## Read more

| | |
| --- | --- |
| **[How it was made](docs/HOW-IT-WAS-MADE.md)** | The whole process, step by step, and what went wrong |
| **[Prompts and reference images](docs/PROMPTS.md)** | The image and sound prompts behind the film, the pictures, and a prompt to start your own |
| **[Sound](sound/README.md)** | How the soundtrack is put together |

## What is in here

| | |
| --- | --- |
| **The film** | One unbroken take, 1,224 frames, rendered in Chrome and piped to FFmpeg |
| **The station** | The same place, live in your browser. Walk around and throw explosives |
| **The studio** | An editor for moving props and changing the light |

There are no 3D models, photos or texture files in the scene. `assets/` holds three files the code made for itself: his body, his shirt and the traced light. The pictures in `docs/` are only there to read.

| | |
| --- | --- |
| ![The platform after the train wakes](docs/film/platform.jpg) | ![His reflection in the train window](docs/film/reflection.jpg) |
| ![Fire in the tunnel](docs/film/tunnel.jpg) | ![Forcing the train doors](docs/film/doors.jpg) |

## The tech

| Part | How |
| --- | --- |
| **Rendering** | [Three.js](https://threejs.org/) r180 and WebGL 2, on the Aether engine |
| **Surfaces** | Tiles, paint, rust, brick and concrete worked out in GLSL shaders, with wear that starts at edges and rivets |
| **Light** | Bounced light traced at 3,431 points, in 11 parts that can change on their own |
| **Fire** | A gas simulation on the graphics card: 3.1 million cells of fuel, heat, soot and air |
| **Hands** | Fingers solved against the doors, so they grip what they touch |
| **Camera** | 7 to 96 renders blended into every frame for motion blur, then a camcorder look on top |
| **Sound** | Generated from the picture, plus one unbroken breath take per scene, mixed in Python |

## Run it

You need [Node.js](https://nodejs.org/) 22 or newer and a browser with WebGL 2. A desktop graphics card is recommended.

```sh
git clone https://github.com/Foxybotyy/the-last-train.git
cd the-last-train
npm install
npm run build
```

Then open one of these. Each is a single file that works offline.

| File | What it opens |
| --- | --- |
| `dist/index.html` | Walk around the station |
| `dist/studio.html` | The editor. Press **Film** to watch the film live, without its soundtrack |

| Control | Action |
| --- | --- |
| W A S D, Shift | Walk, hurry |
| Mouse | Look |
| Click, or hold | Throw, or throw farther |
| 1, 2, 3 | Charge, fuel can, big charge |
| F | Fireball out of the tunnel |
| G | Fire runs down the platform |
| R | Repair the station |
| Esc | Free the mouse |

## Render the film

You also need Google Chrome and [FFmpeg](https://ffmpeg.org/).

```sh
npm run build
npm run film -- 1280x720 dist/film.mp4
```

The final 4K version, with a second copy without noise:

```sh
npm run film -- 3840x2160 dist/noise.mp4 0-51 24 4 7 dist/clean.mp4
```

The values are size, file, seconds, frames per second, columns, renders per frame, and the clean copy.

To see single moments on one sheet, give their times:

```sh
npm run film -- 960x540 dist/sheet.png 5.8,19.4,30.4,46.2 24 2 6
```

These commands make the picture only. See [sound](sound/README.md) for the soundtrack. If Chrome is not found, set `CHROME` to its path.

## Project layout

| Folder | What it holds |
| --- | --- |
| `app/` | The page, its styles and start-up code |
| `assets/` | Data the code made: body, shirt and light |
| `body/` | The man: arms, skin, clothes, watch, pose and grip |
| `docs/` | The making-of, prompts, reference images and stills |
| `effects/` | Explosion volumes from [Explosion Factory](https://github.com/Foxybotyy/explosion-factory) |
| `engine/` | Rendering: surfaces, light, water, reflections, camcorder and editor |
| `sound/` | The soundtrack mixer |
| `subway/` | The station, the train, the fire and the story |
| `tools/` | Build, render, light tracing and tests |

Good places to start reading:

| File | Why |
| --- | --- |
| `subway/story.js` | The timeline: where he looks and what his body does |
| `subway/blaze.js` | The gas simulation |
| `subway/flashover.js` | How the fire is directed and drawn |
| `subway/metalwork.js` | How rust and old paint are worked out |
| `body/grasp.js` | How his fingers find a surface |
| `engine/tape.js` | The camcorder look |

## Change things

| To change | Do this |
| --- | --- |
| The timing of the story | Edit `TIMES` and `KEYS` in `subway/story.js` |
| The fire | Edit `subway/flashover.js`, then look at it alone with `node tools/fire.mjs dist/fire.png 1,3,5` |
| Walls, lamps or the train | Edit them in `subway/`, then run `npm run light` to trace the bounced light again |
| The shape of his arms | Edit `body/flesh.js`, then run `node tools/arm.mjs` |

## Tests

```sh
npm run build
npm test
```

The tests open the real pages in Chrome and use real mouse, keyboard and touch input. They cover editing, the film, explosions, water, walking, the phone layout and speed.

## Known limits

- The renderer has only been run on Windows. Chrome's path is also set for macOS and Linux, but those are untested.
- The walkable station has been checked at phone size, not on a real phone.
- Sparks can land a little differently from one render to the next.
- The tunnel fireball runs at about 49 frames per second at 1080p on an RTX 5060 Ti. The speed test asks for more, so that one check fails there. Everything else stays around 55.

## Credits

- Directed by [Foxybotyy](https://github.com/Foxybotyy). Coded with [Claude Code](https://claude.com/claude-code).
- Built with [Three.js](https://threejs.org/). Its MIT license is in `licenses/three.js.txt`.
- Reference images were generated with Nano Banana 3. Sound was generated with Mirelo SFX 2.1 and ElevenLabs. All through [fal](https://fal.ai/).
- The station and everyone in it are fictional.

## License

| Part | You can |
| --- | --- |
| The station, train, man, fire, story, tools and docs | Use, change and share them under the MIT License, also in paid work. Keep the copyright notice |
| The picture of the film | The same |
| `engine/`, the Aether engine | Read it and run it with this project. All other rights are reserved |
| The soundtrack | Share it as part of the film, not as separate sound files |

Most scene files call the engine, so to use them in your own project you will need your own versions of those functions.

Details are in [LICENSE](LICENSE) and [engine/LICENSE](engine/LICENSE).
