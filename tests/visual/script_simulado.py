"""Script do Google SIMULADO (só nos testes): devolve fotos de demonstração, aceita upload e redefinição de PIN."""
import base64, io, json, hashlib
from PIL import Image, ImageDraw

def _foto_demo(cor, texto):
    im = Image.new("RGB", (480, 360), cor); g = ImageDraw.Draw(im)
    g.ellipse((170, 70, 310, 230), fill=(230, 200, 170)); g.rectangle((150, 240, 330, 360), fill=(60, 60, 70))
    g.rectangle((0, 316, 480, 360), fill=(0, 0, 0)); g.text((10, 330), texto, fill=(255, 219, 180))
    b = io.BytesIO(); im.save(b, "JPEG", quality=60); return b.getvalue()

FOTOS = {}
def foto(id_, cor, texto):
    dados = _foto_demo(cor, texto); FOTOS[id_] = dados; return hashlib.sha256(dados).hexdigest()

def responder(route):
    req = route.request
    if req.method != "POST":
        return route.fulfill(status=200, content_type="application/json", body='{"ok":true}')
    d = json.loads(req.post_data or "{}")
    if d.get("acao") == "ver":
        for i in d.get("fileIds", []):
            if i.startswith("demo") and i not in FOTOS: foto(i, (120 + hash(i) % 100, 90, 70), "Foto de demonstracao " + i)
        fotos = {i: ({"mime": "image/jpeg", "base64": base64.b64encode(FOTOS[i]).decode(), "hash": hashlib.sha256(FOTOS[i]).hexdigest()} if i in FOTOS else {"erro": "nao_encontrada"}) for i in d.get("fileIds", [])}
        out = {"ok": True, "fotos": fotos}
    elif d.get("acao") == "redefinirPin":
        out = {"ok": True}
    elif d.get("acao") == "definirLogin":
        out = {"ok": True, "email": d.get("login", "") + "@ponto88smash.app"}
    else:
        dados = base64.b64decode(d.get("imagem", "")); h = hashlib.sha256(dados).hexdigest()
        out = {"ok": h == d.get("hash"), "erro": None if h == d.get("hash") else "hash_diferente", "id": "upload" + h[:10], "url": "https://drive.google.com/file/d/upload" + h[:10] + "/view", "hash": h, "bytes": len(dados)}
        FOTOS["upload" + h[:10]] = dados
    route.fulfill(status=200, content_type="application/json", body=json.dumps(out))
