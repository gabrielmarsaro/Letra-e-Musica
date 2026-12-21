import { useEffect, useRef } from 'react'
import { linhasDaLetra } from '../lib/matcher'
import type { Musica } from '../lib/tipos'
import { useReconhecimento } from '../lib/useReconhecimento'

export function Ouvir({
  musicas,
  apikey,
  onNovaMusica,
}: {
  musicas: Musica[]
  apikey: string
  onNovaMusica: (musica: Musica) => void
}) {
  const { fase, progresso, transcricao, estado, silencio, erro, avisoOnline, bpm, iniciar, parar } =
    useReconhecimento(musicas, { apikey, onNovaMusica })
  const atual = musicas.find((m) => m.id === estado.atual?.musicaId)
  const candidata = musicas.find((m) => m.id === estado.candidato?.musicaId)
  const linhaRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    linhaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [atual?.id, estado.atual?.linha])

  let status = 'Toque no microfone e comece a cantar'
  if (fase === 'carregando') {
    status =
      progresso === null
        ? 'Preparando a IA…'
        : `Baixando a IA (só na primeira vez): ${Math.round(progresso * 100)}%`
  } else if (fase === 'ouvindo') {
    status = silencio ? 'Aguardando você cantar…' : atual ? 'Acompanhando…' : 'Ouvindo… tentando reconhecer'
  }

  return (
    <section className="ouvir">
      <header className="cabecalho-musica" data-testid="musica-atual">
        {atual ? (
          <>
            <h1>{atual.titulo}</h1>
            {(() => {
              const detalhe = [atual.artista, atual.bpm ? `${atual.bpm} BPM` : '', bpm ? `ouço ~${bpm} BPM` : '']
                .filter(Boolean)
                .join(' · ')
              return detalhe ? <p>{detalhe}</p> : null
            })()}
          </>
        ) : (
          <h1 className="vazio">{fase === 'ouvindo' ? 'Cante um trecho…' : 'Letra de Músicas'}</h1>
        )}
      </header>

      <div className="area-letra">
        {(candidata || avisoOnline) && (
          <div className="aviso" data-testid="aviso-troca" role="status">
            {candidata ? (
              <>
                {atual ? 'Parece que mudou para ' : 'Pode ser '}
                <strong>{candidata.titulo}</strong>… confirmando
              </>
            ) : (
              avisoOnline
            )}
          </div>
        )}

        <div className="letra">
          {atual ? (
            linhasDaLetra(atual.letra).map((linha, i) => {
              const ativa = i === estado.atual?.linha
              return (
                <p key={i} ref={ativa ? linhaRef : undefined} className={ativa ? 'ativa' : undefined}>
                  {linha}
                </p>
              )
            })
          ) : (
            <p className="dica">
              O app reconhece a música pelo que você canta e mostra a letra. Se não achar na sua lista e a
              chave do Vagalume estiver configurada, busca na internet e salva no aparelho. Em festa,
              aproxime o microfone de quem está cantando.
            </p>
          )}
        </div>
      </div>

      <footer className="controles">
        {erro && <p className="erro">{erro}</p>}
        <p className="status" data-testid="status">{status}</p>
        {transcricao && fase === 'ouvindo' && (
          <p className="ouvi" data-testid="transcricao">
            Ouvi: “{transcricao}”
          </p>
        )}
        {fase === 'carregando' && progresso !== null && (
          <progress value={progresso} max={1} aria-label="Download da IA" />
        )}
        <button
          className={`microfone ${fase !== 'parado' ? 'ligado' : ''}`}
          onClick={fase === 'parado' ? iniciar : parar}
          aria-label={fase === 'parado' ? 'Começar a ouvir' : 'Parar de ouvir'}
        >
          {fase === 'parado' ? '🎤' : '■'}
        </button>
      </footer>
    </section>
  )
}
