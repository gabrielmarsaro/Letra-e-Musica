/**
 * Mede, por cenário de ruído, se o app identifica a música A, se troca para a B e quantas
 * vezes mostra uma música errada, usando as transcrições guardadas pelo transcrever.ts.
 *
 * Uso: npx tsx avaliacao/avaliar.ts [nome]
 */
import fs from 'node:fs'
import path from 'node:path'
import { CANTIGAS } from '../src/lib/cantigas'
import { IndiceDeLetras } from '../src/lib/matcher'
import { avancar, ESTADO_INICIAL } from '../src/lib/rastreador'
import type { Janela } from './transcrever'

const SAIDA = path.join(import.meta.dirname, 'saida')
const nome = process.argv[2] ?? 'base'

interface Caso {
  caso: string
  cenario: string
  musicas: { id: string; inicio: number; fim: number }[]
}

const casos: Caso[] = JSON.parse(fs.readFileSync(path.join(SAIDA, 'casos.json'), 'utf8'))
const transcricoes: Record<string, Janela[]> = JSON.parse(
  fs.readFileSync(path.join(SAIDA, `transcricoes-${nome}.json`), 'utf8'),
)
const indice = new IndiceDeLetras(CANTIGAS)

interface Medida {
  tempoA: number | null
  tempoB: number | null
  erradas: number
}

function medir(caso: Caso, janelas: Janela[]): Medida {
  if (!caso.musicas.length) {
    let estado = ESTADO_INICIAL
    let erradas = 0
    for (const { texto } of janelas) {
      if (texto !== null) estado = avancar(estado, indice.buscar(texto, estado.atual ? [estado.atual.musicaId] : [])).estado
      if (estado.atual) erradas++
    }
    return { tempoA: null, tempoB: null, erradas }
  }
  const [a, b] = caso.musicas
  let estado = ESTADO_INICIAL
  let tempoA: number | null = null
  let tempoB: number | null = null
  let erradas = 0
  for (const { t, texto } of janelas) {
    if (texto !== null) {
      estado = avancar(estado, indice.buscar(texto, estado.atual ? [estado.atual.musicaId] : [])).estado
    }
    const atual = estado.atual?.musicaId
    if (atual === a.id && tempoA === null && t <= b.inicio + 3) tempoA = t - a.inicio
    if (atual === b.id && tempoB === null && t >= b.inicio) tempoB = t - b.inicio
    // Mostrar a música B antes de ela começar, ou qualquer outra música, é erro.
    if (atual && (atual !== a.id && atual !== b.id || (atual === b.id && t < b.inicio))) erradas++
  }
  return { tempoA, tempoB, erradas }
}

const porCenario = new Map<string, Medida[]>()
for (const caso of casos) {
  const janelas = transcricoes[caso.caso]
  if (!janelas) continue
  const lista = porCenario.get(caso.cenario) ?? []
  lista.push(medir(caso, janelas))
  porCenario.set(caso.cenario, lista)
}

const media = (xs: number[]) => (xs.length ? (xs.reduce((s, x) => s + x, 0) / xs.length).toFixed(1) + 's' : '—')
const linhas = [...porCenario].map(([cenario, ms]) => ({
  cenario,
  'achou A': `${ms.filter((m) => m.tempoA !== null).length}/${ms.length}`,
  'tempo A': media(ms.flatMap((m) => (m.tempoA === null ? [] : [m.tempoA]))),
  'trocou p/ B': `${ms.filter((m) => m.tempoB !== null).length}/${ms.length}`,
  'tempo B': media(ms.flatMap((m) => (m.tempoB === null ? [] : [m.tempoB]))),
  'janelas erradas': ms.reduce((s, m) => s + m.erradas, 0),
}))
console.table(linhas)
const total = [...porCenario.values()].flat()
console.log(
  `TOTAL achou A ${total.filter((m) => m.tempoA !== null).length}/${total.length}, ` +
    `trocou ${total.filter((m) => m.tempoB !== null).length}/${total.length}, ` +
    `janelas erradas ${total.reduce((s, m) => s + m.erradas, 0)}`,
)
