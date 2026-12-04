// AudioWorkletProcessor: downsamples mic audio to 16kHz 16-bit PCM in ~100ms chunks
// and reports real-time RMS amplitude for Hybrid VAD + waveform visualization.
class PcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetRate = 16000;
    this.chunkSamples = 1600; // 100ms at 16kHz
    this.buffer = new Int16Array(this.chunkSamples);
    this.offset = 0;
    this.resampleFrac = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) return true;

    const channel = input[0];
    const ratio = sampleRate / this.targetRate;

    // Compute RMS for UI meter + client-side VAD
    let sumSq = 0;
    for (let i = 0; i < channel.length; i++) {
      sumSq += channel[i] * channel[i];
    }
    const rms = Math.sqrt(sumSq / channel.length);

    let idx = this.resampleFrac;
    while (idx < channel.length) {
      const i0 = Math.floor(idx);
      const i1 = Math.min(i0 + 1, channel.length - 1);
      const frac = idx - i0;
      const sample = channel[i0] * (1 - frac) + channel[i1] * frac;
      const clamped = Math.max(-1, Math.min(1, sample));
      this.buffer[this.offset++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;

      if (this.offset >= this.chunkSamples) {
        const copy = new Int16Array(this.buffer);
        this.port.postMessage({ type: 'pcm', buffer: copy.buffer, rms }, [copy.buffer]);
        this.offset = 0;
      }
      idx += ratio;
    }
    this.resampleFrac = idx - channel.length;
    return true;
  }
}

registerProcessor('pcm-processor', PcmProcessor);
