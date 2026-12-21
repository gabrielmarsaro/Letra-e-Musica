/**
 * Passa o Whisper pelos áudios de avaliacao/saida, simulando as janelas do app, e guarda as
 * transcrições em avaliacao/saida/transcricoes-<nome>.json para o avaliar.ts.
 *
 * Uso: npx tsx avaliacao/transcrever.ts [modelo] [nome]
 * WHISPER='{"no_repeat_ngram_size":6}' acrescenta opções de geração para comparar.
 */
import { pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'
import fs from 'node:fs'
import path from 'node:path'
import { TAXA, volume } from '../src/lib/microfone'
import { JANELA_S, LIMIAR_SILENCIO, MINIMO_S, PASSO_MS } from '../src/lib/parametros'
import { OPCOES_WHISPER, transcrever } from '../src/lib/whisper'

const SAIDA = path.join(import.meta.dirname, 'saida')
const modelo = process.argv[2] ?? 'onnx-community/whisper-base'
const nome = process.argv[3] ?? 'base'

export interface Janela {
  t: number
  texto: string | null
}

const casos: { caso: string; duracao: number }[] = JSON.parse(
  fs.readFileSync(path.join(SAIDA, 'casos.json'), 'utf8'),
)
const arquivo = path.join(SAIDA, `transcricoes-${nome}.json`)
const resultado: Record<string, Janela[]> = fs.existsSync(arquivo) ? JSON.parse(fs.readFileSync(arquivo, 'utf8')) : {}

const opcoes = { ...OPCOES_WHISPER, ...JSON.parse(process.env.WHISPER ?? '{}') }
const asr = (await pipeline('automatic-speech-recognition', modelo, { dtype: 'q8' })) as AutomaticSpeechRecognitionPipeline

let feitos = 0
const inicio = Date.now()
for (const { caso, duracao } of casos) {
  if (resultado[caso]) continue
  const bruto = fs.readFileSync(path.join(SAIDA, `${caso}.f32`))
  const audio = new Float32Array(bruto.buffer, bruto.byteOffset, bruto.byteLength / 4)
  const janelas: Janela[] = []
  for (let t = PASSO_MS / 1000; t <= duracao; t += PASSO_MS / 1000) {
    const fim = Math.floor(t * TAXA)
    const trecho = audio.slice(Math.max(0, fim - JANELA_S * TAXA), fim)
    if (trecho.length < MINIMO_S * TAXA) continue
    if (volume(trecho.subarray(trecho.length - MINIMO_S * TAXA)) < LIMIAR_SILENCIO) {
      janelas.push({ t, texto: null })
      continue
    }
    janelas.push({ t, texto: await transcrever(asr, trecho, opcoes) })
  }
  resultado[caso] = janelas
  fs.writeFileSync(arquivo, JSON.stringify(resultado))
  feitos++
  console.log(`${feitos}/${casos.length} ${caso} (${((Date.now() - inicio) / 1000).toFixed(0)}s)`)
}
