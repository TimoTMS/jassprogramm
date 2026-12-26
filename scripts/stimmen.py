"""Erzeugt die gesprochenen Ansagen in src/ui/stimmen (Platz/Ansage.mp3).

Nur nötig, wenn sich Texte oder Stimmen ändern. Braucht ffmpeg, `pip install sherpa-onnx numpy` und das Modell
sherpa-onnx-supertonic-3-tts-int8-2026-05-11 (github.com/k2-fsa/sherpa-onnx/releases, tts-models), entpackt:

    python3 scripts/stimmen.py <Modellordner>
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
import sherpa_onnx

OUT = Path(__file__).parent.parent / 'src/ui/stimmen'
VOICES = [5, 6, 1, 9]  # du, Köbi, Vreni, Ruedi
SUITS = ['Eichel', 'Rosen', 'Schellen', 'Schilten']
RANKS = ['Sechs', 'Sieben', 'Acht', 'Neun', 'Banner', 'Under', 'Ober', 'König', 'Ass']
PLURALS = ['Sechser', 'Siebner', 'Achter', 'Neuner', 'Banner', 'Under', 'Ober', 'Könige', 'Ass']
SIZES = {3: 'Drei', 4: 'Vier', 5: 'Fünf', 6: 'Sechs', 7: 'Sieben', 8: 'Acht', 9: 'Neun'}

TEXTS = {
    'schiebe': 'Ich schiebe.', 'obenabe': 'Obenabe!', 'stoeck': 'Stöck!', 'match': 'Juhuuu! Ein Match!', 'stark': 'Stark!',
    'uneufe': 'Unne uffe!',  # so geschrieben, damit die Stimme nicht «neu» liest
    'slalom-oben': 'Slalom, oben beginnen.', 'slalom-unten': 'Slalom, unten beginnen.',
    **{f'trumpf-{i}': f'Trumpf {s}!' for i, s in enumerate(SUITS)},
    **{f'vier-{i}': f'Vier {r}.' for i, r in enumerate(PLURALS)},
    **{f'blatt-{n}': f'{s}blatt,' for n, s in SIZES.items()},
    **{f'folge-{i}-{r}': f'{s} bis {RANKS[r]}.' for i, s in enumerate(SUITS) for r in range(2, 9)},
}


def load(folder: Path) -> sherpa_onnx.OfflineTts:
    config = sherpa_onnx.OfflineTtsConfig()
    model = config.model.supertonic
    for part in ('duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder'):
        setattr(model, part, str(folder / f'{part}.int8.onnx'))
    model.tts_json = str(folder / 'tts.json')
    model.unicode_indexer = str(folder / 'unicode_indexer.bin')
    model.voice_style = str(folder / 'voice.bin')
    config.model.num_threads = 4
    return sherpa_onnx.OfflineTts(config)


def trim(x: np.ndarray, rate: int) -> np.ndarray:
    """Schneidet die Stille weg und blendet kurz ein und aus."""
    n = rate // 100
    level = np.array([np.sqrt((x[i:i + n] ** 2).mean()) for i in range(0, len(x) - n, n)])
    loud = np.where(level > level.max() * 0.03)[0]
    x = x[max(0, loud[0] - 3) * n:(loud[-1] + 7) * n].copy()
    fade = int(0.006 * rate)
    x[:fade] *= np.linspace(0, 1, fade)
    x[-6 * fade:] *= np.linspace(1, 0, 6 * fade)
    return x


def main() -> None:
    tts = load(Path(sys.argv[1]))
    for player, voice in enumerate(VOICES):
        (OUT / str(player)).mkdir(parents=True, exist_ok=True)
        for name, text in TEXTS.items():
            config = sherpa_onnx.GenerationConfig()
            config.sid, config.num_steps, config.extra = voice, 16, {'lang': 'de'}
            audio = tts.generate(text, config)
            x = trim(np.array(audio.samples, np.float32), audio.sample_rate)
            # Alle Ansagen gleich laut.
            x *= min(0.11 / np.sqrt((x[np.abs(x) > 0.02] ** 2).mean()), 0.9 / np.abs(x).max())
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(audio.sample_rate), '-ac', '1', '-i', '-',
                            '-ar', '24000', '-af', 'highpass=f=70', '-c:a', 'libmp3lame', '-b:a', '48k', '-write_xing', '0',
                            '-id3v2_version', '0', '-bitexact', str(OUT / str(player) / f'{name}.mp3')], input=x.tobytes(), check=True)


main()
