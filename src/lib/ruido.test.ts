/**
 * Regressão com transcrições reais do Whisper em áudios de festa e sem canto.
 * Se avaliacao/saida/transcricoes-base.json não existir, o bloco é pulado.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CANTIGAS } from './cantigas'
import { IndiceDeLetras } from './matcher'
import { avancar, ESTADO_INICIAL } from './rastreador'

const arquivo = path.join(import.meta.dirname, '../../avaliacao/saida/transcricoes-base.json')
const casosArquivo = path.join(import.meta.dirname, '../../avaliacao/saida/casos.json')

const temDados = fs.existsSync(arquivo) && fs.existsSync(casosArquivo)

describe.skipIf(!temDados)('em áudios de avaliação', () => {
  const indice = new IndiceDeLetras(CANTIGAS)
  const transcricoes: Record<string, { t: number; texto: string | null }[]> = JSON.parse(
    fs.readFileSync(arquivo, 'utf8'),
  )
  const casos: { caso: string; cenario: string; musicas: { id: string; inicio: number; fim: number }[] }[] =
    JSON.parse(fs.readFileSync(casosArquivo, 'utf8'))

  it('não identifica música nenhuma quando não há canto', () => {
    for (const caso of casos.filter((c) => c.cenario.startsWith('sem_canto'))) {
      let estado = ESTADO_INICIAL
      for (const { texto } of transcricoes[caso.caso] ?? []) {
        if (texto) estado = avancar(estado, indice.buscar(texto, estado.atual ? [estado.atual.musicaId] : [])).estado
        expect(estado.atual, caso.caso).toBeNull()
      }
    }
  })

  it('no áudio limpo, identifica A e troca para B em todos os pares', () => {
    for (const caso of casos.filter((c) => c.cenario === 'limpo')) {
      let estado = ESTADO_INICIAL
      const vistas = new Set<string>()
      for (const { texto } of transcricoes[caso.caso] ?? []) {
        if (!texto) continue
        estado = avancar(estado, indice.buscar(texto, estado.atual ? [estado.atual.musicaId] : [])).estado
        if (estado.atual) vistas.add(estado.atual.musicaId)
      }
      expect(vistas.has(caso.musicas[0].id), caso.caso).toBe(true)
      expect(vistas.has(caso.musicas[1].id), caso.caso).toBe(true)
    }
  })
})
