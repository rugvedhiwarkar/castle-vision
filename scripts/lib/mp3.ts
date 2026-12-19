import { createMp3Encoder } from 'wasm-media-encoders'

/** LAME VBR quality: 0 is best, 9 smallest; 2 keeps speech free of compression artefacts (low bitrates add a swish). */
const MP3_QUALITY = 2

/** Compresses mono samples (-1 to 1) to MP3. */
export async function toMp3(samples: Float32Array, sampleRate: number): Promise<Uint8Array> {
  const encoder = await createMp3Encoder()
  encoder.configure({ sampleRate, channels: 1, vbrQuality: MP3_QUALITY })
  const head = encoder.encode([samples]).slice()
  const tail = encoder.finalize().slice()
  const mp3 = new Uint8Array(head.length + tail.length)
  mp3.set(head)
  mp3.set(tail, head.length)
  return mp3
}
