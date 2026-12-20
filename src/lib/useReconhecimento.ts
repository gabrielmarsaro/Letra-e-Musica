import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { IndiceDeLetras } from './matcher'
import { Microfone, TAXA, volume } from './microfone'
import { avancar, ESTADO_INICIAL, type EstadoRastreador } from './rastreador'
import type { Musica } from './tipos'
import type { MensagemDoWorker, MensagemParaWorker } from './whisper.worker'

const JANELA_S = 7
const PASSO_MS = 3500
const MINIMO_S = 2
const LIMIAR_SILENCIO = 0.01

export type Fase = 'parado' | 'carregando' | 'ouvindo'

export function useReconhecimento(musicas: Musica[]) {
  const indice = useMemo(() => new IndiceDeLetras(musicas), [musicas])
  const [fase, setFase] = useState<Fase>('parado')
  const [progresso, setProgresso] = useState<number | null>(null)
  const [transcricao, setTranscricao] = useState('')
  const [estado, setEstado] = useState<EstadoRastreador>(ESTADO_INICIAL)
  const [silencio, setSilencio] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const indiceRef = useRef(indice)
  indiceRef.current = indice
  const estadoRef = useRef(estado)
  const faseRef = useRef(fase)
  faseRef.current = fase
  const workerRef = useRef<Worker | null>(null)
  const micRef = useRef<Microfone | null>(null)
  const timerRef = useRef<number | null>(null)
  const ocupadoRef = useRef(false)
  const arquivosRef = useRef(new Map<string, { carregado: number; total: number }>())

  const enviar = (m: MensagemParaWorker, transferir: Transferable[] = []) =>
    workerRef.current?.postMessage(m, transferir)

  const parar = useCallback(() => {
    if (timerRef.current !== null) clearInterval(timerRef.current)
    timerRef.current = null
    micRef.current?.parar()
    micRef.current = null
    ocupadoRef.current = false
    setSilencio(false)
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
    ocupadoRef.current = true
    enviar({ tipo: 'transcrever', audio }, [audio.buffer])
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
          const resultados = indiceRef.current.buscar(data.texto, atual ? [atual.musicaId] : [])
          const { estado: novo, evento } = avancar(estadoRef.current, resultados)
          estadoRef.current = novo
          setEstado(novo)
          if (evento) navigator.vibrate?.(80)
          break
        }
        case 'erro':
          setErro(`Falha no reconhecimento de voz: ${data.mensagem}`)
          parar()
          break
      }
    },
    [parar, tick],
  )

  const iniciar = useCallback(async () => {
    setErro(null)
    setTranscricao('')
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

  return { fase, progresso, transcricao, estado, silencio, erro, iniciar, parar }
}
