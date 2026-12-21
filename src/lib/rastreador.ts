import type { Resultado } from './matcher'

export interface ConfigRastreador {
  /** Score mínimo para uma janela contar a favor de uma música. */
  scoreMinimo: number
  /** Quanto a música precisa superar a rival (a atual ou a segunda colocada). */
  margem: number
  /** Janelas a favor da mesma música para identificar a primeira. */
  confirmacoesInicio: number
  /** Janelas a favor de outra música para trocar a que está na tela. */
  confirmacoesTroca: number
  /** Troca mais cedo, com menos janelas, se a vantagem somada delas já for grande. */
  confirmacoesTrocaRapida: number
  vantagemTrocaRapida: number
  /** Janelas inconclusivas toleradas antes de esquecer o candidato. */
  toleranciaInconclusivas: number
  /** Uma única janela basta no início quando o trecho é tão claro assim. */
  scoreImediato: number
  margemImediata: number
}

// Calibrado com transcrições reais do Whisper: trechos certos ficam em 0,4–0,9 com folga sobre
// a segunda colocada; fala qualquer e alucinações ficam abaixo de 0,3.
export const CONFIG_PADRAO: ConfigRastreador = {
  scoreMinimo: 0.35,
  margem: 0.15,
  confirmacoesInicio: 2,
  confirmacoesTroca: 3,
  confirmacoesTrocaRapida: 2,
  vantagemTrocaRapida: 1,
  toleranciaInconclusivas: 2,
  scoreImediato: 0.8,
  margemImediata: 0.3,
}

export interface EstadoRastreador {
  atual: { musicaId: string; linha: number } | null
  /** Outra música que vem ganhando, ainda sem confirmações suficientes. */
  candidato: { musicaId: string; vezes: number; vantagem: number; inconclusivas: number } | null
}

export type Evento = 'identificou' | 'trocou' | null

export const ESTADO_INICIAL: EstadoRastreador = { atual: null, candidato: null }

export function avancar(
  estado: EstadoRastreador,
  resultados: Resultado[],
  cfg: ConfigRastreador = CONFIG_PADRAO,
): { estado: EstadoRastreador; evento: Evento } {
  // Silêncio ou trecho curto demais: não conta a favor nem contra ninguém.
  if (!resultados.length) return { estado, evento: null }

  const { atual, candidato } = estado
  const melhor = resultados[0]
  const daAtual = atual ? resultados.find((r) => r.musica.id === atual.musicaId) : undefined

  const rival = atual
    ? melhor.musica.id === atual.musicaId
      ? (resultados[1]?.score ?? 0)
      : (daAtual?.score ?? 0)
    : (resultados[1]?.score ?? 0)
  const vantagem = melhor.score - rival
  const forte = melhor.score >= cfg.scoreMinimo && vantagem >= cfg.margem

  if (atual && melhor.musica.id === atual.musicaId) {
    const linha = melhor.score >= cfg.scoreMinimo ? melhor.linha : atual.linha
    return {
      estado: { atual: { ...atual, linha }, candidato: forte ? null : inconclusiva(candidato, cfg) },
      evento: null,
    }
  }

  const atualComLinha =
    atual && daAtual && daAtual.score >= cfg.scoreMinimo ? { ...atual, linha: daAtual.linha } : atual

  if (!forte) return { estado: { atual: atualComLinha, candidato: inconclusiva(candidato, cfg) }, evento: null }

  const mesmo = candidato?.musicaId === melhor.musica.id
  const vezes = mesmo ? candidato.vezes + 1 : 1
  const somada = (mesmo ? candidato.vantagem : 0) + vantagem
  const confirmado = atual
    ? vezes >= cfg.confirmacoesTroca ||
      (vezes >= cfg.confirmacoesTrocaRapida && somada >= cfg.vantagemTrocaRapida)
    : vezes >= cfg.confirmacoesInicio ||
      (melhor.score >= cfg.scoreImediato && vantagem >= cfg.margemImediata)

  if (confirmado) {
    return {
      estado: { atual: { musicaId: melhor.musica.id, linha: melhor.linha }, candidato: null },
      evento: atual ? 'trocou' : 'identificou',
    }
  }
  return {
    estado: {
      atual: atualComLinha,
      candidato: { musicaId: melhor.musica.id, vezes, vantagem: somada, inconclusivas: 0 },
    },
    evento: null,
  }
}

function inconclusiva(
  candidato: EstadoRastreador['candidato'],
  cfg: ConfigRastreador,
): EstadoRastreador['candidato'] {
  if (!candidato || candidato.inconclusivas >= cfg.toleranciaInconclusivas) return null
  return { ...candidato, inconclusivas: candidato.inconclusivas + 1 }
}
