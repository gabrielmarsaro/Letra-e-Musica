import { afinidadeBpm } from './bpm'
import { palavras, similaridade } from './normalizar'
import type { Musica } from './tipos'

/** Quanto o BPM medido pode empurrar o score (só desempatar; a letra continua mandando). */
const BONUS_BPM = 0.08

export interface Resultado {
  musica: Musica
  /** Fração do trecho transcrito que bateu com a letra, de 0 a 1. */
  score: number
  /** Linha da letra onde o trecho termina. */
  linha: number
}

interface MusicaIndexada {
  musica: Musica
  palavras: string[]
  linhaDaPalavra: number[]
  trigramas: Set<string>
}

const MIN_PALAVRAS = 3
const MAX_CANDIDATOS = 15
const SIMILARIDADE_MINIMA = 0.7
const PENALIDADE = 0.5

// Palavras curtas ("o", "de", "que") aparecem em toda letra e não devem decidir a música sozinhas.
const peso = (palavra: string) => Math.min(1, palavra.length / 4)

function trigramas(lista: string[]): Set<string> {
  const conjunto = new Set<string>()
  for (const p of lista) {
    const s = ` ${p} `
    for (let i = 0; i + 3 <= s.length; i++) conjunto.add(s.slice(i, i + 3))
  }
  return conjunto
}

export function linhasDaLetra(letra: string): string[] {
  return letra.split('\n').map((l) => l.trim()).filter(Boolean)
}

function indexar(musica: Musica): MusicaIndexada {
  const lista: string[] = []
  const linhaDaPalavra: number[] = []
  linhasDaLetra(musica.letra).forEach((linha, i) => {
    for (const p of palavras(linha)) {
      lista.push(p)
      linhaDaPalavra.push(i)
    }
  })
  return { musica, palavras: lista, linhaDaPalavra, trigramas: trigramas(lista) }
}

export class IndiceDeLetras {
  private readonly musicas: MusicaIndexada[]

  constructor(musicas: Musica[]) {
    this.musicas = musicas.map(indexar)
  }

  /**
   * Procura o trecho transcrito nas letras, tolerando palavras erradas, faltando ou sobrando.
   * As músicas em `incluir` sempre recebem score, mesmo fora dos melhores candidatos.
   * Se `bpm` vier do microfone, músicas com andamento parecido ganham um empurrãozinho.
   */
  buscar(texto: string, incluir: string[] = [], bpm: number | null = null): Resultado[] {
    const consulta = palavras(texto)
    if (consulta.length < MIN_PALAVRAS) return []

    const triConsulta = trigramas(consulta)
    const candidatos = this.musicas
      .map((m) => {
        let comuns = 0
        for (const t of triConsulta) if (m.trigramas.has(t)) comuns++
        return { m, sobreposicao: comuns / triConsulta.size }
      })
      .sort((a, b) => b.sobreposicao - a.sobreposicao)
    const escolhidos = new Set(candidatos.slice(0, MAX_CANDIDATOS).map((c) => c.m))
    for (const m of this.musicas) if (incluir.includes(m.musica.id)) escolhidos.add(m)

    const cache = new Map<string, number>()
    const sim = (a: string, b: string) => {
      const chave = `${a}|${b}`
      let v = cache.get(chave)
      if (v === undefined) {
        v = similaridade(a, b)
        cache.set(chave, v)
      }
      return v
    }
    const maximo = consulta.reduce((s, p) => s + 2 * peso(p), 0)

    return [...escolhidos]
      .map((m) => {
        const { melhor, fim } = alinhar(consulta, m.palavras, sim)
        const letra = Math.min(1, melhor / maximo)
        const ritmo = BONUS_BPM * afinidadeBpm(bpm, m.musica.bpm)
        return {
          musica: m.musica,
          // O BPM entra no ranking (desempate), sem estourar o teto do score da letra.
          score: Math.min(1, letra + ritmo),
          ritmo,
          linha: fim >= 0 ? m.linhaDaPalavra[fim] : 0,
        }
      })
      .sort((a, b) => b.score - a.score || b.ritmo - a.ritmo)
      .map(({ ritmo: _ritmo, ...r }) => r)
  }
}

/** Alinhamento local (Smith-Waterman) entre palavras, com casamento aproximado. */
function alinhar(
  consulta: string[],
  letra: string[],
  sim: (a: string, b: string) => number,
): { melhor: number; fim: number } {
  let anterior = new Float64Array(letra.length + 1)
  let atual = new Float64Array(letra.length + 1)
  let melhor = 0
  let fim = -1
  for (let i = 1; i <= consulta.length; i++) {
    const q = consulta[i - 1]
    const pq = peso(q)
    atual[0] = 0
    for (let j = 1; j <= letra.length; j++) {
      const s = sim(q, letra[j - 1])
      const casamento = s >= SIMILARIDADE_MINIMA ? 2 * s * pq : -PENALIDADE
      const v = Math.max(
        0,
        anterior[j - 1] + casamento,
        anterior[j] - PENALIDADE,
        atual[j - 1] - PENALIDADE,
      )
      atual[j] = v
      if (v > melhor) {
        melhor = v
        fim = j - 1
      }
    }
    ;[anterior, atual] = [atual, anterior]
  }
  return { melhor, fim }
}
