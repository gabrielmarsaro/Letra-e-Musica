# Avaliação em ambiente barulhento

Mede se o app identifica a música A, troca para a B e evita falsos positivos quando
há banda, conversa, gritos, coro e festa — e também quando **ninguém está cantando**.

Os áudios são sintéticos: voz Piper pt-BR no papel de quem canta, mais banda,
burburinho e gritos gerados. Não substituem um teste com canto real, mas permitem
comparar mudanças no Whisper e no rastreador sem depender de um celular.

## Como rodar

```bash
# 1. Modelos de voz Piper em /tmp/vozes (pt_BR-*.onnx)
python3 avaliacao/gerar_cenarios.py --vozes /tmp/vozes

# 2. Transcreve como o app (janelas de 7 s a cada 3,5 s)
npx tsx avaliacao/transcrever.ts onnx-community/whisper-base base

# 3. Aplica o rastreador e imprime a tabela
npx tsx avaliacao/avaliar.ts base
```

`avaliacao/saida/` fica no `.gitignore` (são ~150 MB de áudio).

## Resultado com whisper-base (referência)

| Cenário | Achou A | Trocou p/ B | Janelas erradas |
|---|---|---|---|
| limpo / banda | 5/5 | 4–5/5 | 0 |
| gritos / coro | 3–4/5 | 3–4/5 | 0 |
| conversa | 2–3/5 | 1–3/5 | 0 |
| festa | 0–2/5 | 0–1/5 | 0 |
| sem canto | 0/5 | — | 0 |

Conclusão: o rastreador **não inventa música** no meio do barulho (zero falsos
positivos nos casos sem canto). O gargalo é o Whisper: quando a conversa ou a
festa abafa o canto, a transcrição vira fala comum e a busca na letra não acha
nada. Melhorias reais passam por um modelo maior (`whisper-small`), microfone
mais perto de quem canta, ou separar a voz do restante do áudio.
