import { criarMusica } from './biblioteca'
import type { Musica } from './tipos'

const BASE = 'https://api.vagalume.com.br'

export interface ResultadoVagalume {
  id: string
  titulo: string
  artista: string
  url: string
  trecho?: string
}

export class VagalumeErro extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = 'VagalumeErro'
  }
}

/** Busca músicas por trecho da letra (não exige chave de API). */
export async function buscarPorTrecho(
  trecho: string,
  limite = 5,
  fetchFn: typeof fetch = fetch,
): Promise<ResultadoVagalume[]> {
  const q = trecho.trim()
  if (q.split(/\s+/).length < 3) return []
  const url = `${BASE}/search.excerpt?q=${encodeURIComponent(q)}&limit=${Math.min(10, Math.max(1, limite))}`
  const dados = await getJson(url, fetchFn)
  const docs = dados?.response?.docs
  if (!Array.isArray(docs)) return []
  const destaques = dados.highlighting ?? {}
  return docs.map((d: { id: string; title: string; band: string; url: string }) => ({
    id: d.id,
    titulo: d.title,
    artista: d.band,
    url: urlAbsoluta(d.url),
    trecho: limparDestaque(destaques[d.id]?.trecho?.[0] ?? destaques[d.id]?.title?.[0]),
  }))
}

/** Baixa a letra completa; exige a chave de API do Vagalume. */
export async function baixarLetra(
  resultado: ResultadoVagalume,
  apikey: string,
  fetchFn: typeof fetch = fetch,
): Promise<Musica> {
  if (!apikey.trim()) {
    throw new VagalumeErro('Informe a chave da API do Vagalume na aba Letras.')
  }
  const musid = resultado.id.replace(/^l/, '')
  const url = `${BASE}/search.php?musid=${encodeURIComponent(musid)}&apikey=${encodeURIComponent(apikey)}`
  const dados = await getJson(url, fetchFn)
  if (dados?.type === 'song_notfound' || dados?.type === 'notfound') {
    throw new VagalumeErro('O Vagalume não encontrou essa música.')
  }
  const mus = dados?.mus?.[0]
  const texto = mus?.text
  if (!texto || typeof texto !== 'string') {
    throw new VagalumeErro('A resposta do Vagalume veio sem a letra.')
  }
  return criarMusica(
    {
      titulo: mus.name ?? resultado.titulo,
      artista: dados.art?.name ?? resultado.artista,
      letra: texto.replace(/\r\n/g, '\n').trim(),
    },
    `vagalume-${musid}`,
  )
}

/** Busca por trecho, baixa a melhor letra e devolve a música pronta para salvar. */
export async function importarPorTrecho(
  trecho: string,
  apikey: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ musica: Musica; url: string } | null> {
  const [melhor] = await buscarPorTrecho(trecho, 5, fetchFn)
  if (!melhor) return null
  const musica = await baixarLetra(melhor, apikey, fetchFn)
  return { musica, url: melhor.url }
}

function urlAbsoluta(path: string): string {
  if (path.startsWith('http')) return path
  return `https://www.vagalume.com.br${path.startsWith('/') ? '' : '/'}${path}`
}

function limparDestaque(html?: string): string | undefined {
  return html?.replace(/<\/?em>/g, '').trim() || undefined
}

async function getJson(url: string, fetchFn: typeof fetch): Promise<any> {
  let res: Response
  try {
    res = await fetchFn(url)
  } catch {
    throw new VagalumeErro('Sem internet para consultar o Vagalume.')
  }
  if (!res.ok) {
    throw new VagalumeErro(
      res.status === 503
        ? 'O Vagalume está temporariamente fora do ar. Tente de novo em instantes.'
        : `O Vagalume respondeu com erro ${res.status}.`,
    )
  }
  try {
    return await res.json()
  } catch {
    throw new VagalumeErro('A resposta do Vagalume não veio em JSON.')
  }
}
