export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export function palavras(texto: string): string[] {
  const n = normalizar(texto)
  return n ? n.split(' ') : []
}

export function similaridade(a: string, b: string): number {
  if (a === b) return 1
  const maior = Math.max(a.length, b.length)
  if (!maior) return 1
  if (Math.abs(a.length - b.length) / maior > 0.5) return 0
  let anterior = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const atual = [i]
    for (let j = 1; j <= b.length; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1
      atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + custo)
    }
    anterior = atual
  }
  return 1 - anterior[b.length] / maior
}
