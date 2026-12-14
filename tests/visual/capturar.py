"""Teste visual do Ponto 88 Smash: abre as telas reais no Chromium (Playwright), com Firebase SIMULADO,
em larguras de computador e celular. Salva capturas em docs/ux-ui-review/ e aponta problemas
(rolagem lateral, erros no console). Uso:  python3 tests/visual/capturar.py [filtro]
"""
import http.server, socketserver, threading, os, sys, json, functools
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import script_simulado
from pathlib import Path
from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parents[2]
SAIDA = RAIZ / "docs" / "ux-ui-review"
STUB = (RAIZ / "tests/visual/firebase-simulado.js").read_text()
DEMO = (RAIZ / "tests/visual/dados-demo.js").read_text()
PORTA = 8765

DESKTOP = {"1280": (1280, 720), "1366": (1366, 768), "1440": (1440, 900), "1920": (1920, 1080)}
MOBILE = {"320": (320, 640), "360": (360, 740), "375": (375, 812), "390": (390, 844), "414": (414, 896)}
TABLET = {"tablet-deitado": (1280, 800), "tablet-em-pe": (800, 1280)}

# (nome, usuário logado, página, ação extra)
CENARIOS = [
    ("login", None, "index.html", None),
    ("privacidade", None, "privacidade.html", None),
    ("inicio-dono", "dono1", "app.html#inicio", None),
    ("equipe-espelho", "dono1", "app.html#equipe", None),
    ("equipe-escala", "dono1", "app.html#equipe", "aba:escala"),
    ("equipe-frequencia", "dono1", "app.html#equipe", "aba:frequencia"),
    ("equipe-ajustes", "dono1", "app.html#equipe", "aba:ajustes"),
    ("equipe-fechamento", "dono1", "app.html#equipe", "aba:fechamento"),
    ("usuarios", "dono1", "app.html#usuarios", None),
    ("meu-ponto-funcionario", "f2", "app.html#meu-ponto", None),
    ("inicio-gerente", "ger1", "app.html#inicio", None),
    ("tablet", "tab1", "ponto.html", None),
]


class Silencioso(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def servidor():
    h = functools.partial(Silencioso, directory=str(RAIZ))
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    s = socketserver.ThreadingTCPServer(("127.0.0.1", PORTA), h)
    s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


def rodar(filtro=""):
    so = [x for x in os.environ.get("LARGURAS", "").split(",") if x]
    srv = servidor()
    problemas = []
    with sync_playwright() as p:
        nav = p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
        for nome, uid, pagina, acao in CENARIOS:
            if filtro and filtro not in nome:
                continue
            telas = {**DESKTOP, **MOBILE} if nome != "tablet" else {**TABLET, "360": MOBILE["360"]}
            for rotulo, (w, h) in telas.items():
                if so and rotulo not in so:
                    continue
                ctx = nav.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, locale="pt-BR", timezone_id="America/Fortaleza",
                                      permissions=["camera"])
                ctx.add_init_script(DEMO + (f"\nglobalThis.__demoLogado = {json.dumps(uid)};" if uid else ""))
                ctx.route("https://script.google.com/**", script_simulado.responder)
                ctx.route("https://www.gstatic.com/firebasejs/**", lambda r: r.fulfill(status=200, content_type="text/javascript", body=STUB))
                ctx.route(lambda url: not url.startswith("https://script.google.com/") and not url.startswith("https://www.gstatic.com/firebasejs/") and not url.startswith(f"http://127.0.0.1:{PORTA}") and not url.startswith("data:") and not url.startswith("blob:"), lambda r: r.abort())
                pg = ctx.new_page()
                erros = []
                pg.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
                pg.on("pageerror", lambda e: erros.append(str(e)))
                pg.goto(f"http://127.0.0.1:{PORTA}/{pagina}", wait_until="load")
                pg.wait_for_timeout(900)
                if acao and acao.startswith("aba:"):
                    pg.click(f'[data-aba="{acao[4:]}"]')
                    pg.wait_for_timeout(900)
                largura = pg.evaluate("() => document.documentElement.scrollWidth")
                pasta = SAIDA / ("mobile" if int(w) < 700 and nome != "tablet" else "tablet" if nome == "tablet" else "desktop")
                pasta.mkdir(parents=True, exist_ok=True)
                arq = pasta / f"{nome}-{rotulo}.png"
                pg.screenshot(path=str(arq), full_page=True)
                if int(w) < 700:  # no celular, também a tela como a pessoa vê (menu inferior preso embaixo)
                    pg.screenshot(path=str(arq).replace(".png", "-tela.png"))
                # textos cortados: elementos cujo conteúdo passa da largura (exceto áreas com rolagem própria)
                cortes = pg.evaluate("""() => [...document.querySelectorAll('body *')].filter(e => {
                    const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false;
                    const r = e.getBoundingClientRect(); if (!r.width) return false;
                    return r.right > window.innerWidth + 1 && !e.closest('.overflow-x-auto,.overflow-auto,.segmentos,dialog');
                }).slice(0, 3).map(e => e.tagName + '.' + (e.className || '').toString().slice(0, 40))""")
                for c in cortes:
                    problemas.append(f"FORA DA TELA: {nome} @ {rotulo}: {c}")
                if largura > w + 1:
                    problemas.append(f"ROLAGEM LATERAL: {nome} @ {rotulo}: {largura}px > {w}px")
                for e in erros:
                    if "ERR_FAILED" in e or "net::" in e:
                        continue
                    problemas.append(f"CONSOLE: {nome} @ {rotulo}: {e[:200]}")
                ctx.close()
        nav.close()
    srv.shutdown()
    unicos = sorted(set(problemas))
    print("\n".join(unicos) if unicos else "Nenhum problema encontrado.")
    return unicos


if __name__ == "__main__":
    rodar(sys.argv[1] if len(sys.argv) > 1 else "")
