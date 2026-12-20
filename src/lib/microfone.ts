export const TAXA = 16000

const WORKLET = `
class Captura extends AudioWorkletProcessor {
  process(inputs) {
    const canal = inputs[0] && inputs[0][0]
    if (canal) this.port.postMessage(canal.slice(0))
    return true
  }
}
registerProcessor('captura', Captura)
`

/** Mantém sempre os últimos `segundos` de áudio do microfone, em mono a 16 kHz. */
export class Microfone {
  private readonly buffer: Float32Array
  private preenchido = 0
  private ctx?: AudioContext
  private stream?: MediaStream

  constructor(segundos: number) {
    this.buffer = new Float32Array(TAXA * segundos)
  }

  async iniciar(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true },
    })
    this.ctx = new AudioContext({ sampleRate: TAXA })
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))
    try {
      await this.ctx.audioWorklet.addModule(url)
    } finally {
      URL.revokeObjectURL(url)
    }
    const captura = new AudioWorkletNode(this.ctx, 'captura')
    captura.port.onmessage = (e: MessageEvent<Float32Array>) => this.empurrar(e.data)
    // O nó só é processado se estiver ligado à saída; o ganho zero evita eco no alto-falante.
    const mudo = this.ctx.createGain()
    mudo.gain.value = 0
    this.ctx.createMediaStreamSource(this.stream).connect(captura).connect(mudo).connect(this.ctx.destination)
    this.preenchido = 0
  }

  private empurrar(bloco: Float32Array) {
    const cap = this.buffer.length
    if (bloco.length >= cap) {
      this.buffer.set(bloco.subarray(bloco.length - cap))
    } else {
      this.buffer.copyWithin(0, bloco.length)
      this.buffer.set(bloco, cap - bloco.length)
    }
    this.preenchido = Math.min(cap, this.preenchido + bloco.length)
  }

  janela(): Float32Array {
    return this.buffer.slice(this.buffer.length - this.preenchido)
  }

  parar(): void {
    this.stream?.getTracks().forEach((t) => t.stop())
    void this.ctx?.close()
    this.ctx = undefined
    this.stream = undefined
  }
}

export function volume(audio: Float32Array): number {
  let soma = 0
  for (const x of audio) soma += x * x
  return Math.sqrt(soma / (audio.length || 1))
}
