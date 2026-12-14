"""Teste de teclado: entra no sistema só com Tab/Enter, abre e fecha uma janela com Esc, aciona um horário do espelho com Enter."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import capturar as c
from playwright.sync_api import sync_playwright

srv = c.servidor(); ok = []
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 1366, "height": 768}, locale="pt-BR", timezone_id="America/Fortaleza")
    ctx.add_init_script(c.DEMO)
    ctx.route("https://www.gstatic.com/firebasejs/**", lambda r: r.fulfill(status=200, content_type="text/javascript", body=c.STUB))
    pg = ctx.new_page(); pg.goto(f"http://127.0.0.1:{c.PORTA}/index.html"); pg.wait_for_timeout(600)
    pg.keyboard.press("Tab"); ok.append(("Tab vai para o e-mail", pg.evaluate("document.activeElement.id") == "email"))
    pg.keyboard.type("dono@demo.test"); pg.keyboard.press("Tab"); pg.keyboard.type("482913"); pg.keyboard.press("Enter")
    pg.wait_for_url("**/app.html**", timeout=5000); pg.wait_for_timeout(1200)
    ok.append(("Enter entra no sistema", "app.html" in pg.url))
    pg.keyboard.press("Tab"); ok.append(("1º Tab: link 'Pular para o conteúdo'", pg.evaluate("document.activeElement.textContent.trim()") == "Pular para o conteúdo"))
    foco = pg.evaluate("getComputedStyle(document.activeElement).outlineStyle + '|' + getComputedStyle(document.activeElement).position")
    ok.append(("foco visível no link", "fixed" in foco))
    pg.evaluate("location.hash = '#equipe'"); pg.wait_for_selector("[data-reg]", timeout=8000)
    pg.focus("[data-reg]"); pg.keyboard.press("Enter"); pg.wait_for_timeout(300)
    ok.append(("Enter num horário abre a correção", pg.evaluate("!!document.querySelector('dialog[open]')")))
    ok.append(("foco vai para dentro da janela", pg.evaluate("!!document.activeElement.closest('dialog')")))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    ok.append(("Esc fecha a janela", pg.evaluate("!document.querySelector('dialog[open]')")))
    b.close()
srv.shutdown()
for t, v in ok: print(("OK   " if v else "FALHA"), t)
