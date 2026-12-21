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

## Resultado (65 casos)

| Cenário | whisper-base | whisper-small (atual) |
|---|---|---|
| limpo / banda | 5/5 id., 4–5/5 troca | 5/5 id., 4–5/5 troca |
| gritos / coro | 3–4/5 | 5/5 id., 3–4/5 troca |
| conversa | 2–3/5 | 1–4/5 (melhor na troca) |
| festa | 0–2/5 | 0–4/5 (bem melhor com SNR +5 dB) |
| sem canto | 0 falsos positivos | 0 falsos positivos |

Total: base 29/65 id. e 26/65 troca; small 35/65 id. e 32/65 troca; ambos com
0 janelas erradas e 0 falsos positivos sem canto.

Conclusão: o rastreador **não inventa música** no meio do barulho. O gargalo é o
Whisper ouvir a conversa em vez do canto. O app usa `whisper-small` por isso.
Microfone perto de quem canta e, no futuro, separar a voz do restante do áudio
continuam sendo os caminhos para festa muito barulhenta.
