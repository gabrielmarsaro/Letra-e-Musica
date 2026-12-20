import { useMemo, useState } from 'react'
import { criarMusica, exportar, importar } from '../lib/biblioteca'
import { normalizar } from '../lib/normalizar'
import type { Musica } from '../lib/tipos'

interface Props {
  musicas: Musica[]
  alterar: (musicas: Musica[]) => void
}

type Edicao = { id: string | null; titulo: string; artista: string; letra: string }

export function Biblioteca({ musicas, alterar }: Props) {
  const [busca, setBusca] = useState('')
  const [edicao, setEdicao] = useState<Edicao | null>(null)
  const [mensagem, setMensagem] = useState<string | null>(null)

  const filtradas = useMemo(() => {
    const termo = normalizar(busca)
    return [...musicas]
      .filter((m) => !termo || normalizar(`${m.titulo} ${m.artista} ${m.letra}`).includes(termo))
      .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'))
  }, [musicas, busca])

  function salvarEdicao() {
    if (!edicao) return
    try {
      const musica = criarMusica(edicao, edicao.id ?? undefined)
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
      <input
        type="search"
        placeholder="Buscar por título, artista ou trecho"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />
      <div className="acoes">
        <button className="primario" onClick={() => setEdicao({ id: null, titulo: '', artista: '', letra: '' })}>
          + Nova
        </button>
        <label className="botao">
          Importar
          <input type="file" accept=".txt,.json" multiple hidden onChange={(e) => aoImportar(e.target.files)} />
        </label>
        <button onClick={aoExportar}>Exportar</button>
      </div>
      {mensagem && <p className="info">{mensagem}</p>}
      <p className="contagem">{filtradas.length} música(s)</p>
      <ul className="lista">
        {filtradas.map((m) => (
          <li key={m.id}>
            <button onClick={() => setEdicao({ ...m })}>
              <strong>{m.titulo}</strong>
              {m.artista && <span>{m.artista}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
