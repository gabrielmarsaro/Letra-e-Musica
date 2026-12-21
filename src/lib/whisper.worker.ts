import { pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'
import { transcrever } from './whisper'

// Multilíngue e quantizado: ~250 MB baixados uma vez e guardados no cache do aparelho.
// Escolhido em vez do whisper-base por reconhecer melhor o canto com conversa e festa por cima
// (medido em avaliacao/: 35 vs 29 identificações, e mais trocas, sem falsos positivos).
const MODELO = 'onnx-community/whisper-small'

export type MensagemParaWorker = { tipo: 'carregar' } | { tipo: 'transcrever'; audio: Float32Array }

export type MensagemDoWorker =
  | { tipo: 'progresso'; arquivo: string; carregado: number; total: number }
  | { tipo: 'pronto' }
  | { tipo: 'texto'; texto: string }
  | { tipo: 'erro'; mensagem: string }

const enviar = (m: MensagemDoWorker) => self.postMessage(m)

let asr: Promise<AutomaticSpeechRecognitionPipeline> | null = null

function carregar() {
  asr ??= pipeline('automatic-speech-recognition', MODELO, {
    device: 'wasm',
    dtype: 'q8',
    progress_callback: (p) => {
      if (p.status === 'progress') {
        enviar({ tipo: 'progresso', arquivo: p.file, carregado: p.loaded, total: p.total })
      }
    },
  }) as Promise<AutomaticSpeechRecognitionPipeline>
  return asr
}

self.onmessage = async ({ data }: MessageEvent<MensagemParaWorker>) => {
  try {
    if (data.tipo === 'carregar') {
      await carregar()
      enviar({ tipo: 'pronto' })
    } else {
      enviar({ tipo: 'texto', texto: await transcrever(await carregar(), data.audio) })
    }
  } catch (e) {
    asr = null
    enviar({ tipo: 'erro', mensagem: e instanceof Error ? e.message : String(e) })
  }
}
