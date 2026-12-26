# How it was made

The Last Train was directed by Foxybotyy and coded with Claude Code. It runs on Aether, Foxybotyy's engine on top of Three.js.

- [1. The idea](#1-the-idea)
- [2. The station](#2-the-station)
- [3. The train](#3-the-train)
- [4. The light](#4-the-light)
- [5. The water](#5-the-water)
- [6. The man](#6-the-man)
- [7. The fire](#7-the-fire)
- [8. The camera](#8-the-camera)
- [9. The sound](#9-the-sound)
- [10. What went wrong](#10-what-went-wrong)

## The steps

| Step | What was done | Why it came then |
| --- | --- | --- |
| Pictures | Six station ideas as concept images. One was picked | Cheap to change your mind |
| Station | Walls, metal, train, ceiling, platform, water, light | The film needs a place that holds up close to the lens |
| Storyboard | Stills from the real set, not drawings | Shows what a camera can actually see |
| Preview | A 20-second first version | Proved the train, the doors and the fire |
| Rewrite | A longer story, all through his eyes | The first one had no person in it |
| The man | Arms, hands, clothes, reflection | The hardest part. Rebuilt several times |
| Drafts | Small, fast renders of the whole film | Timing and mistakes show up here |
| Fire | A new simulation and a new ending | The old fire was a set of layered volumes and looked like it |
| 4K | With and without camcorder noise, from the same render | |
| Sound | Made twice | See [what went wrong](#10-what-went-wrong) |

Every part went through the same loop: render it close up, put it next to the reference, list what looks fake, fix it, render again.

## 1. The idea

![The reference picture](reference/1-station.jpg)

One generated picture set the place: green tube light on one side, fire on the other, and black water between them. Three more covered the inside of the train and the rubble. They were only looked at. Nothing in the scene loads them. All four, with their prompts, are in [PROMPTS.md](PROMPTS.md).

## 2. The station

![The platform](film/platform.jpg)

There are no texture files. Surfaces are worked out in shaders from noise, distances and a few rules about how things decay.

- **Tiles** (`subway/glazed.js`, `subway/tiles.js`): each tile can be whole, cracked, broken into shards or gone. Behind it is mortar, and behind the mortar is brick.
- **Paint** (`subway/oldwall.js`, `subway/concrete.js`): walls peel in layers. New paint, old paint, plaster, brick. Flakes curl and cast shadows.
- **Metal** (`subway/metalwork.js`): every part knows where its own edges and rivets are, so paint fails and rust starts there.
- **Rubble** (`subway/rubble.js`): pieces are broken shapes that rest on each other, with dirt heaped under them and thinning out into the walkway.

## 3. The train

![Inside the carriage](film/carriage.jpg)

The carriages are real rooms, not a painted backdrop: seats, poles, swinging straps, cracked panels, posters, a worn floor and dirty glass. The doors slide, carry their glass with them, and can be forced.

## 4. The light

Bounced light is traced ahead of time at 3,431 points: 2,775 in the station, 224 in the tunnel and 432 in the carriages. It is stored in 11 separate parts: three lamp areas, the tunnel fire, each of the three carriages, and four places where a blast can happen.

Because the parts are separate, each can be turned up or down on its own. That is how the train can wake one car at a time and still light the platform correctly, and how the station can turn from green to orange when the fire arrives.

## 5. The water

The flooded track has real reflections, bending light below the surface, murk that hides the bottom, moving ripples, and foam and splashes when something hits it. The puddles on the platform have damp edges and pick up the train windows.

## 6. The man

![His hands forcing the train doors](film/doors.jpg)

He has bare arms, a T-shirt, jeans, canvas shoes and a wristwatch. His head is a camcorder, modeled down to the lens coating.

- **Arms** (`body/flesh.js`, `body/skin.js`): sculpted from the wrist to the shoulder, with skin color, veins, creases and arm shape built in code.
- **Grip** (`body/grasp.js`, `subway/prying.js`): his fingers are solved against the edge of the door in each moment. They dig into the gap, hook round the edge and push. When the door moves, his hands move with it.
- **Sleeves** (`body/sleeve.js`): cloth was draped ahead of time for six arm positions and is blended between them, so it stays out of his view when he reaches.
- **Reflection** (`subway/likeness.js`): the train window shows his real body in a mirror view. His palm meets its reflection on the glass.

![His reflection in the train window](film/reflection.jpg)

## 7. The fire

![Fire rolling along the ceiling](film/ceiling.jpg)

The fire in the train is a gas simulation that runs on the graphics card (`subway/blaze.js`). For the film, the inside of the car is split into 88 × 80 × 440 cells, about 3.1 million, each around 3.3 cm wide.

Every step, for every cell:

1. Air moves, carrying fuel, heat and soot with it.
2. Fuel burns where it is hot, which makes more heat, soot and pressure.
3. Hot gas rises. Small swirls that the grid would smooth away are put back.
4. A pressure solver, working on four grid sizes, makes the air flow around the seats, along the ceiling and out of the broken windows.

`subway/flashover.js` directs it: fire bursts in through the open door, rolls along the ceiling, is pulled back out, and returns as the blast. The flames are drawn by marching through the grid and turning heat into color and soot into shadow.

![The blast](film/blast.jpg)

## 8. The camera

The film is a function of the clock (`subway/story.js`). Give it a time and it places the camera, his body, the doors, the lamps and the fire. That makes it possible to render slowly and still get exact motion.

- **Motion blur**: each frame blends at least 7 renders taken while the shutter is open, and up to 96 when the camera or his hands move fast.
- **Camcorder** (`engine/tape.js`): the lens bends the edges, noise grows in the dark, bright lights streak, and the exposure shifts with the light. Timecode, sound bars, gain and a dying battery sit on top. In the last second the picture tears and dies.
- **Two versions, one render**: each frame is developed twice, with and without noise.

The final film is 1,224 frames at 3840 × 2160 and 24 frames per second.

## 9. The sound

The station's sounds were generated from the picture. A video-to-sound model watched a silent cut of each scene and made its sound in one pass, so steps, doors and fire land where they happen. His breathing is one unbroken take per scene, from calm to panic.

`sound/mix.py` puts the eight takes together. The mix is gentle on purpose: slow crossfades, no distortion, and a drop to near silence just before the blast.

## 10. What went wrong

- **The arms looked like noodles.** The first versions had a smooth taper and no bones. They were rebuilt around the real shapes of the wrist, forearm and elbow.
- **The hands floated.** They were posed near the door, not on it. The fix was to solve the fingers against the surface.
- **The sleeves got in the way.** One drape could not suit every arm position, so there are now six.
- **The cracks looked drawn.** Real cracks have depth, broken edges and dirt in them. Lines do not.
- **The first soundtrack was thrown away.** It was cut from about 90 short clips, layered and pushed loud. Eight long takes sounded far more real.
- **The first story had nobody in it.** The set looked good and nothing was at stake. Now he causes the danger: the door he fights to open is the door the fire comes through.
