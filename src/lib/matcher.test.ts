import { describe, expect, it } from 'vitest'
import { CANTIGAS } from './cantigas'
import { IndiceDeLetras } from './matcher'
import { normalizar, similaridade } from './normalizar'

const indice = new IndiceDeLetras(CANTIGAS)

describe('normalizar', () => {
  it('remove acentos, pontuação e maiúsculas', () => {
    expect(normalizar('Ciranda, CIRANDINHA! Pôs-se a chorar…')).toBe('ciranda cirandinha pos se a chorar')
  })

  it('similaridade tolera pequenos erros', () => {
    expect(similaridade('cirandinha', 'sirandinha')).toBeGreaterThan(0.85)
    expect(similaridade('gato', 'rosa')).toBeLessThan(0.5)
  })
})

describe('IndiceDeLetras.buscar', () => {
  it('acha a música e a linha de um trecho exato', () => {
    const [melhor] = indice.buscar('o anel que tu me deste era vidro e se quebrou')
    expect(melhor.musica.id).toBe('ciranda-cirandinha')
    expect(melhor.score).toBeGreaterThan(0.9)
    expect(melhor.linha).toBe(5)
  })

  it('tolera erros de transcrição típicos de canto', () => {
    const [melhor, segundo] = indice.buscar('o cravo brigo com a roza de baixo duma sacada')
    expect(melhor.musica.id).toBe('o-cravo-e-a-rosa')
    expect(melhor.score).toBeGreaterThan(0.6)
    expect(melhor.score - segundo.score).toBeGreaterThan(0.3)
  })

  it('tolera palavras faltando e sobrando', () => {
    const [melhor] = indice.buscar('é como pode o peixe tão vivo viver fora da fria')
    expect(melhor.musica.id).toBe('peixe-vivo')
  })

  it('ignora trechos curtos demais', () => {
    expect(indice.buscar('o gato')).toEqual([])
  })

  it('não dá score alto a palavras soltas comuns', () => {
    const [melhor] = indice.buscar('que o de a e que o de a')
    expect(melhor.score).toBeLessThan(0.5)
  })

  it('não dá score alto a fala sem relação com as letras', () => {
    const [melhor] = indice.buscar('amanhã cedo eu preciso levar o carro na oficina')
    expect(melhor.score).toBeLessThan(0.5)
  })

  it('sempre devolve as músicas pedidas em incluir', () => {
    const resultados = indice.buscar('o anel que tu me deste era vidro', ['marcha-soldado'])
    expect(resultados.some((r) => r.musica.id === 'marcha-soldado')).toBe(true)
  })
})
