import { afterEach, describe, expect, it, vi } from 'vitest'
import { baixarLetra, buscarPorTrecho, importarPorTrecho, VagalumeErro } from './vagalume'

afterEach(() => vi.unstubAllGlobals())

function mockFetch(respostas: Record<string, unknown>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (entrada: RequestInfo) => {
      const url = String(entrada)
      for (const [parte, corpo] of Object.entries(respostas)) {
        if (url.includes(parte)) {
          if (corpo instanceof Error) throw corpo
          if (typeof corpo === 'object' && corpo && 'status' in (corpo as object)) {
            const c = corpo as { status: number; body?: unknown }
            return new Response(JSON.stringify(c.body ?? {}), { status: c.status })
          }
          return new Response(JSON.stringify(corpo), { status: 200 })
        }
      }
      return new Response('{}', { status: 404 })
    }),
  )
}

describe('vagalume', () => {
  it('busca por trecho e monta a URL absoluta', async () => {
    mockFetch({
      'search.excerpt': {
        response: {
          docs: [{ id: 'l3ade68b7g3be34ea3', title: 'Vamos Fugir', band: 'Skank', url: '/skank/vamos-fugir.html' }],
        },
        highlighting: { l3ade68b7g3be34ea3: { trecho: ['vamos <em>fugir</em> dessa'] } },
      },
    })
    const r = await buscarPorTrecho('vamos fugir dessa cidade')
    expect(r).toEqual([
      {
        id: 'l3ade68b7g3be34ea3',
        titulo: 'Vamos Fugir',
        artista: 'Skank',
        url: 'https://www.vagalume.com.br/skank/vamos-fugir.html',
        trecho: 'vamos fugir dessa',
      },
    ])
  })

  it('ignora trechos curtos demais', async () => {
    expect(await buscarPorTrecho('oi oi')).toEqual([])
  })

  it('baixa a letra completa e gera id estável', async () => {
    mockFetch({
      'search.php': {
        type: 'exact',
        art: { name: 'Skank' },
        mus: [{ name: 'Vamos Fugir', text: 'Vamos fugir\nDessa cidade' }],
      },
    })
    const m = await baixarLetra(
      { id: 'l3ade68b7g3be34ea3', titulo: 'Vamos Fugir', artista: 'Skank', url: 'x' },
      'minha-chave',
    )
    expect(m).toMatchObject({
      id: 'vagalume-3ade68b7g3be34ea3',
      titulo: 'Vamos Fugir',
      artista: 'Skank',
      letra: 'Vamos fugir\nDessa cidade',
    })
    expect(String(fetch).includes('musid=3ade68b7g3be34ea3') || (fetch as any).mock.calls[0][0]).toContain(
      'musid=3ade68b7g3be34ea3',
    )
    expect((fetch as any).mock.calls[0][0]).toContain('apikey=minha-chave')
  })

  it('exige a chave para baixar a letra', async () => {
    await expect(
      baixarLetra({ id: 'lx', titulo: 'X', artista: 'Y', url: 'z' }, '  '),
    ).rejects.toBeInstanceOf(VagalumeErro)
  })

  it('importarPorTrecho devolve null quando a busca não acha nada', async () => {
    mockFetch({ 'search.excerpt': { response: { docs: [] } } })
    expect(await importarPorTrecho('trecho que nao existe mesmo', 'chave')).toBeNull()
  })

  it('traduz falha de rede e 503', async () => {
    mockFetch({ 'search.excerpt': new TypeError('offline') })
    await expect(buscarPorTrecho('vamos todos cirandar agora')).rejects.toThrow(/internet/i)

    mockFetch({ 'search.excerpt': { status: 503, body: {} } })
    await expect(buscarPorTrecho('vamos todos cirandar agora')).rejects.toThrow(/fora do ar/i)
  })
})
