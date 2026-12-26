# Sound

`mix.py` builds the 51-second soundtrack from eight takes. It places them on the film's clock, crossfades the scenes, sets the levels and writes one WAV.

The takes are not in the repo, because their licenses do not allow them to be shared as separate files. To hear the finished mix, watch the film. To build your own, make takes with the prompts in [docs/PROMPTS.md](../docs/PROMPTS.md#sound) and save them in `sound/takes/` as 48 kHz, 16-bit stereo WAV:

| File | Starts at | What it holds |
| --- | --- | --- |
| `station-1-walk.wav` | 0:00 | Steps, drips, his hand on the train, the lights coming on |
| `station-2-window.wav` | 0:14 | The hum at the window, then the rumble and the fire |
| `station-3-doors.wav` | 0:28 | Forcing the doors, the fire closer, the first steps inside |
| `station-4-fire.wav` | 0:41 | The run, the fire coming in, the near silence, the blast |
| `breath-1-calm.wav` | 0:00 | Slow, uneasy breathing |
| `breath-2-afraid.wav` | 0:14 | Breathing that quickens when he sees the fire |
| `breath-3-strain.wav` | 0:28 | Straining at the doors |
| `breath-4-panic.wav` | 0:40 | Out of breath, coughing, terrified |

```sh
pip install numpy scipy
python sound/mix.py dist/sound.wav
ffmpeg -i film.mp4 -i dist/sound.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k final.mp4
```

The level changes in `mix.py` were set for our takes, so expect to adjust them for yours.
