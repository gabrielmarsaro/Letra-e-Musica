import { useState } from 'react'
import { Biblioteca } from './components/Biblioteca'
import { Ouvir } from './components/Ouvir'
import { carregar, salvar } from './lib/biblioteca'
import type { Musica } from './lib/tipos'

type Aba = 'ouvir' | 'letras'

export function App() {
  const [aba, setAba] = useState<Aba>('ouvir')
  const [musicas, setMusicas] = useState<Musica[]>(() => carregar())

  function alterar(lista: Musica[]) {
    salvar(lista)
    setMusicas(lista)
  }

  return (
    <div className="app">
      <main>{aba === 'ouvir' ? <Ouvir musicas={musicas} /> : <Biblioteca musicas={musicas} alterar={alterar} />}</main>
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
