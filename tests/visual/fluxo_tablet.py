"""Fluxo do tablet com Firebase simulado: nome -> senha -> termo -> tipo -> registrado. Salva em docs/ux-ui-review/tablet/fluxo-*.png"""
import sys, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import capturar as c, script_simulado
from playwright.sync_api import sync_playwright

def main(w=1280, h=800, pref="fluxo"):
    srv = c.servidor(); erros = []
    pasta = c.SAIDA / "tablet"; pasta.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
        ctx = b.new_context(viewport={"width": w, "height": h}, locale="pt-BR", timezone_id="America/Fortaleza", permissions=["camera"])
        ctx.add_init_script(c.DEMO + '\nglobalThis.__demoLogado = "tab1";')
        ctx.route("https://script.google.com/**", script_simulado.responder)
        ctx.route("https://www.gstatic.com/firebasejs/**", lambda r: r.fulfill(status=200, content_type="text/javascript", body=c.STUB))
        ctx.route(lambda u: not u.startswith("https://script.google.com/") and not u.startswith("https://www.gstatic.com/firebasejs/") and not u.startswith(f"http://127.0.0.1:{c.PORTA}") and not u.startswith(("data:", "blob:")), lambda r: r.abort())
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: erros.append(str(e)))
        pg.goto(f"http://127.0.0.1:{c.PORTA}/ponto.html"); pg.wait_for_timeout(1200)
        foto = lambda n: pg.screenshot(path=str(pasta / f"{pref}-{n}.png"))
        pg.click('[data-uid="f1"]'); pg.wait_for_timeout(700); foto("1-senha")          # Bruno: sem rosto -> senha
        [pg.click(f'[data-tecla="{n}"]') for n in "482913"]; pg.wait_for_timeout(900); foto("2-termo")
        pg.click('[data-a="recuso"]'); pg.wait_for_timeout(600); foto("3-tipo")
        pg.click('[data-a="tipo"]'); pg.wait_for_timeout(2500); foto("4-registrado")
        pg.click("#privTablet"); pg.wait_for_timeout(400); foto("5-privacidade"); pg.keyboard.press("Escape")
        pg.wait_for_timeout(6500)
        pg.click('[data-uid="f2"]'); pg.wait_for_timeout(2500); foto("6-camera")         # Carla: tem rosto -> câmera
        b.close()
    srv.shutdown()
    print("\n".join(erros) or "sem erros de página")

if __name__ == "__main__":
    main(*(int(x) for x in sys.argv[1:3])) if len(sys.argv) > 2 else main()
