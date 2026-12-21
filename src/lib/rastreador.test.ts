import { describe, expect, it } from 'vitest'
import { CANTIGAS } from './cantigas'
import { IndiceDeLetras } from './matcher'
import { avancar, ESTADO_INICIAL, type EstadoRastreador, type Evento } from './rastreador'
import type { Musica } from './tipos'

function simular(musicas: Musica[], janelas: string[]) {
  const indice = new IndiceDeLetras(musicas)
  let estado: EstadoRastreador = ESTADO_INICIAL
  const historico: { atual: string | null; linha: number | null; evento: Evento; candidato: string | null }[] = []
  for (const texto of janelas) {
    const incluir = estado.atual ? [estado.atual.musicaId] : []
    const r = avancar(estado, indice.buscar(texto, incluir))
    estado = r.estado
    historico.push({
      atual: estado.atual?.musicaId ?? null,
      linha: estado.atual?.linha ?? null,
      evento: r.evento,
      candidato: estado.candidato?.musicaId ?? null,
    })
  }
  return historico
}

describe('rastreador', () => {
  it('identifica de imediato um trecho muito claro', () => {
    const h = simular(CANTIGAS, ['o cravo brigou com a rosa debaixo de uma sacada'])
    expect(h[0]).toMatchObject({ atual: 'o-cravo-e-a-rosa', evento: 'identificou' })
  })

  it('com trecho duvidoso, espera a segunda confirmação para identificar', () => {
    const h = simular(CANTIGAS, ['soldado cabeça papel quartel', 'se não marcha direito vai preso pro quartel'])
    expect(h[0].atual).toBeNull()
    expect(h[0].candidato).toBe('marcha-soldado')
    expect(h[1]).toMatchObject({ atual: 'marcha-soldado', evento: 'identificou' })
  })

  it('acompanha a linha cantada dentro da música', () => {
    const h = simular(CANTIGAS, [
      'terezinha de jesus de uma queda foi ao chão',
      'acudiram três cavalheiros todos três chapéu na mão',
      'o terceiro foi aquele a quem tereza deu a mão',
    ])
    expect(h.map((x) => x.atual)).toEqual(Array(3).fill('terezinha-de-jesus'))
    expect(h.map((x) => x.linha)).toEqual([1, 3, 7])
  })

  it('não troca de música por uma janela isolada que aponta para outra', () => {
    const h = simular(CANTIGAS, [
      'ciranda cirandinha vamos todos cirandar',
      'vamos dar a meia volta volta e meia vamos dar',
      'marcha soldado cabeça de papel se não marchar direito',
      'o amor que tu me tinhas era pouco e se acabou',
    ])
    expect(h.map((x) => x.atual)).toEqual(Array(4).fill('ciranda-cirandinha'))
    expect(h[2].candidato).toBe('marcha-soldado')
    expect(h[3].candidato).toBeNull()
  })

  it('troca de música depois de duas janelas claras da nova', () => {
    const h = simular(CANTIGAS, [
      'ciranda cirandinha vamos todos cirandar',
      'o anel que tu me deste era vidro e se quebrou',
      'se essa rua se essa rua fosse minha',
      'eu mandava eu mandava ladrilhar com pedrinhas',
    ])
    expect(h.map((x) => x.atual)).toEqual([
      'ciranda-cirandinha',
      'ciranda-cirandinha',
      'ciranda-cirandinha',
      'se-essa-rua-fosse-minha',
    ])
    expect(h[2].candidato).toBe('se-essa-rua-fosse-minha')
    expect(h[3].evento).toBe('trocou')
    expect(h[3].linha).toBe(2)
  })

  it('com transcrições ruins da nova música, exige a terceira janela para trocar', () => {
    const h = simular(CANTIGAS, [
      'o anel que tu me deste era vidro e se quebrou',
      'com pedrinhas, com pedrinhas de rir e a gente, até o meu, até o meu amor passar.',
      'dentro dele, dentro dele, mas não é um jovem. Que porra, que porra, meu coração.',
      'que se chama, que se chama solidão, dentro dele, dentro dele morro um ángel, que voou',
    ])
    expect(h.slice(0, 3).map((x) => x.atual)).toEqual(Array(3).fill('ciranda-cirandinha'))
    expect(h[2].candidato).toBe('se-essa-rua-fosse-minha')
    expect(h[3]).toMatchObject({ atual: 'se-essa-rua-fosse-minha', evento: 'trocou' })
  })

  it('uma janela mal transcrita no meio não zera a confirmação (transcrições reais do Whisper)', () => {
    const h = simular(CANTIGAS, [
      'com pedrinhas, com pedrinhas de rir e a gente, até o meu, até o meu amor passar.',
      'Nasse, ou a, Nasse, ou a, de um bosque. Cisi-sama, Cisi-sama, solida-o.',
      'dentro dele, dentro dele, mas não é um jovem. Que porra, que porra, meu coração.',
    ])
    expect(h[0]).toMatchObject({ atual: null, candidato: 'se-essa-rua-fosse-minha' })
    expect(h[1]).toMatchObject({ atual: null, candidato: 'se-essa-rua-fosse-minha' })
    expect(h[2]).toMatchObject({ atual: 'se-essa-rua-fosse-minha', evento: 'identificou', linha: 7 })
  })

  it('esquece o candidato depois de janelas inconclusivas demais', () => {
    const h = simular(CANTIGAS, [
      'soldado cabeça papel quartel',
      'hoje o dia está bonito e eu vou passear',
      'obrigado por assistir o vídeo e se inscreva no canal',
      'amanhã cedo eu preciso levar o carro na oficina',
      'soldado cabeça papel quartel',
    ])
    expect(h.map((x) => x.candidato)).toEqual([
      'marcha-soldado',
      'marcha-soldado',
      'marcha-soldado',
      null,
      'marcha-soldado',
    ])
    expect(h.every((x) => x.atual === null)).toBe(true)
  })

  it('fala comum e alucinações do Whisper não identificam música nenhuma', () => {
    const h = simular(CANTIGAS, [
      'obrigado por assistir o vídeo e se inscreva no canal',
      'amanhã cedo eu preciso levar o carro na oficina',
      'que o de a e que o de a',
      'hoje o dia está bonito e eu vou passear com meu amor na rua',
      'legendas pela comunidade amara org',
    ])
    expect(h.every((x) => x.atual === null && x.candidato === null)).toBe(true)
  })

  it('silêncio no meio não zera a contagem da troca', () => {
    const h = simular(CANTIGAS, [
      'ciranda cirandinha vamos todos cirandar',
      'pirulito que bate bate pirulito que já bateu',
      '',
      'quem gosta de mim é ela quem gosta dela sou eu',
      'pirulito que bate bate pirulito que já bateu',
    ])
    expect(h[1].atual).toBe('ciranda-cirandinha')
    expect(h[3]).toMatchObject({ atual: 'pirulito-que-bate-bate', evento: 'trocou' })
  })

  it('não decide enquanto o trecho cantado existe nas duas músicas', () => {
    const musicas: Musica[] = [
      { id: 'a', titulo: 'A', artista: '', letra: 'Lá no alto da montanha\nTem um pé de laranjeira\nQue floresce o ano inteiro' },
      { id: 'b', titulo: 'B', artista: '', letra: 'Lá no alto da montanha\nMora a moça mais bonita\nQue dança a noite inteira' },
    ]
    const h = simular(musicas, [
      'lá no alto da montanha',
      'lá no alto da montanha',
      'mora a moça mais bonita que dança a noite inteira',
    ])
    expect(h[0].atual).toBeNull()
    expect(h[1].atual).toBeNull()
    expect(h[2]).toMatchObject({ atual: 'b', evento: 'identificou' })
  })
})
