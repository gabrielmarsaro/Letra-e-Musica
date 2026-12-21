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
    let fonte: MediaStreamAudioSourceNode
    try {
      this.ctx = new AudioContext({ sampleRate: TAXA })
      fonte = this.ctx.createMediaStreamSource(this.stream)
    } catch {
      // Alguns motores não ligam o microfone a um contexto com taxa diferente da do aparelho.
      void this.ctx?.close()
      this.ctx = new AudioContext()
      fonte = this.ctx.createMediaStreamSource(this.stream)
    }
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))
    try {
      await this.ctx.audioWorklet.addModule(url)
    } finally {
      URL.revokeObjectURL(url)
    }
    const reamostrar = criarReamostrador(this.ctx.sampleRate, TAXA)
    const captura = new AudioWorkletNode(this.ctx, 'captura')
    captura.port.onmessage = (e: MessageEvent<Float32Array>) => this.empurrar(reamostrar(e.data))
    // O nó só é processado se estiver ligado à saída; o ganho zero evita eco no alto-falante.
    const mudo = this.ctx.createGain()
    mudo.gain.value = 0
    fonte.connect(captura).connect(mudo).connect(this.ctx.destination)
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

/** Converte blocos contínuos de áudio de uma taxa para outra, guardando o estado entre blocos. */
export function criarReamostrador(entrada: number, saida: number): (bloco: Float32Array) => Float32Array {
  if (entrada === saida) return (bloco) => bloco
  const passo = entrada / saida
  let proximo = passo
  let lidos = 0
  let soma = 0
  let n = 0
  return (bloco) => {
    const resultado: number[] = []
    for (const x of bloco) {
      soma += x
      n++
      lidos++
      if (lidos >= proximo) {
        const media = soma / n
        while (lidos >= proximo) {
          resultado.push(media)
          proximo += passo
        }
        soma = 0
        n = 0
      }
    }
    return Float32Array.from(resultado)
  }
}

export function volume(audio: Float32Array): number {
  let soma = 0
  for (const x of audio) soma += x * x
  return Math.sqrt(soma / (audio.length || 1))
}
