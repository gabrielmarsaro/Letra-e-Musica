"""Gera áudios de teste: uma pessoa cantando a música A e depois a B, com ruído de ambiente.

Usa vozes sintéticas do Piper (pt-BR) no lugar do canto e sintetiza banda, burburinho de
conversa, gritos e coro. Saída em avaliacao/saida/<caso>.f32 (mono, 16 kHz, float32) e
avaliacao/saida/casos.json com o momento em que cada música começa e termina.

Uso: python3 avaliacao/gerar_cenarios.py --vozes /pasta/com/modelos/piper
"""

import argparse
import hashlib
import json
import subprocess
import wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, resample_poly, sosfilt

TAXA = 16000
RAIZ = Path(__file__).resolve().parent
SAIDA = RAIZ / "saida"
rng = np.random.default_rng(42)

PARES = [
    ("ciranda-cirandinha", "se-essa-rua-fosse-minha"),
    ("o-cravo-e-a-rosa", "terezinha-de-jesus"),
    ("peixe-vivo", "marcha-soldado"),
    ("alecrim-dourado", "atirei-o-pau-no-gato"),
    ("pirulito-que-bate-bate", "ciranda-cirandinha"),
]

CONVERSAS = [
    "Nossa, essa festa está muito boa, você viu quem chegou agora?",
    "Pega mais uma cerveja pra mim, por favor, que a minha acabou.",
    "Amanhã eu preciso acordar cedo para trabalhar, mas vou ficar mais um pouco.",
    "Ela falou que vinha, mas até agora não apareceu ninguém.",
    "O churrasco está quase pronto, só falta a picanha.",
    "Você lembra daquela viagem que a gente fez pra praia no ano passado?",
    "Cuidado com o copo, quase derrubou tudo na mesa.",
    "Meu celular está sem bateria, alguém tem um carregador aí?",
    "A gente podia marcar um futebol no domingo de manhã.",
    "Esse som está alto demais, não estou ouvindo nada do que você fala.",
]
GRITOS = ["Uhuuuu!", "Vai, vai, vai!", "Isso aí!", "Mais uma, mais uma!", "Aêêê!", "Bora, pessoal!"]


def piper(texto: str, voz: str, vozes: Path, escala: float = 1.3) -> np.ndarray:
    cache = SAIDA / "tts" / f"{voz}-{escala}-{hashlib.md5(texto.encode()).hexdigest()[:12]}.wav"
    if not cache.exists():
        cache.parent.mkdir(parents=True, exist_ok=True)
        modelo = next(vozes.glob(f"pt_BR-{voz}-*.onnx"))
        subprocess.run(
            ["python3", "-m", "piper", "-m", str(modelo), "--length-scale", str(escala), "-f", str(cache)],
            input=texto.encode(), check=True, capture_output=True,
        )
    with wave.open(str(cache)) as w:
        dados = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
        return resample_poly(dados, TAXA, w.getframerate()).astype(np.float32)


def rms(x: np.ndarray) -> float:
    ativo = x[np.abs(x) > 1e-3]
    return float(np.sqrt(np.mean(ativo**2))) if ativo.size else 1e-9


def tom(freq: float, dur: float, harmonicos: int = 6) -> np.ndarray:
    t = np.arange(int(dur * TAXA)) / TAXA
    return sum(np.sin(2 * np.pi * freq * h * t) / h for h in range(1, harmonicos + 1)).astype(np.float32)


