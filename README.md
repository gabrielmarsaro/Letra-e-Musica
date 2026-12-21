# Letra de Músicas

App de celular (Android e iOS) que reconhece a música que a pessoa está cantando e mostra a letra na tela,
acompanhando o verso atual. Se a pessoa muda de música no meio da cantoria, o app percebe e
troca a letra, mas só quando tem certeza.

Tudo roda no aparelho: a IA de reconhecimento de voz (Whisper) e as letras ficam no celular.
A internet só é usada uma vez, para baixar o modelo (~250 MB, `whisper-small`) na primeira vez
que o microfone é ligado. O modelo menor (`whisper-base`) é mais leve, mas acerta bem menos
quando tem gente falando ou festa por cima do canto — a comparação está em `avaliacao/`.

## Como funciona

1. **Microfone** (`src/lib/microfone.ts`): guarda sempre os últimos 7 s de áudio, em 16 kHz.
2. **Whisper** (`src/lib/whisper.worker.ts`): o modelo `onnx-community/whisper-small`, quantizado,
   roda num Web Worker via [Transformers.js](https://huggingface.co/docs/transformers.js) e
   transforma o canto em texto. Trechos em silêncio não são enviados.
3. **Busca aproximada** (`src/lib/matcher.ts`): compara o texto com todas as letras usando
   alinhamento local entre palavras (Smith-Waterman) com tolerância a erros de grafia, palavras
   faltando ou sobrando. Palavras curtas ("o", "de", "que") pesam menos. Se a música tiver BPM
   cadastrado e o microfone medir um andamento parecido, ela ganha um empurrãozinho no desempate.
   Devolve a música, um score de 0 a 1 e o verso onde o trecho termina.
4. **Rastreador** (`src/lib/rastreador.ts`): decide quando identificar e quando trocar de música.
   - Identifica com 2 janelas seguidas a favor da mesma música, ou com 1 janela muito clara.
   - Troca só com 3 janelas a favor da nova música, ou 2 se a vantagem somada delas for grande.
     Uma janela isolada nunca troca a letra.
   - Janelas inconclusivas não zeram a contagem, mas o candidato é esquecido se não for reforçado.
   - Enquanto confirma, mostra o aviso "Parece que mudou para …".

Os limites foram calibrados com transcrições reais do Whisper e estão cobertos pelos testes.

## Letras

O app vem com cantigas populares em domínio público. Na aba **Letras** dá para cadastrar,
editar, excluir, buscar, importar (`.txt` com `Título - Artista` na primeira linha, ou `.json`
exportado pelo app) e exportar.

Também busca no [Vagalume](https://www.vagalume.com.br/) por trecho da letra. A chave da API se
cria em [auth.vagalume.com.br/settings/api](https://auth.vagalume.com.br/settings/api/) e se cola
na aba Letras (fica só no aparelho). **Atenção:** o portal de autenticação e a API
(`api.vagalume.com.br`) costumam responder 503 — se estiverem fora do ar, o app continua
funcionando com as letras locais. Quando a API responde e a música não está na lista, o app
baixa a letra e salva no celular para usar offline.

Letras de músicas comerciais têm direitos autorais: a API do Vagalume não transfere o direito
de exibição. Use só o que você tiver licença para mostrar.

## Desenvolvimento

Requer Node 24+ (exigido pelo Capacitor 9).

```bash
npm install
npm run dev        # abre no navegador; o microfone do computador funciona
npm test           # testes do núcleo (busca, rastreador, biblioteca)
npm run build
```

**GitHub Pages:** o workflow `.github/workflows/pages.yml` gera o build e publica na branch
`gh-pages`. No repositório, em **Settings → Pages**:
1. **Source** = **Deploy from a branch**
2. **Branch** = `gh-pages` / `/ (root)` → Save

O app fica em https://gabrielmarsaro.github.io/Letra-e-Musica/

## Android

Requer Android SDK (Android Studio) e JDK 21.

```bash
npm run android:apk    # gera android/app/build/outputs/apk/debug/app-debug.apk
npm run android:open   # abre no Android Studio
```

A permissão de microfone (`RECORD_AUDIO`) é pedida na primeira vez que o usuário toca no microfone.

## iOS

Requer um Mac com Xcode. O Whisper no navegador precisa de WebAssembly SIMD, disponível a partir do iOS 16.4.

```bash
npm run ios:open       # sincroniza e abre no Xcode; rode no aparelho ou no simulador por lá
```

O texto do pedido de microfone está em `NSMicrophoneUsageDescription`, no `ios/App/App/Info.plist`.

## Ambiente barulhento

O app foi medido com 65 áudios sintéticos (canto + banda, conversa, gritos, coro e festa).
No áudio limpo e com banda, identifica e troca de música com segurança. Com conversa por cima
do canto, acerta cerca de metade. Em festa barulhenta, quase não reconhece — e, o que importa,
**não inventa música** quando ninguém está cantando. O detalhe e como repetir a medição estão
em `avaliacao/README.md`.

Na prática, o microfone precisa ouvir bem quem está cantando: celular perto da boca, ou tablet
apontado para o cantor, ajuda mais do que qualquer ajuste de software. Modelos maiores e
separação de voz do resto do áudio são os próximos caminhos técnicos.

## Próximos passos

- Acelerar a IA no celular com `whisper.cpp` nativo (o `whisper-small` no WebView ainda é lento).
- Separar canto de conversa/banda com um modelo feito para música (denoisers de fala como GTCRN pioram o canto).

