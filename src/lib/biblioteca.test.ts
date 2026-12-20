import { describe, expect, it } from 'vitest'
import { acrescentar, carregar, criarMusica, exportar, importar, salvar } from './biblioteca'
import { CANTIGAS } from './cantigas'

function memoria() {
  const dados = new Map<string, string>()
  return { getItem: (k: string) => dados.get(k) ?? null, setItem: (k: string, v: string) => void dados.set(k, v) }
}

describe('biblioteca', () => {
  it('vem com as cantigas na primeira abertura e guarda as alterações', () => {
    const arm = memoria()
    const lista = carregar(arm)
    expect(lista).toHaveLength(CANTIGAS.length)
    salvar([...lista, criarMusica({ titulo: 'Nova', artista: '', letra: 'lá lá lá' }, 'x')], arm)
    expect(carregar(arm).map((m) => m.id)).toContain('x')
  })

  it('não recoloca as cantigas se o usuário apagou tudo', () => {
    const arm = memoria()
    salvar([], arm)
    expect(carregar(arm)).toEqual([])
  })

  it('exige título e letra', () => {
    expect(() => criarMusica({ titulo: ' ', artista: '', letra: 'x' })).toThrow('título')
    expect(() => criarMusica({ titulo: 'x', artista: '', letra: '\n' })).toThrow('letra')
  })

  it('importa .txt com "Título - Artista" na primeira linha', () => {
    const [m] = importar('Minha Canção - Fulano de Tal\r\nPrimeira linha\r\nSegunda linha', 'minha.txt')
    expect(m).toMatchObject({ titulo: 'Minha Canção', artista: 'Fulano de Tal', letra: 'Primeira linha\nSegunda linha' })
  })

  it('exporta e importa JSON de volta', () => {
    const json = exportar(CANTIGAS.slice(0, 2))
    const lista = importar(json, 'backup.json')
    expect(lista.map((m) => m.titulo)).toEqual(CANTIGAS.slice(0, 2).map((m) => m.titulo))
  })

  it('acrescentar não duplica por id nem por título+artista', () => {
    const base = CANTIGAS.slice(0, 1)
    const mesma = { ...base[0], letra: 'outra' }
    const outra = criarMusica({ titulo: 'Nova', artista: 'X', letra: 'lá' }, 'n1')
    expect(acrescentar(base, mesma)).toHaveLength(1)
    expect(acrescentar(base, outra)).toHaveLength(2)
  })
})
