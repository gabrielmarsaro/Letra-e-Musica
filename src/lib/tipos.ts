export interface Musica {
  id: string
  titulo: string
  artista: string
  letra: string
  /** Andamento opcional (BPM). Ajuda a desempatar quando o microfone mede um ritmo parecido. */
  bpm?: number
}
