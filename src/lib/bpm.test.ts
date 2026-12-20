import { describe, expect, it } from 'vitest'
import { TAXA } from './microfone'
import { afinidadeBpm, estimarBpm } from './bpm'

function batidas(bpm: number, segundos: number, taxa = TAXA) {
  const audio = new Float32Array(taxa * segundos)
  const intervalo = (60 / bpm) * taxa
  for (let i = 0; i * intervalo < audio.length; i++) {
    const inicio = Math.floor(i * intervalo)
    for (let j = 0; j < taxa * 0.04 && inicio + j < audio.length; j++) {
      // Clique percussivo amortecido.
      audio[inicio + j] = Math.sin((2 * Math.PI * 180 * j) / taxa) * Math.exp(-j / (taxa * 0.01))
    }
  }
  return audio
}

describe('estimarBpm', () => {
  it.each([80, 100, 120, 140])('detecta %i BPM em cliques sintéticos (±4)', (bpm) => {
    const estimado = estimarBpm(batidas(bpm, 8))
    expect(estimado).not.toBeNull()
    // Pode cair no dobro/metade; aceitamos o mais próximo entre bpm, 2x e ½x.
    const opts = [bpm, bpm * 2, bpm / 2]
    const erro = Math.min(...opts.map((c) => Math.abs((estimado as number) - c)))
    expect(erro).toBeLessThanOrEqual(4)
  })

  it('devolve null em silêncio', () => {
    expect(estimarBpm(new Float32Array(TAXA * 3))).toBeNull()
  })
})

describe('afinidadeBpm', () => {
  it('é alta quando os BPMs batem e zero quando divergem', () => {
    expect(afinidadeBpm(120, 120)).toBeCloseTo(1, 1)
    expect(afinidadeBpm(120, 60)).toBeGreaterThan(0.8) // metade
    expect(afinidadeBpm(120, 180)).toBe(0)
    expect(afinidadeBpm(null, 120)).toBe(0)
  })
})
