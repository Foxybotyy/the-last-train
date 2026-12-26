import sys
import wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfiltfilt

RATE = 48000
LENGTH = 51
COUNT = LENGTH * RATE
TAKES = Path(__file__).parent / "takes"
clock = np.arange(COUNT) / RATE


def take(name):
    with wave.open(str(TAKES / f"{name}.wav")) as file:
        if (file.getframerate(), file.getnchannels(), file.getsampwidth()) != (RATE, 2, 2):
            raise SystemExit(f"{name}.wav must be 48 kHz, stereo, 16-bit")
        return np.frombuffer(file.readframes(file.getnframes()), np.int16).reshape(-1, 2) / 32768


def place(sound, start):
    track = np.zeros((COUNT, 2))
    first = int(start * RATE)
    sound = sound[: COUNT - first]
    track[first : first + len(sound)] = sound
    return track


def rise(start, end):
    return np.sin(np.clip((clock - start) / (end - start), 0, 1) * np.pi / 2)[:, None]


def fall(start, end):
    return np.cos(np.clip((clock - start) / (end - start), 0, 1) * np.pi / 2)[:, None]


def level(*points):
    times, decibels = zip(*points)
    return 10 ** (np.interp(clock, times, decibels) / 20)[:, None]


def breath(name, start, skip=0):
    voice = take(name)[int(skip * RATE) :].mean(1)
    voice = sosfiltfilt(butter(2, 90, "high", fs=RATE, output="sos"), voice)
    loudness = np.sqrt(np.convolve(voice**2, np.ones(2400) / 2400, "same"))
    voice = voice * 0.1 / np.percentile(loudness, 95)
    edge = int(0.04 * RATE)
    voice[:edge] *= np.linspace(0, 1, edge)
    voice[-edge:] *= np.linspace(1, 0, edge)
    return place(np.repeat(voice[:, None], 2, 1), start)


def station():
    walk = place(take("station-1-walk"), 0) * level((0, -6)) * rise(0.3, 1) * fall(14.5, 14.98)
    glass = place(take("station-2-window"), 14) * 1.25
    glass *= level((19.85, 0), (19.97, -14), (20.35, -14), (20.7, 0), (21.35, 0), (21.47, -9), (21.85, -9), (22.1, 0))
    glass *= rise(14.5, 14.98) * fall(28.1, 28.9)
    doors = place(take("station-3-doors"), 28) * 1.35 * rise(28.1, 28.9) * fall(41.1, 41.9)
    fire = place(take("station-4-fire"), 41) * level((50, 0), (50.02, 1)) * rise(41.1, 41.9)
    return walk + glass + doors + fire


def man():
    calm = breath("breath-1-calm", 0) * level((0, -13), (9, -12), (14, -10)) * fall(14.4, 14.6)
    afraid = breath("breath-2-afraid", 14.4) * level((14, -9), (22, -7), (23.2, -2), (28, -1)) * fall(28.45, 28.65)
    strain = breath("breath-3-strain", 28, 1.45)
    panic = breath("breath-4-panic", 40.5) * level((40.5, 0), (44.5, 1), (45.5, 5), (48.6, 4), (49.3, -2))
    return calm + afraid + strain + panic * fall(49.98, 50.05)


def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "dist/sound.wav")
    out.parent.mkdir(parents=True, exist_ok=True)
    mix = (station() + man()) * fall(50.9, 50.95)
    mix *= 0.92 / np.abs(mix).max()
    with wave.open(str(out), "wb") as file:
        file.setnchannels(2)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes((mix * 32767).round().astype("<i2").tobytes())
    print(out)


main()
