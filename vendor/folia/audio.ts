import { audioBands, audioPower } from "./upstream/src/stores/motionSignals";

// Keep the player's own output path untouched. Browser/CORS restrictions may prevent capture.
export function observeAudio(audio: HTMLAudioElement | null, playing: boolean) {
  let context: AudioContext | undefined;
  let stream: MediaStream | undefined;
  const analyserRef: { current?: AnalyserNode } = {};
  try {
    if (audio && playing && "captureStream" in audio) {
      stream = (audio as HTMLAudioElement & { captureStream(): MediaStream }).captureStream();
      if (stream.getAudioTracks().length) {
        context = new AudioContext({ sampleRate: 44100 });
        const analyser = context.createAnalyser();
        analyser.fftSize = 2048;
        context.createMediaStreamSource(stream).connect(analyser);
        analyserRef.current = analyser;
      }
    }
  } catch {
    // Folia's idle path below also handles unavailable analyser data.
  }
  let frame = 0;
  function update() {
    frame = requestAnimationFrame(update);
    if (analyserRef.current && context?.state === "running" && !audio?.paused) {
      const bufferLength = analyserRef.current.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      analyserRef.current.getByteFrequencyData(dataArray);
      audioBands.spectrum?.set(dataArray);

      const getEnergy = (minHz: number, maxHz: number): number => {
        const start = Math.floor(minHz / 21.5);
        const end = Math.floor(maxHz / 21.5);
        let sum = 0;
        for (let index = start; index <= end; index += 1) {
          sum += dataArray[index];
        }
        const count = end - start + 1;
        return count > 0 ? sum / count : 0;
      };

      const bass = getEnergy(20, 150);
      const lowMid = getEnergy(150, 400);
      const mid = getEnergy(400, 1200);
      const vocal = getEnergy(1000, 3500);
      const treble = getEnergy(3500, 12000);

      const process = (value: number, boost = 2) => {
        const normalized = value / 255;
        return Math.pow(normalized, boost) * 255;
      };

      audioPower.set(process((bass + lowMid) / 2, 3));
      audioBands.bass.set(process(bass, 1.8));
      audioBands.lowMid.set(process(lowMid, 2));
      audioBands.mid.set(process(mid, 2));
      audioBands.vocal.set(process(vocal, 1.5));
      audioBands.treble.set(process(treble, 2));
    } else {
      const time = Date.now() / 2000;
      const breath = (Math.sin(time) + 1) * 20;
      audioPower.set(breath);
      audioBands.bass.set(breath);
      audioBands.lowMid.set(breath);
      audioBands.mid.set(breath);
      audioBands.vocal.set(breath);
      audioBands.treble.set(breath);
      audioBands.spectrum?.set(new Uint8Array(0));
    }
  }
  update();
  return () => {
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach((track) => track.stop());
    void context?.close();
  };
}