def banda(dur: float) -> np.ndarray:
    """Bateria a 120 BPM, baixo e acordes na mesma faixa de frequência da voz."""
    n = int(dur * TAXA)
    x = np.zeros(n, dtype=np.float32)
    batida = TAXA // 2
    t = np.arange(int(0.25 * TAXA)) / TAXA
    bumbo = (np.sin(2 * np.pi * 55 * t * (1 + 2 * np.exp(-t * 30))) * np.exp(-t * 12)).astype(np.float32)
    caixa = (rng.normal(size=t.size) * np.exp(-t * 25)).astype(np.float32) * 0.5
    chimbal = sosfilt(butter(4, 6000, "hp", fs=TAXA, output="sos"), rng.normal(size=int(0.05 * TAXA))).astype(np.float32) * 0.3
    acordes = [(220.0, 277.2, 329.6), (293.7, 370.0, 440.0), (329.6, 415.3, 493.9), (246.9, 311.1, 370.0)]
    for i, inicio in enumerate(range(0, n, batida)):
        def somar(som, deslocamento=0):
            a = inicio + deslocamento
            b = min(n, a + som.size)
            if a < n:
                x[a:b] += som[: b - a]
        somar(bumbo if i % 2 == 0 else caixa)
        somar(chimbal, batida // 2)
        if i % 4 == 0:
            raiz = acordes[(i // 4) % len(acordes)]
            dur_acorde = 4 * batida / TAXA
            env = np.minimum(1, np.linspace(0, 8, int(dur_acorde * TAXA)))
            somar((sum(tom(f, dur_acorde) for f in raiz) * env * 0.25).astype(np.float32))
            somar((tom(raiz[0] / 2, dur_acorde, 3) * env * 0.6).astype(np.float32))
    return x


def espalhar(clipes: list[np.ndarray], dur: float, densidade: float) -> np.ndarray:
    n = int(dur * TAXA)
    x = np.zeros(n, dtype=np.float32)
    for _ in range(int(densidade * dur)):
        c = clipes[rng.integers(len(clipes))]
        a = int(rng.integers(0, max(1, n - c.size)))
        x[a : a + c.size] += c[: n - a] * rng.uniform(0.5, 1.0)
    return x


def ajustar(ruido: np.ndarray, voz_rms: float, snr_db: float) -> np.ndarray:
    return ruido * (voz_rms / rms(ruido)) / (10 ** (snr_db / 20))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--vozes", type=Path, required=True)
    args = p.parse_args()
    SAIDA.mkdir(exist_ok=True)

    cantigas = json.loads(subprocess.run(
        ["node", "--input-type=module", "-e",
         "import('./src/lib/cantigas.ts').then(m => console.log(JSON.stringify(m.CANTIGAS)))"],
        cwd=RAIZ.parent, capture_output=True, text=True, check=True,
    ).stdout)
    letras = {c["id"]: c["letra"].replace("\n", ". ") for c in cantigas}

    conversas = [piper(t, v, args.vozes, 1.0) for t in CONVERSAS for v in ("cadu", "jeff", "edresson")]
    gritos = [piper(t, v, args.vozes, 1.0) * 2 for t in GRITOS for v in ("cadu", "jeff", "faber")]

    cenarios = {
        "limpo": {},
        "banda_+5dB": {"banda": 5},
        "banda_0dB": {"banda": 0},
        "conversa_+5dB": {"conversa": 5},
        "conversa_0dB": {"conversa": 0},
        "gritos": {"gritos": 0},
        "coro": {"coro": True},
        "festa_+5dB": {"banda": 8, "conversa": 8, "gritos": 5, "coro": True},
        "festa_0dB": {"banda": 3, "conversa": 3, "gritos": 0, "coro": True},
        "festa_-5dB": {"banda": -2, "conversa": -2, "gritos": -5, "coro": True},
    }

    casos = []
    for a, b in PARES:
        va, vb = piper(letras[a], "faber", args.vozes), piper(letras[b], "faber", args.vozes)
        inicio_a, pausa, fim = 4.0, 2.0, 6.0
        inicio_b = inicio_a + va.size / TAXA + pausa
        dur = inicio_b + vb.size / TAXA + fim
        voz = np.zeros(int(dur * TAXA), dtype=np.float32)
        voz[int(inicio_a * TAXA) : int(inicio_a * TAXA) + va.size] += va
        voz[int(inicio_b * TAXA) : int(inicio_b * TAXA) + vb.size] += vb
        coro = np.zeros_like(voz)
        for v, atraso in (("cadu", 0.15), ("jeff", 0.3)):
            for letra, ini in ((letras[a], inicio_a), (letras[b], inicio_b)):
                c = piper(letra, v, args.vozes)
                k = int((ini + atraso) * TAXA)
                coro[k : k + c.size] += c[: coro.size - k] * 0.7
        base = rms(voz)
        for nome, cfg in cenarios.items():
            mix = voz.copy()
            if cfg.get("coro"):
                mix += coro
            if "banda" in cfg:
                mix += ajustar(banda(dur)[: mix.size], base, cfg["banda"])
            if "conversa" in cfg:
                mix += ajustar(espalhar(conversas, dur, 1.2), base, cfg["conversa"])
            if "gritos" in cfg:
                mix += ajustar(espalhar(gritos, dur, 0.25), base, cfg["gritos"])
            mix /= max(1.0, float(np.abs(mix).max()) / 0.95)
            caso = f"{a}__{b}__{nome}"
            mix.astype(np.float32).tofile(SAIDA / f"{caso}.f32")
            casos.append({
                "caso": caso, "cenario": nome,
                "musicas": [
                    {"id": a, "inicio": inicio_a, "fim": inicio_a + va.size / TAXA},
                    {"id": b, "inicio": inicio_b, "fim": inicio_b + vb.size / TAXA},
                ],
                "duracao": dur,
            })
    # Sem ninguém cantando: qualquer música identificada aqui é um falso positivo.
    negativos = {
        "sem_canto_conversa": {"conversa": 0},
        "sem_canto_banda": {"banda": 0},
        "sem_canto_festa": {"banda": 3, "conversa": 3, "gritos": 0},
    }
    for i in range(len(PARES)):
        dur = 50.0
        for nome, cfg in negativos.items():
            mix = np.zeros(int(dur * TAXA), dtype=np.float32)
            referencia = 0.1
            if "banda" in cfg:
                mix += ajustar(banda(dur), referencia, cfg["banda"])
            if "conversa" in cfg:
                mix += ajustar(espalhar(conversas, dur, 1.2), referencia, cfg["conversa"])
            if "gritos" in cfg:
                mix += ajustar(espalhar(gritos, dur, 0.25), referencia, cfg["gritos"])
            mix /= max(1.0, float(np.abs(mix).max()) / 0.95)
            caso = f"negativo{i}__{nome}"
            mix.astype(np.float32).tofile(SAIDA / f"{caso}.f32")
            casos.append({"caso": caso, "cenario": nome, "musicas": [], "duracao": dur})

    (SAIDA / "casos.json").write_text(json.dumps(casos, indent=1, ensure_ascii=False))
    print(f"{len(casos)} casos gerados em {SAIDA}")


if __name__ == "__main__":
    main()
