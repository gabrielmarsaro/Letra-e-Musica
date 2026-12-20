const CHAVE = 'vagalume.apikey'

type Armazenamento = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Chave da API do Vagalume: a do ambiente de build, ou a que o usuário salvou no aparelho. */
export function lerChave(arm: Armazenamento = localStorage): string {
  const salva = arm.getItem(CHAVE)?.trim()
  if (salva) return salva
  return (import.meta.env.VITE_VAGALUME_API_KEY as string | undefined)?.trim() ?? ''
}

export function salvarChave(chave: string, arm: Armazenamento = localStorage): void {
  const limpa = chave.trim()
  if (limpa) arm.setItem(CHAVE, limpa)
  else arm.removeItem(CHAVE)
}
