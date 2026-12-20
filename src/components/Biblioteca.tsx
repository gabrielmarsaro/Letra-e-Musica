import { useMemo, useState } from 'react'
import { acrescentar, criarMusica, exportar, importar } from '../lib/biblioteca'
import { lerChave, salvarChave } from '../lib/chave'
import { normalizar } from '../lib/normalizar'
import type { Musica } from '../lib/tipos'
import { baixarLetra, buscarPorTrecho, type ResultadoVagalume } from '../lib/vagalume'

interface Props {
  musicas: Musica[]
  alterar: (musicas: Musica[]) => void
  apikey: string
  onChave: (chave: string) => void
}

type Edicao = { id: string | null; titulo: string; artista: string; letra: string; bpm: string }

export function Biblioteca({ musicas, alterar, apikey, onChave }: Props) {
  const [busca, setBusca] = useState('')
  const [edicao, setEdicao] = useState<Edicao | null>(null)
  const [mensagem, setMensagem] = useState<string | null>(null)
  const [chaveEdit, setChaveEdit] = useState(apikey)
  const [online, setOnline] = useState('')
  const [resultados, setResultados] = useState<ResultadoVagalume[]>([])
  const [buscando, setBuscando] = useState(false)

  const filtradas = useMemo(() => {
    const termo = normalizar(busca)
    return [...musicas]
      .filter((m) => !termo || normalizar(`${m.titulo} ${m.artista} ${m.letra}`).includes(termo))
      .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'))
  }, [musicas, busca])

  function salvarEdicao() {
    if (!edicao) return
    try {
      const musica = criarMusica(
        { ...edicao, bpm: edicao.bpm ? Number(edicao.bpm) : undefined },
        edicao.id ?? undefined,
      )
      alterar(edicao.id ? musicas.map((m) => (m.id === edicao.id ? musica : m)) : [...musicas, musica])
      setEdicao(null)
      setMensagem(null)
    } catch (e) {
      setMensagem((e as Error).message)
    }
  }

  function excluir(id: string) {
    const m = musicas.find((x) => x.id === id)
    if (m && confirm(`Excluir “${m.titulo}”?`)) {
      alterar(musicas.filter((x) => x.id !== id))
      setEdicao(null)
    }
  }

  async function aoImportar(arquivos: FileList | null) {
    if (!arquivos?.length) return
    try {
      const novas: Musica[] = []
      for (const arquivo of arquivos) novas.push(...importar(await arquivo.text(), arquivo.name))
      alterar([...musicas, ...novas])
      setMensagem(`${novas.length} música(s) importada(s).`)
    } catch (e) {
      setMensagem(`Não consegui importar: ${(e as Error).message}`)
    }
  }

  async function aoExportar() {
    const arquivo = new File([exportar(musicas)], 'letras.json', { type: 'application/json' })
    if (navigator.canShare?.({ files: [arquivo] })) {
      await navigator.share({ files: [arquivo], title: 'Letras' }).catch(() => {})
      return
    }
    const url = URL.createObjectURL(arquivo)
    const a = Object.assign(document.createElement('a'), { href: url, download: arquivo.name })
    a.click()
    URL.revokeObjectURL(url)
  }

  async function buscarVagalume() {
    setBuscando(true)
    setMensagem(null)
    try {
      const lista = await buscarPorTrecho(online)
      setResultados(lista)
      setMensagem(lista.length ? null : 'Nenhuma música encontrada no Vagalume para esse trecho.')
    } catch (e) {
      setResultados([])
      setMensagem((e as Error).message)
    } finally {
      setBuscando(false)
    }
  }

  async function baixar(resultado: ResultadoVagalume) {
    setMensagem(null)
    try {
      const musica = await baixarLetra(resultado, apikey)
      alterar(acrescentar(musicas, musica))
      setMensagem(`Salvei “${musica.titulo}” no aparelho.`)
      setResultados([])
      setOnline('')
    } catch (e) {
      setMensagem((e as Error).message)
    }
  }

  if (edicao) {
    return (
      <section className="biblioteca">
        <h1>{edicao.id ? 'Editar música' : 'Nova música'}</h1>
        <label>
          Título
          <input value={edicao.titulo} onChange={(e) => setEdicao({ ...edicao, titulo: e.target.value })} />
        </label>
        <label>
          Artista
          <input value={edicao.artista} onChange={(e) => setEdicao({ ...edicao, artista: e.target.value })} />
        </label>
        <label>
          BPM (opcional)
          <input
            inputMode="numeric"
            value={edicao.bpm}
            onChange={(e) => setEdicao({ ...edicao, bpm: e.target.value })}
            placeholder="Ex.: 120"
          />
        </label>
        <label>
          Letra (um verso por linha)
          <textarea
            rows={14}
            value={edicao.letra}
            onChange={(e) => setEdicao({ ...edicao, letra: e.target.value })}
          />
        </label>
        {mensagem && <p className="erro">{mensagem}</p>}
        <div className="acoes">
          <button className="primario" onClick={salvarEdicao}>Salvar</button>
          <button onClick={() => (setEdicao(null), setMensagem(null))}>Cancelar</button>
          {edicao.id && (
            <button className="perigo" onClick={() => excluir(edicao.id!)}>Excluir</button>
          )}
        </div>
      </section>
    )
  }

  return (
    <section className="biblioteca">
      <h1>Minhas letras</h1>

      <details className="vagalume">
        <summary>Vagalume {apikey ? '(chave salva)' : '(configure a chave)'}</summary>
        <p className="dica-chave">
          A chave se cria no portal de API do Vagalume (
          <a href="https://auth.vagalume.com.br/settings/api/" target="_blank" rel="noreferrer">
            auth.vagalume.com.br/settings/api
          </a>
          ). Esse portal e a API estão fora do ar com frequência (erro 503); se a página não abrir,
          use o app só com as letras locais por enquanto. A chave fica salva só neste aparelho.
          Letras baixadas têm direitos autorais — use só o que você tiver licença para exibir.
        </p>
        <label>
          Chave da API
          <input
            type="password"
            autoComplete="off"
            value={chaveEdit}
            onChange={(e) => setChaveEdit(e.target.value)}
            placeholder="Cole a chave aqui"
          />
        </label>
        <div className="acoes">
          <button
            className="primario"
            onClick={() => {
              onChave(chaveEdit)
              setMensagem(chaveEdit.trim() ? 'Chave salva neste aparelho.' : 'Chave removida.')
            }}
          >
            Salvar chave
          </button>
        </div>
        <label>
          Buscar no Vagalume por trecho da letra
          <input
            value={online}
            onChange={(e) => setOnline(e.target.value)}
            placeholder="Ex.: vamos dar a meia volta"
            onKeyDown={(e) => e.key === 'Enter' && void buscarVagalume()}
          />
        </label>
        <div className="acoes">
          <button className="primario" disabled={buscando || !online.trim()} onClick={() => void buscarVagalume()}>
            {buscando ? 'Buscando…' : 'Buscar'}
          </button>
        </div>
        {resultados.length > 0 && (
          <ul className="lista">
            {resultados.map((r) => (
              <li key={r.id}>
                <button onClick={() => void baixar(r)} disabled={!apikey}>
                  <strong>{r.titulo}</strong>
                  <span>
                    {r.artista}
                    {r.trecho ? ` — ${r.trecho}` : ''}
                  </span>
                </button>
                <a className="credito" href={r.url} target="_blank" rel="noreferrer">
                  ver no Vagalume
                </a>
              </li>
            ))}
          </ul>
        )}
      </details>

      <input
        type="search"
        placeholder="Buscar por título, artista ou trecho"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />
      <div className="acoes">
        <button
          className="primario"
          onClick={() => setEdicao({ id: null, titulo: '', artista: '', letra: '', bpm: '' })}
        >
          + Nova
        </button>
        <label className="botao">
          Importar
          <input type="file" accept=".txt,.json" multiple hidden onChange={(e) => aoImportar(e.target.files)} />
        </label>
        <button onClick={aoExportar}>Exportar</button>
      </div>
      {mensagem && <p className={mensagem.includes('Salvei') || mensagem.includes('salva') ? 'info' : 'erro'}>{mensagem}</p>}
      <p className="contagem">{filtradas.length} música(s)</p>
      <ul className="lista">
        {filtradas.map((m) => (
          <li key={m.id}>
            <button
              onClick={() =>
                setEdicao({
                  id: m.id,
                  titulo: m.titulo,
                  artista: m.artista,
                  letra: m.letra,
                  bpm: m.bpm ? String(m.bpm) : '',
                })
              }
            >
              <strong>{m.titulo}</strong>
              {(m.artista || m.bpm) && (
                <span>{[m.artista, m.bpm ? `${m.bpm} BPM` : ''].filter(Boolean).join(' · ')}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Estado inicial da chave — usado pelo App para não ler o localStorage a cada render. */
export function chaveInicial(): string {
  return lerChave()
}

export function persistirChave(chave: string): void {
  salvarChave(chave)
}
