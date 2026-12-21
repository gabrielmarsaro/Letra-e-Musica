import { describe, expect, it } from 'vitest'
import { criarReamostrador } from './microfone'

function senoide(taxa: number, hz: number, segundos: number) {
  return Float32Array.from({ length: taxa * segundos }, (_, i) => Math.sin((2 * Math.PI * hz * i) / taxa))
}

function blocos(audio: Float32Array, tamanho: number) {
  const lista: Float32Array[] = []
  for (let i = 0; i < audio.length; i += tamanho) lista.push(audio.subarray(i, i + tamanho))
  return lista
}

describe('criarReamostrador', () => {
  it('não mexe no áudio quando as taxas são iguais', () => {
    const bloco = new Float32Array([0.1, 0.2])
    expect(criarReamostrador(16000, 16000)(bloco)).toBe(bloco)
  })

  it.each([48000, 44100, 8000])('converte %i Hz para 16 kHz em blocos de 128, sem perder nem sobrar amostras', (taxa) => {
    const reamostrar = criarReamostrador(taxa, 16000)
    const saida = blocos(senoide(taxa, 220, 2), 128).flatMap((b) => [...reamostrar(b)])
    expect(Math.abs(saida.length - 32000)).toBeLessThanOrEqual(1)

    // A senoide de 220 Hz precisa continuar com 220 ciclos por segundo depois da conversão.
    let cruzamentos = 0
    for (let i = 1; i < saida.length; i++) if (saida[i - 1] < 0 && saida[i] >= 0) cruzamentos++
    expect(Math.abs(cruzamentos - 440)).toBeLessThanOrEqual(2)
  })
})
