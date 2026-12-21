import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { estimarBpm } from './bpm'
import { IndiceDeLetras } from './matcher'
import { Microfone, TAXA, volume } from './microfone'
import { JANELA_S, LIMIAR_SILENCIO, MINIMO_S, PASSO_MS } from './parametros'
import { avancar, CONFIG_PADRAO, ESTADO_INICIAL, type EstadoRastreador } from './rastreador'
import type { Musica } from './tipos'
import { importarPorTrecho } from './vagalume'
import type { MensagemDoWorker, MensagemParaWorker } from './whisper.worker'

export type Fase = 'parado' | 'carregando' | 'ouvindo'

const COOLDOWN_ONLINE_MS = 12_000

export function useReconhecimento(
  musicas: Musica[],
  opcoes: { apikey: string; onNovaMusica?: (musica: Musica) => void } = { apikey: '' },
) {
  const indice = useMemo(() => new IndiceDeLetras(musicas), [musicas])
  const [fase, setFase] = useState<Fase>('parado')
  const [progresso, setProgresso] = useState<number | null>(null)
  const [transcricao, setTranscricao] = useState('')
  const [estado, setEstado] = useState<EstadoRastreador>(ESTADO_INICIAL)
  const [silencio, setSilencio] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [avisoOnline, setAvisoOnline] = useState<string | null>(null)
  const [bpm, setBpm] = useState<number | null>(null)

  const indiceRef = useRef(indice)
  indiceRef.current = indice
  const musicasRef = useRef(musicas)
  musicasRef.current = musicas
  const estadoRef = useRef(estado)
  const faseRef = useRef(fase)
  faseRef.current = fase
  const workerRef = useRef<Worker | null>(null)
  const micRef = useRef<Microfone | null>(null)
  const timerRef = useRef<number | null>(null)
  const ocupadoRef = useRef(false)
  const onlineOcupadoRef = useRef(false)
  const ultimoOnlineRef = useRef(0)
  const bpmRef = useRef<number | null>(null)
  const arquivosRef = useRef(new Map<string, { carregado: number; total: number }>())
  const apikeyRef = useRef(opcoes.apikey)
  apikeyRef.current = opcoes.apikey
  const onNovaRef = useRef(opcoes.onNovaMusica)
  onNovaRef.current = opcoes.onNovaMusica

  const enviar = (m: MensagemParaWorker, transferir: Transferable[] = []) =>
    workerRef.current?.postMessage(m, transferir)

  const parar = useCallback(() => {
    if (timerRef.current !== null) clearInterval(timerRef.current)
    timerRef.current = null
    micRef.current?.parar()
    micRef.current = null
    ocupadoRef.current = false
    setSilencio(false)
    setAvisoOnline(null)
    setFase('parado')
  }, [])

  const tick = useCallback(() => {
    const mic = micRef.current
    if (!mic || ocupadoRef.current) return
    const audio = mic.janela()
    if (audio.length < TAXA * MINIMO_S) return
    const calado = volume(audio.subarray(audio.length - TAXA * MINIMO_S)) < LIMIAR_SILENCIO
    setSilencio(calado)
    if (calado) return
    const medido = estimarBpm(audio)
    if (medido) {
      bpmRef.current = medido
      setBpm(medido)
    }
    ocupadoRef.current = true
    enviar({ tipo: 'transcrever', audio }, [audio.buffer])
  }, [])

  const tentarOnline = useCallback(async (texto: string) => {
    const chave = apikeyRef.current
    if (!chave || onlineOcupadoRef.current) return
    if (Date.now() - ultimoOnlineRef.current < COOLDOWN_ONLINE_MS) return
    if (estadoRef.current.atual) return
    onlineOcupadoRef.current = true
    ultimoOnlineRef.current = Date.now()
    setAvisoOnline('Buscando letra no Vagalume…')
    try {
      const achado = await importarPorTrecho(texto, chave)
      if (!achado || faseRef.current !== 'ouvindo') {
        setAvisoOnline(null)
        return
      }
      onNovaRef.current?.(achado.musica)
      const indiceNovo = new IndiceDeLetras([achado.musica, ...musicasRef.current])
      indiceRef.current = indiceNovo
      const resultados = indiceNovo.buscar(texto, [achado.musica.id], bpmRef.current)
      const { estado: novo, evento } = avancar(estadoRef.current, resultados)
      estadoRef.current = novo
      setEstado(novo)
      setAvisoOnline(
        novo.atual?.musicaId === achado.musica.id
          ? `Letra de ${achado.musica.titulo} (Vagalume)`
          : `Baixei ${achado.musica.titulo} do Vagalume — confirmando…`,
      )
      if (evento) navigator.vibrate?.(80)
    } catch (e) {
      setAvisoOnline(e instanceof Error ? e.message : 'Falha ao consultar o Vagalume.')
    } finally {
      onlineOcupadoRef.current = false
    }
  }, [])

  const aoMensagem = useCallback(
    ({ data }: MessageEvent<MensagemDoWorker>) => {
      switch (data.tipo) {
        case 'progresso': {
          arquivosRef.current.set(data.arquivo, { carregado: data.carregado, total: data.total })
          let carregado = 0
          let total = 0
          for (const a of arquivosRef.current.values()) {
            carregado += a.carregado
            total += a.total
          }
          setProgresso(total ? carregado / total : null)
          break
        }
        case 'pronto':
          setProgresso(null)
          if (faseRef.current !== 'carregando') return
          setFase('ouvindo')
          timerRef.current = window.setInterval(tick, PASSO_MS)
          break
        case 'texto': {
          ocupadoRef.current = false
          if (faseRef.current !== 'ouvindo') return
          setTranscricao(data.texto)
          const atual = estadoRef.current.atual
          const resultados = indiceRef.current.buscar(data.texto, atual ? [atual.musicaId] : [], bpmRef.current)
          const { estado: novo, evento } = avancar(estadoRef.current, resultados)
          estadoRef.current = novo
          setEstado(novo)
          if (evento) navigator.vibrate?.(80)
          // Sem música na tela e sem candidato forte: tenta achar a letra na internet.
          const fraco =
            !novo.atual &&
            !novo.candidato &&
            (resultados[0]?.score ?? 0) < CONFIG_PADRAO.scoreMinimo
          if (fraco && data.texto.trim()) void tentarOnline(data.texto)
          break
        }
        case 'erro':
          setErro(`Falha no reconhecimento de voz: ${data.mensagem}`)
          parar()
          break
      }
    },
    [parar, tick, tentarOnline],
  )

  const iniciar = useCallback(async () => {
    setErro(null)
    setAvisoOnline(null)
    setTranscricao('')
    bpmRef.current = null
    setBpm(null)
    estadoRef.current = ESTADO_INICIAL
    setEstado(ESTADO_INICIAL)
    const mic = new Microfone(JANELA_S)
    try {
      await mic.iniciar()
    } catch {
      setErro('Não consegui acessar o microfone. Permita o uso do microfone para o app.')
      return
    }
    micRef.current = mic
    if (!workerRef.current) {
      workerRef.current = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' })
    }
    workerRef.current.onmessage = aoMensagem
    faseRef.current = 'carregando'
    setFase('carregando')
    enviar({ tipo: 'carregar' })
  }, [aoMensagem])

  useEffect(() => () => {
    parar()
    workerRef.current?.terminate()
  }, [parar])

  return { fase, progresso, transcricao, estado, silencio, erro, avisoOnline, bpm, iniciar, parar }
}
