import { useState } from 'react'
import { Biblioteca, chaveInicial, persistirChave } from './components/Biblioteca'
import { Ouvir } from './components/Ouvir'
import { acrescentar, carregar, salvar } from './lib/biblioteca'
import type { Musica } from './lib/tipos'

type Aba = 'ouvir' | 'letras'

export function App() {
  const [aba, setAba] = useState<Aba>('ouvir')
  const [musicas, setMusicas] = useState<Musica[]>(() => carregar())
  const [apikey, setApikey] = useState(chaveInicial)

  function alterar(lista: Musica[]) {
    salvar(lista)
    setMusicas(lista)
  }

  function onNovaMusica(musica: Musica) {
    alterar(acrescentar(musicas, musica))
  }

  function onChave(chave: string) {
    persistirChave(chave)
    setApikey(chave.trim())
  }

  return (
    <div className="app">
      <main>
        {aba === 'ouvir' ? (
          <Ouvir musicas={musicas} apikey={apikey} onNovaMusica={onNovaMusica} />
        ) : (
          <Biblioteca musicas={musicas} alterar={alterar} apikey={apikey} onChave={onChave} />
        )}
      </main>
      <nav className="abas">
        <button className={aba === 'ouvir' ? 'ativa' : undefined} onClick={() => setAba('ouvir')}>
          🎤 Ouvir
        </button>
        <button className={aba === 'letras' ? 'ativa' : undefined} onClick={() => setAba('letras')}>
          📖 Letras
        </button>
      </nav>
    </div>
  )
}
