from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from array import array
import sys
import wave
import unittest

SCRIPT = Path(__file__).resolve().parents[1]/"server"/"mix-voice-bed.py"


def wav(path, data, channels):
    with wave.open(str(path), "wb") as file:
        file.setparams((channels, 2, 48000, len(data)//channels, "NONE", ""))
        file.writeframes(array("h", data).tobytes())


class TestVoiceBed(unittest.TestCase):
    def test_music_yields_to_speech_and_recovers(self):
        with TemporaryDirectory() as temp:
            d = Path(temp)
            v, m = d/"voice.wav", d/"score.wav"
            wav(v, [1500]*48000 + [0]*48000, 1)
            wav(m, [2000]*192000, 2)
            run([sys.executable, SCRIPT, v, m, d/"finished"], check=True)
            with wave.open(str(d/"finished"/"mix.wav"), "rb") as f:
                self.assertEqual(f.getnframes(),96000)
                data = array("h", f.readframes(96000))
                self.assertAlmostEqual(data[48000]-1500, 2000*10**(-8/20), delta=1)
                self.assertAlmostEqual(data[144000], 2000*10**(-2.5/20), delta=1)
            wav(v, [32700]*96000, 1)
            failure = run([sys.executable, SCRIPT, v, m, d/"clipped"], capture_output=True)
            self.assertNotEqual(failure.returncode, 0)
            self.assertIn(b"Clipping risk", failure.stderr)
            self.assertFalse((d/"clipped").exists())


if __name__ == "__main__":
    unittest.main()
