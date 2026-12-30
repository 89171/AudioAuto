class PcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.ratio = sampleRate / 16000
    this.filled = 0
    this.sum = 0
    this.samples = new Int16Array(1600)
    this.offset = 0
    this.energy = 0
  }

  process(inputs) {
    const channels = inputs[0]
    if (!channels?.length) return true
    for (let index = 0; index < channels[0].length; index++) {
      let value = 0
      for (const channel of channels) value += channel[index] / channels.length
      value = Math.max(-1, Math.min(1, value))
      let remaining = 1
      while (remaining > 1e-7) {
        const weight = Math.min(this.ratio - this.filled, remaining)
        this.sum += value * weight
        this.filled += weight
        remaining -= weight
        if (this.filled + 1e-7 < this.ratio) continue
        const sample = this.sum / this.ratio
        this.samples[this.offset++] = Math.round(sample * 32767)
        this.energy += sample * sample
        this.sum = this.filled = 0
        if (this.offset !== this.samples.length) continue
        this.port.postMessage({
          pcm: this.samples.buffer,
          level: Math.sqrt(this.energy / this.samples.length)
        }, [this.samples.buffer])
        this.samples = new Int16Array(1600)
        this.offset = this.energy = 0
      }
    }
    return true
  }
}

registerProcessor('autotext-pcm', PcmProcessor)
