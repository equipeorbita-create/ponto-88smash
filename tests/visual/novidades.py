"""Testa as novidades: janela de fotos (Espelho e Início), PIN obrigatório no 1º acesso, login com PIN,
teclado de PIN no tablet + foto comprimida com hash, e "Redefinir PIN" pelo dono."""
import sys, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import capturar as c, script_simulado
from playwright.sync_api import sync_playwright

srv = c.servidor(); ok = []; S = c.SAIDA
def contexto(b, w, h, uid=None):
    ctx = b.new_context(viewport={"width": w, "height": h}, locale="pt-BR", timezone_id="America/Fortaleza", permissions=["camera"])
    ctx.add_init_script(c.DEMO + (f"\nglobalThis.__demoLogado = {json.dumps(uid)};" if uid else ""))
    ctx.route("https://script.google.com/**", script_simulado.responder)
    ctx.route("https://www.gstatic.com/firebasejs/**", lambda r: r.fulfill(status=200, content_type="text/javascript", body=c.STUB))
    return ctx
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
    base = f"http://127.0.0.1:{c.PORTA}"
    for w, h, pasta in ((1366, 900, "desktop"), (375, 812, "mobile")):
        ctx = contexto(b, w, h, "dono1"); pg = ctx.new_page(); erros = []; pg.on("pageerror", lambda e: erros.append(str(e)))
        pg.goto(f"{base}/app.html#equipe"); pg.wait_for_selector("[data-fotos]", timeout=10000)
        pg.locator("[data-fotos]").first.click(); pg.wait_for_selector("dialog img", timeout=8000); pg.wait_for_timeout(400)
        ok.append((f"{w}: janela de fotos mostra imagens", pg.locator("dialog img").count() >= 1))
        pg.screenshot(path=str(S / pasta / f"fotos-conferencia-{w}.png"))
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        pg.evaluate("location.hash = '#inicio'"); pg.wait_for_timeout(1500)
        ok.append((f"{w}: Início tem botão de fotos", pg.locator("[data-fotos]").count() >= 1))
        if w > 1000:
            pg.evaluate("location.hash = '#usuarios'"); pg.wait_for_timeout(1200)
            pg.locator("details summary").first.click(); pg.locator('[data-acao="pin"]').first.click(); pg.wait_for_timeout(300)
            pg.click("dialog button[value=ok]"); pg.wait_for_timeout(800)
            ok.append(("dono redefine PIN e vê o novo PIN", pg.locator("dialog dd.font-mono").count() == 1))
            pg.screenshot(path=str(S / pasta / f"redefinir-pin-{w}.png"))
        ok.append((f"{w}: sem erros na página", not erros)); ctx.close()
    # 1º acesso: Diego ainda não criou o PIN
    ctx = contexto(b, 390, 844, "f3"); pg = ctx.new_page(); pg.goto(f"{base}/app.html"); pg.wait_for_timeout(1500)
    ok.append(("1º acesso: janela obrigatória 'Crie o seu PIN'", "Crie o seu PIN" in pg.inner_text("dialog")))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
    ok.append(("Esc não fecha a janela obrigatória", pg.evaluate("!!document.querySelector('dialog[open]')")))
    pg.screenshot(path=str(S / "mobile" / "criar-pin-390.png"))
    pg.fill("[name=atual]", "482913"); pg.fill("[name=nova]", "123456"); pg.fill("[name=repetir]", "123456"); pg.click("dialog button[value=ok]"); pg.wait_for_timeout(300)
    ok.append(("PIN fraco é recusado", "fácil" in pg.inner_text("dialog [data-erro]")))
    pg.fill("[name=nova]", "730415"); pg.fill("[name=repetir]", "730415"); pg.click("dialog button[value=ok]"); pg.wait_for_timeout(800)
    ok.append(("PIN criado e sistema liberado", pg.evaluate("!document.querySelector('dialog[open]')") and pg.inner_text("#tituloPagina") == "Meu ponto"))
    ctx.close()
    # login com usuário + PIN
    ctx = contexto(b, 390, 844); pg = ctx.new_page(); pg.goto(f"{base}/index.html"); pg.wait_for_timeout(500)
    pg.fill("#senha", "12ab34"); ok.append(("campo PIN aceita só números", pg.input_value("#senha") == "1234"))
    pg.screenshot(path=str(S / "mobile" / "login-pin-390.png"))
    ctx.close()
    # tablet: teclado de PIN + foto comprimida com hash
    ctx = contexto(b, 1280, 800, "tab1"); pg = ctx.new_page(); erros = []; pg.on("pageerror", lambda e: erros.append(str(e)))
    pg.goto(f"{base}/ponto.html"); pg.wait_for_timeout(1200)
    pg.click('[data-uid="f1"]'); pg.wait_for_timeout(800)
    for n in "4829":
        pg.click(f'[data-tecla="{n}"]')
    pg.screenshot(path=str(S / "tablet" / "tablet-teclado-pin.png"))
    for n in "13":
        pg.click(f'[data-tecla="{n}"]')
    pg.wait_for_timeout(900)
    ok.append(("tablet: 6 números enviam sozinhos e vão para o termo", "termo" in pg.inner_text("#tela").lower()))
    pg.click('[data-a="recuso"]'); pg.wait_for_timeout(400); pg.click('[data-a="tipo"]'); pg.wait_for_timeout(3500)
    reg = pg.evaluate("""() => { const k = [...globalThis.__db.keys()].filter(k => k.startsWith('ponto/f1/registros/')).pop(); return globalThis.__db.get(k); }""")
    ok.append(("tablet: registro guarda só id + hash + tamanho da foto", bool(reg.get("fotoId")) and len(reg.get("fotoHash", "")) == 64 and "imagem" not in reg))
    ok.append((f"tablet: foto comprimida ({reg.get('fotoBytes')} bytes, {reg.get('fotoMime')}) ≤ 40 KB", 0 < (reg.get("fotoBytes") or 0) <= 40000))
    ok.append(("tablet: sem erros", not erros))
    pg.screenshot(path=str(S / "tablet" / "tablet-registrado-com-foto.png"))
    b.close()
srv.shutdown()
for t, v in ok: print(("OK   " if v else "FALHA"), t)
