export const fileSampleRate = 16000
export const maxFileBytes = 150 * 1024 * 1024
export const maxFileSeconds = 60 * 60
export const maxChunkSamples = fileSampleRate * 24

// Prefer a quiet boundary near the end of each request.
export function chunkEnd(audio: Float32Array<ArrayBufferLike>[], start: number) {
  const length = audio[0].length
  const pause = pauseBoundary(audio, start, length)
  if (pause !== undefined) return pause
  if (length - start <= maxChunkSamples) return length
  const last = start + maxChunkSamples
  const window = fileSampleRate / 25
  let lowest = Infinity
  let boundary = last
  for (let end = last; end >= last - fileSampleRate * 4; end -= window) {
    let energy = 0
    for (const channel of audio) {
      for (let sample = end - window; sample < end; sample += 8) energy += channel[sample] ** 2
    }
    if (energy < lowest) {
      lowest = energy
      boundary = end
    }
  }
  return boundary
}

// A sustained pause is a better break than the lowest-energy frame on its own.
function pauseBoundary(audio: Float32Array<ArrayBufferLike>[], start: number, length: number) {
  const window = fileSampleRate / 25
  const pauseWindows = 12
  const earliest = start + fileSampleRate * 3
  const latest = Math.min(start + fileSampleRate * 16, length - fileSampleRate * 2)
  let quiet = 0
  let boundary: number | undefined
  for (let end = earliest; end <= latest; end += window) {
    let energy = 0
    for (const channel of audio) {
      for (let sample = end - window; sample < end; sample += 8) energy += channel[sample] ** 2
    }
    quiet = energy / (audio.length * window / 8) < 0.008 ** 2 ? quiet + 1 : 0
    if (quiet === pauseWindows) boundary = end - window * 6
  }
  return boundary
}

export function encodeFileChunk(audio: Float32Array<ArrayBufferLike>[], start: number, end: number) {
  const pcm = new ArrayBuffer((end - start) * 2)
  const data = new DataView(pcm)
  let nonSilent = false
  for (let sample = start; sample < end; sample++) {
    let sum = 0
    for (const channel of audio) sum += channel[sample]
    const value = Math.round(Math.max(-1, Math.min(1, sum / audio.length)) * 32767)
    data.setInt16((sample - start) * 2, value, true)
    if (value) nonSilent = true
  }
  return nonSilent ? pcm : undefined
}
