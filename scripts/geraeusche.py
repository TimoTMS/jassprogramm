"""Bereitet die Kartengeräusche in src/ui/geraeusche auf: weicher, gleich laut, ohne Stille am Anfang.

Nur nötig, wenn sich die Geräusche ändern. Braucht ffmpeg, numpy und das Paket «Casino Audio» von kenney.nl (CC0), entpackt:

    python3 scripts/geraeusche.py <Ordner mit card-*.ogg>
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

OUT = Path(__file__).parent.parent / 'src/ui/geraeusche'
RATE = 44100
# Quelle, Höhenabsenkung in dB ab 2,5 kHz, Tiefpass, Zielspitze. Die dumpfsten Aufnahmen klingen am ehesten nach Jassteppich.
SOUNDS = {
    'karte-1': ('card-slide-1', -6, 6500, 0.5), 'karte-2': ('card-slide-2', -6, 6500, 0.5),
    'karte-3': ('card-place-1', -6, 6500, 0.5), 'karte-4': ('card-slide-5', -7, 6000, 0.5),
    'mischen': ('card-shuffle', -10, 5000, 0.3),
}


def run(args: list[str], data: bytes = b'') -> bytes:
    return subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *args], input=data, capture_output=True, check=True).stdout


def soften(x: np.ndarray, strength: float) -> np.ndarray:
    """Drückt kurze Spitzen herunter, damit nichts knallt. Schaut 4 ms voraus."""
    peak = np.abs(x)
    n = int(0.004 * RATE)
    for _ in range(2):
        padded = np.pad(peak, n, mode='edge')
        peak = np.lib.stride_tricks.sliding_window_view(padded, 2 * n + 1).max(1)
        peak = np.convolve(np.pad(peak, n, mode='edge'), np.hanning(2 * n + 1) / np.hanning(2 * n + 1).sum(), 'valid')
    limit = np.percentile(peak, 75)
    return x * np.where(peak > limit, (limit / np.maximum(peak, 1e-9)) ** strength, 1)


def tighten(x: np.ndarray) -> np.ndarray:
    """Kürzt die Pausen zwischen den Mischbewegungen auf 50 ms, das Rascheln selbst bleibt unverändert."""
    n = RATE // 100
    quiet = np.array([np.abs(x[i:i + n]).max() for i in range(0, len(x), n)]) < 0.07
    parts, start = [], 0
    i = 0
    while i < len(quiet):
        end = i
        while end < len(quiet) and quiet[end]:
            end += 1
        if end - i > 5:
            parts.append(x[start:(i + 2) * n].copy())
            start = (end - 3) * n
        i = max(end, i + 1)
    parts.append(x[start:].copy())
    fade = n // 2
    for part in parts:
        part[:fade] *= np.linspace(0, 1, fade)
        part[-fade:] *= np.linspace(1, 0, fade)
    return np.concatenate(parts)


def knock(folder: str, source: str, level: float) -> np.ndarray:
    """Das Päckchen klopft auf den Tisch: eine Ablege-Aufnahme, tiefer und dumpfer."""
    raw = run(['-i', str(Path(folder) / f'{source}.ogg'), '-af',
               f'asetrate={int(RATE * 0.72)},aresample={RATE},highpass=f=70,lowpass=f=1800', '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'])
    x = soften(np.frombuffer(raw, np.float32), 0.3)
    top = int(np.abs(x).argmax())
    x = x[max(top - int(0.025 * RATE), 0):top + int(0.15 * RATE)].copy()
    x[:200] *= np.linspace(0, 1, 200)
    x[-2000:] *= np.linspace(1, 0, 2000)
    return x / np.abs(x).max() * level


def with_knocks(x: np.ndarray, folder: str) -> np.ndarray:
    """Hängt das Doppelklopfen an: zweimal kurz nacheinander, der zweite Schlag etwas leiser."""
    first, second = knock(folder, 'card-slide-2', 0.42), knock(folder, 'card-slide-1', 0.36)
    at, gap = len(x) + int(0.06 * RATE), int(0.22 * RATE)
    out = np.zeros(at + gap + len(second), np.float32)
    out[:len(x)] = x
    out[at:at + len(first)] += first
    out[at + gap:] += second
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (source, treble, lowpass, target) in SOUNDS.items():
        raw = run(['-i', str(Path(sys.argv[1]) / f'{source}.ogg'), '-af',
                   f'highpass=f=80,highshelf=f=2500:g={treble},lowpass=f={lowpass}', '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'])
        x = soften(np.frombuffer(raw, np.float32), 0.6 if name == 'mischen' else 0.35)
        x = x / np.abs(x).max()
        loud = np.where(np.abs(x) > 0.04)[0]
        # Beim Ablegen kommt der Aufschlag höchstens 60 ms nach dem Klick.
        start = max(loud[0] - RATE // 200, 0 if name == 'mischen' else int(np.abs(x).argmax()) - int(0.06 * RATE), 0)
        end = loud[-1] + int(0.06 * RATE) if name == 'mischen' else start + int(0.26 * RATE)
        x = x[start:end] * target
        if name == 'mischen':
            x = tighten(x / target) * target
        fade_in, fade_out = int(0.006 * RATE), int(0.05 * RATE)
        x[:fade_in] *= np.linspace(0, 1, fade_in)
        x[-fade_out:] *= np.linspace(1, 0, fade_out)
        if name == 'mischen':
            x = with_knocks(x, sys.argv[1])
        run(['-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', '-write_xing', '0',
             '-id3v2_version', '0', '-bitexact', str(OUT / f'{name}.mp3')], x.astype(np.float32).tobytes())


main()
