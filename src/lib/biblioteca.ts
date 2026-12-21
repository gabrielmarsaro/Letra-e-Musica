import { CANTIGAS } from './cantigas'
import type { Musica } from './tipos'

const CHAVE = 'letras.v1'

type Armazenamento = Pick<Storage, 'getItem' | 'setItem'>

export function carregar(arm: Armazenamento = localStorage): Musica[] {
  const salvo = arm.getItem(CHAVE)
  if (salvo === null) {
    salvar(CANTIGAS, arm)
    return [...CANTIGAS]
  }
  try {
    const lista = JSON.parse(salvo)
    return Array.isArray(lista) ? lista.filter(valida) : []
  } catch {
    return []
  }
}

export function salvar(musicas: Musica[], arm: Armazenamento = localStorage): void {
  arm.setItem(CHAVE, JSON.stringify(musicas))
}

function valida(m: unknown): m is Musica {
  const x = m as Musica
  return !!x && typeof x.id === 'string' && typeof x.titulo === 'string' && typeof x.letra === 'string'
}

export function criarMusica(dados: Omit<Musica, 'id'>, id: string = crypto.randomUUID()): Musica {
  const titulo = dados.titulo.trim()
  const letra = dados.letra.trim()
  if (!titulo) throw new Error('Informe o título da música.')
  if (!letra) throw new Error('Informe a letra da música.')
  const bpm = normalizarBpm(dados.bpm)
  return { id, titulo, artista: dados.artista.trim(), letra, ...(bpm ? { bpm } : {}) }
}

function normalizarBpm(bpm: unknown): number | undefined {
  const n = typeof bpm === 'number' ? bpm : Number(bpm)
  if (!Number.isFinite(n) || n < 40 || n > 240) return undefined
  return Math.round(n)
}

/**
 * Aceita um JSON exportado pelo app (lista de músicas) ou um .txt com
 * "Título - Artista" na primeira linha e a letra a seguir.
 */
export function importar(conteudo: string, nomeArquivo: string): Musica[] {
  if (nomeArquivo.toLowerCase().endsWith('.json')) {
    const lista = JSON.parse(conteudo)
    if (!Array.isArray(lista)) throw new Error('O JSON precisa ser uma lista de músicas.')
    return lista.map((m) => criarMusica({ titulo: m.titulo ?? '', artista: m.artista ?? '', letra: m.letra ?? '' }))
  }
  const [cabecalho, ...resto] = conteudo.replace(/\r\n/g, '\n').split('\n')
  const [titulo, ...artista] = cabecalho.split(' - ')
  return [criarMusica({ titulo, artista: artista.join(' - '), letra: resto.join('\n') })]
}

export function exportar(musicas: Musica[]): string {
  return JSON.stringify(
    musicas.map(({ titulo, artista, letra }) => ({ titulo, artista, letra })),
    null,
    2,
  )
}

/** Acrescenta a música se ainda não existir (mesmo id, ou mesmo título+artista). */
export function acrescentar(musicas: Musica[], nova: Musica): Musica[] {
  const chave = `${nova.titulo}\0${nova.artista}`.toLocaleLowerCase('pt-BR')
  if (musicas.some((m) => m.id === nova.id || `${m.titulo}\0${m.artista}`.toLocaleLowerCase('pt-BR') === chave)) {
    return musicas
  }
  return [...musicas, nova]
}
