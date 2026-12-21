import type { AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'
import { describe, expect, it } from 'vitest'
import { transcrever } from './whisper'

const asr = (fn: () => unknown) => (async () => fn()) as unknown as AutomaticSpeechRecognitionPipeline
const audio = new Float32Array(16000)

describe('transcrever', () => {
  it('junta e limpa o texto devolvido pelo Whisper', async () => {
    expect(await transcrever(asr(() => ({ text: '  Ciranda, cirandinha ' })), audio)).toBe('Ciranda, cirandinha')
    expect(await transcrever(asr(() => [{ text: 'a' }, { text: 'b' }]), audio)).toBe('a b')
  })

  it('trata como janela vazia quando o Whisper não gera nenhum token', async () => {
    const vazio = asr(() => {
      throw new Error('token_ids must be a non-empty array of integers.')
    })
    expect(await transcrever(vazio, audio)).toBe('')
  })

  it('deixa passar os outros erros', async () => {
    const quebrado = asr(() => {
      throw new Error('modelo corrompido')
    })
    await expect(transcrever(quebrado, audio)).rejects.toThrow('modelo corrompido')
  })
})
