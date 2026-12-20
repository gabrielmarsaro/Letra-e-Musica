import { describe, expect, it } from 'vitest'
import { lerChave, salvarChave } from './chave'

function memoria(inicial: Record<string, string> = {}) {
  const dados = new Map(Object.entries(inicial))
  return {
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => void dados.set(k, v),
    removeItem: (k: string) => void dados.delete(k),
  }
}

describe('chave Vagalume', () => {
  it('lê e apaga a chave salva no aparelho', () => {
    const arm = memoria()
    expect(lerChave(arm)).toBe('')
    salvarChave('  abc  ', arm)
    expect(lerChave(arm)).toBe('abc')
    salvarChave(' ', arm)
    expect(lerChave(arm)).toBe('')
  })
})
