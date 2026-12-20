import type { AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'

// Sem limite de tokens, uma alucinação repetitiva ("d-d-d-d…") segura o Whisper por dezenas de segundos.
export const OPCOES_WHISPER = { language: 'portuguese', task: 'transcribe', max_new_tokens: 64 } as const

/** Transcreve uma janela; devolve '' quando o Whisper não consegue gerar nada para ela. */
export async function transcrever(
  asr: AutomaticSpeechRecognitionPipeline,
  audio: Float32Array,
  opcoes: Record<string, unknown> = OPCOES_WHISPER,
): Promise<string> {
  try {
    const saida = await asr(audio, opcoes)
    return (Array.isArray(saida) ? saida.map((s) => s.text).join(' ') : saida.text).trim()
  } catch (e) {
    // Em janelas só de ruído o Whisper às vezes não gera nenhum token e o Transformers.js lança erro.
    if (e instanceof Error && e.message.includes('token_ids must be a non-empty array')) return ''
    throw e
  }
}
