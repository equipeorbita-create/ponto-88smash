"""Teste do PWA: manifesto válido, service worker ativo e telas abrindo sem internet (cópia guardada)."""
import sys, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import capturar as c
from playwright.sync_api import sync_playwright

srv = c.servidor(); ok = []
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR")
    ctx.add_init_script(c.DEMO)
    ctx.route("https://www.gstatic.com/firebasejs/**", lambda r: r.fulfill(status=200, content_type="text/javascript", body=c.STUB))
    pg = ctx.new_page(); base = f"http://127.0.0.1:{c.PORTA}"
    pg.goto(f"{base}/index.html"); pg.wait_for_timeout(500)
    m = pg.evaluate("fetch('manifest.webmanifest').then(r => r.json())")
    ok.append(("manifesto: nome, ícones 192/512/maskable, standalone",
               m["name"] == "Ponto 88 Smash" and m["display"] == "standalone" and {"192x192", "512x512"} <= {i["sizes"] for i in m["icons"]} and any(i.get("purpose") == "maskable" for i in m["icons"])))
    for i in m["icons"]:
        ok.append((f"ícone existe: {i['src']}", pg.evaluate(f"fetch('{i['src']}').then(r => r.ok)")))
    estado = pg.evaluate("navigator.serviceWorker.ready.then(r => r.active && r.active.state)")
    ok.append(("service worker ativo", estado in ("activated", "activating")))
    pg.reload(); pg.wait_for_timeout(800)  # passa a ser controlada pelo SW e guarda as telas
    pg.goto(f"{base}/privacidade.html"); pg.wait_for_timeout(500)
    ctx.set_offline(True)
    pg.goto(f"{base}/index.html"); pg.wait_for_timeout(500)
    ok.append(("login abre SEM internet", pg.locator("#entrar").count() == 1))
    pg.goto(f"{base}/privacidade.html"); pg.wait_for_timeout(500)
    ok.append(("aviso de privacidade abre SEM internet", "Aviso de privacidade" in pg.inner_text("h1")))
    b.close()
srv.shutdown()
for t, v in ok: print(("OK   " if v else "FALHA"), t)
