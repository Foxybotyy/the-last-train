# Prompts and reference images

The image and sound prompts behind the finished film, plus one prompt you can start your own from. Ideas and takes that were dropped are left out.

- [Start your own](#start-your-own)
- [Reference images](#reference-images)
- [Sound](#sound)
- [What we learned about prompting](#what-we-learned-about-prompting)

The pictures were targets to look at while building. None of them is loaded by the scene, and no part of the film is a generated image.

## Start your own

This prompt was written after the film was finished. It sums up the brief and the lessons from making it. Give it to a coding agent that can run a browser and look at its own renders, and attach the reference images.

```text
Build a 51-second first-person short film in Three.js. Everything on screen must be made
in code: geometry, shaders and simulation. No 3D models, no photos, no texture files.

PLACE
An abandoned, half-flooded 1970s subway station. Tiled vault with missing tiles, riveted
green steel columns, peeling ceiling, hanging fluorescent tubes, black water over the
tracks, a rusted train with orange seats at the platform. Match the attached pictures.

CHARACTER
We see through his eyes for the whole film. Bare arms, a wristwatch, a grey T-shirt.
His head is a camcorder. He never speaks. We learn what he is from his reflection.

STORY, ONE UNBROKEN TAKE
0:00  He walks along the train and drags his hand over the metal.
0:09  The dead train switches on, one car at a time, toward him.
0:17  He sees his own reflection in a window: a man with a camcorder for a head.
0:23  A fire is coming down the tunnel.
0:28  He forces the train doors apart with his hands. They slip. He tries again.
0:40  He gets in and runs. The windows burst. He falls.
0:45  The fire comes through the door he opened and rolls along the ceiling over him.
0:49  All the air is sucked back out. Near silence.
0:50  The blast. The recording dies.

RULES
- Any frame must be renderable on its own from a time value, never from a live recording.
- Light has to come from things in the scene: the tubes, the train and the fire.
- Wear follows causes. Rust starts at edges and rivets, dirt gathers where water sits.
- His fingers must touch what they hold. Solve them against the surface.
- Simulate the fire. Do not fake it with sprites.
- Blend many moments per frame for motion blur.
- Finish with a camcorder look: lens bend, low-light noise, timecode, battery.

HOW TO WORK
Build one part at a time. Render it close up, compare it with the reference, list what
looks fake, fix that, and render again. Do not move on because it is good enough from far
away. Send a small fast draft of the whole film before rendering in 4K.
```

## Reference images

Made with Nano Banana 3 (`google/nano-banana-3`) through [fal](https://fal.ai/), 16:9.

### 1. The station

![A flooded subway station with fire in the tunnel](reference/1-station.jpg)

The picture that decided the place, the colors and the fire.

```text
Photorealistic film still of an abandoned underground subway station, seen from the platform
at eye level, 28mm lens. Ankle-deep still black water floods the tracks and part of the
platform. Cream and dark green glazed wall tiles, many missing, with grime and lime streaks,
riveted steel columns with peeling paint, a few flickering fluorescent tubes hanging from
cables, a derelict rusted metro train with broken windows parked at the far platform. Deep in
the tunnel mouth a fuel fireball rolls out toward the station, orange fire and black smoke
filling the round tunnel, lighting the wet tiles and the train's side, with a perfect
trembling reflection in the water and a shock ripple spreading across it. Dark, tense, high
contrast between cold green tube light and hot orange fire. Real camera look, fine grain, no
people, no readable text.
```

### 2. Inside the train

![An abandoned subway car with orange seats](reference/2-train.jpg)

```text
Photorealistic wide photograph, eye level, straight down the centre aisle inside an abandoned
1970s New York style subway car, parked for decades in a flooded station. Orange-brown moulded
fibreglass bucket seats in long rows along both side walls facing the aisle, cracked and dirty,
a few broken off. Vertical stainless steel poles with patches of rust, horizontal grab rails
with hanging metal strap handles, some missing. Cream enamelled wall panels peeling with rust,
row of faded blank advert frames in the curved cove above the windows, some hanging loose.
Curved ceiling with fluorescent light strips, one weak flickering tube still on, sagging panels
with hanging wires. Large rounded-corner windows, dirty and streaked, some shattered, cold
greenish station light shining in from the right side with visible dusty light beams; far orange
firelight glow. Black and grey speckled linoleum floor, worn, puddles, broken glass, plaster
dust, dead leaves, old newspapers, ceiling flakes. End door with small window at the far end,
slightly open. Real location photography, full frame camera, 24mm lens, natural exposure, high
detail, realistic grime, no people, no readable text.
```

### 3. Firelight in the train

![Orange firelight coming into the subway car](reference/3-firelight.jpg)

```text
Photorealistic photograph inside an abandoned 1970s subway car looking down the aisle, dramatic
lighting: strong orange firelight pouring through the broken right-hand windows and the open
sliding door, casting long window-shaped light patches on the opposite wall and seats, rest of
car in cool green darkness lit by one failing fluorescent tube. Moulded fibreglass bench seats
along both walls, worn stainless steel poles and strap handles, peeling cream enamel panels with
heavy rust at the seams, curved ceiling with hanging panel and wires, wet linoleum floor
reflecting the fire, scattered rubble, glass and papers, floating dust and thin smoke. Real
location photography, cinematic, 24mm lens, high detail, no people, no readable text.
```

### 4. Rubble

![Broken tiles, bricks and concrete at the foot of a green column](reference/4-rubble.jpg)

```text
Photorealistic close, low-angle photograph of real rubble on the wet concrete platform of an
abandoned subway station: a drift of debris at the foot of a green riveted steel column. Broken
ceramic wall tiles with mortar on the back, angular lumps of concrete with exposed gravel, whole
and halved red bricks, curled flakes of old paint, plaster crumbs graded from fist size down to
sand and dust, fine silt washed into tide lines by water, a bent rusty rebar, cigarette ends,
damp newspaper, broken glass, dead leaves. Dirt collects thickly against edges and thins out
into the walkway. Cold greenish fluorescent light, shallow puddles, 35mm lens, extremely detailed
natural texture, no people, no readable text.
```

## Sound

Two kinds of takes, each made several times. The best one was kept.

### The place: sound made from the picture

Mirelo SFX 2.1 (`mirelo-ai/sfx2.1/video-to-audio`) watched a silent cut of each scene and made its sound in one pass.

**Walk, 0:00 to 0:15**

```text
Very quiet documentary location sound in an empty underground subway station. One person's slow
soft shoe steps on damp concrete, sparse water drips echoing, low hollow tunnel air. Skin
brushing softly along painted metal. Near the end, old fluorescent lights switch on with an
electrical clunk and a buzz.
```

Leave out: `glass breaking, smashing, shattering, debris crash, gunshot, explosion, music, speech, whoosh, synth`

**Window, 0:14 to 0:29**

```text
Realistic location sound recorded on a camcorder in an abandoned underground subway station.
Electrical hum and flicker of old fluorescent train lights, a hand resting on window glass, water
dripping. Then a distant deep rumble in the tunnel becomes a roaring fire, debris rattling,
hurried footsteps on wet concrete to the train doors. Natural reverb.
```

**Doors, 0:28 to 0:42**

```text
Realistic location sound recorded on a camcorder in an underground subway station. Bare hands
gripping and forcing apart heavy rusty metal subway car doors, metal creaking, rubber seals
scraping, doors sliding hard. A large fire roaring in the tunnel behind, getting closer. Footsteps
on a train floor. Train windows bursting. Natural reverb.
```

**Fire and blast, 0:41 to 0:51**

```text
Realistic location sound recorded on a camcorder inside an old subway car. Running steps on the
metal floor, train windows burst, a heavy fall to the floor, a huge fire rushes in and rolls along
the ceiling roaring, metal groaning, then the air is sucked out and it goes almost silent, then one
massive close explosion.
```

Leave out, for the last three: `music, speech, singing, crowd, beeps, cinematic whoosh, synth`

### The man: one breath take per scene

ElevenLabs Sound Effects v3 (`elevenlabs/sound-effects/v3`).

| Scene | Prompt |
| --- | --- |
| Calm | One continuous close recording of a single man breathing calmly but uneasily through his nose while walking slowly, quiet, natural, dry, no words, no background, no music |
| Afraid | One continuous close recording of a single man breathing quietly, then startled, breath quickening into frightened fast breathing, natural and restrained, dry, no words, no background, no music |
| Strain | Bodycam audio of a real man out of breath and frightened, straining to force something open, natural uneven breathing, held breath then sharp exhale, close microphone, no words, no music, no background noise |
| Panic | Bodycam audio of a real terrified man out of breath after running, he falls, coughs in smoke, fast shaky breathing, close microphone, no words, no music, no background noise |

## What we learned about prompting

- **Name the camera and the light, not the mood.** "24mm lens, one weak tube, light from the right" gives you something you can build. "Cinematic" does not.
- **Say why something is worn.** "Dirt collects against edges and thins out into the walkway" became the rule the rubble code follows.
- **Ask for one continuous recording.** The first soundtrack was cut together from about 90 short clips and sounded like it. The final one uses eight long takes.
- **Ask for restraint.** "Natural and restrained" and "documentary recording" gave breathing we could use. "Terrified" on its own gave acting.
- **Say what must not be there.** The first takes of the opening sounded like breaking glass until the prompt said "very quiet" and ruled it out.
