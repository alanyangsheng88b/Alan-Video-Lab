"""48 kHz signed 16-bit WAV. Mono voice, stereo instrumental, exact equal lengths."""
from array import array
from math import exp, sqrt
from pathlib import Path
import sys
import wave


def read(path, channels):
    if path.is_symlink() or not path.is_file() or path.suffix.lower() != ".wav":
        raise ValueError("Choose a regular local WAV file")
    with wave.open(str(path), "rb") as f:
        n = f.getnframes()
        if (f.getframerate(), f.getsampwidth(), f.getnchannels()) != (48000, 2, channels):
            raise ValueError("Expected 48 kHz PCM16, mono voice and stereo music")
        if not 0 < n <= 60 * 48000 or n % 480:
            raise ValueError("Expected 10 ms to 60 s in 10 ms units")
        data = array("h", f.readframes(n))
        if sys.byteorder != "little":
            data.byteswap()
        if len(data) != n * channels:
            raise ValueError("Truncated WAV")
        return data


def envelope(voice):
    # 10 ms RMS bins, 320 ms hold window and a 60 ms Gaussian smoothing kernel.
    levels = []
    for i in range(0, len(voice), 480):
        rms = sqrt(sum(x*x for x in voice[i:i+480])/480)
        levels.append(min(1, max(0, (rms-50)/400)))
    held = [max(levels[max(0, i-16):i+16]) for i in range(len(levels))]
    kernel = [exp(-.5*(j/6)**2) for j in range(-24, 25)]
    total = sum(kernel)
    def reflected(j):
        index = j % (2*len(held))
        return held[min(index, 2*len(held)-1-index)]
    gains = []
    for i in range(len(held)):
        activity = sum(weight*reflected(i+j-24) for j, weight in enumerate(kernel))/total
        gains.append(10**((-2.5-5.5*activity)/20))
    return gains + [gains[-1]]


def write(path, signal):
    if sys.byteorder != "little":
        signal.byteswap()
    with wave.open(str(path), "wb") as f:
        f.setparams((2, 2, 48000, len(signal)//2, "NONE", ""))
        f.writeframes(signal.tobytes())


def mix(voice_path, music_path, folder):
    voice, music = read(voice_path, 1), read(music_path, 2)
    if len(music) != 2*len(voice):
        raise ValueError("Align both stems to the same duration first")
    gains = envelope(voice)
    track, result = array("h"), array("h")
    for i, sample in enumerate(voice):
        j, offset = divmod(i, 480)
        gain = gains[j]+(gains[j+1]-gains[j])*offset/480
        for pos in (2*i, 2*i+1):
            value = round(music[pos]*gain)
            out = sample+value
            if abs(out) >= 32767:
                raise ValueError("Clipping risk: lower input levels")
            track.append(value)
            result.append(out)
    folder.mkdir(mode=0o700)
    write(folder/"ducked.wav", track)
    write(folder/"mix.wav", result)


if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit("Usage: python3 server/mix-voice-bed.py voice.wav music.wav new-folder")
    mix(*map(Path, sys.argv[1:]))
