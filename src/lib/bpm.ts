import { TAXA } from './microfone'

/**
 * Estima o andamento (BPM) pelo fluxo de energia do áudio.
 * Bom o bastante para desempatar músicas; não substitui um metrônomo.
 */
export function estimarBpm(audio: Float32Array, taxa = TAXA): number | null {
  if (audio.length < taxa * 2) return null

  // Envelope: RMS por janela de 20 ms.
  const passo = Math.max(1, Math.floor(taxa * 0.02))
  const env = new Float64Array(Math.floor(audio.length / passo))
  for (let i = 0, k = 0; k < env.length; i += passo, k++) {
    let s = 0
    for (let j = 0; j < passo; j++) {
      const v = audio[i + j] ?? 0
      s += v * v
    }
    env[k] = Math.sqrt(s / passo)
  }

  // Derivada positiva (inícios de batida).
  const onset = new Float64Array(env.length)
  for (let i = 1; i < env.length; i++) onset[i] = Math.max(0, env[i] - env[i - 1])

  // Autocorrelação na faixa 60–180 BPM.
  const minLag = Math.floor(60 / 180 / 0.02) // ~16,7 ≈ 180 BPM
  const maxLag = Math.floor(60 / 60 / 0.02) // 50 ≈ 60 BPM
  let melhor = 0
  let melhorLag = 0
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0
    for (let i = lag; i < onset.length; i++) s += onset[i] * onset[i - lag]
    if (s > melhor) {
      melhor = s
      melhorLag = lag
    }
  }
  if (!melhorLag || melhor < 1e-8) return null
  const bpm = 60 / (melhorLag * 0.02)
  return Math.round(bpm)
}

/** Quanto um BPM medido "bate" com o BPM cadastrado da música (0 a 1). */
export function afinidadeBpm(medido: number | null, daMusica: number | null | undefined): number {
  if (!medido || !daMusica || daMusica <= 0) return 0
  // Aceita o dobro/metade (marcar 2x ou 1/2x é comum em detectores simples).
  const candidatos = [daMusica, daMusica * 2, daMusica / 2]
  let melhor = Infinity
  for (const c of candidatos) melhor = Math.min(melhor, Math.abs(medido - c) / c)
  if (melhor >= 0.12) return 0
  return 1 - melhor / 0.12
}
