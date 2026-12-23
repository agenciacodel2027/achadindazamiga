"""Posta no Instagram o que estiver APROVADO em marketing.json e já na hora.
Segurança: marca "publicando" e envia ao GitHub ANTES de postar, então uma queda
no meio nunca causa post repetido. Sem os segredos, não faz nada."""
import json, os, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone

ARQ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "marketing.json")
API = "https://graph.instagram.com/v23.0/"
BR = timezone(timedelta(hours=-3))
TOKEN, CONTA, SITE = (os.environ.get(k, "").strip() for k in ("IG_TOKEN", "IG_USER_ID", "SITE_URL"))


def api(caminho, metodo="GET", **p):
    corpo = urllib.parse.urlencode(p)
    url = API + caminho + ("?" + corpo if metodo == "GET" and corpo else "")
    req = urllib.request.Request(url, data=corpo.encode() if metodo == "POST" else None, method=metodo,
                                 headers={"Authorization": "Bearer " + TOKEN})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            msg = json.load(e)["error"]["message"]
        except Exception:
            msg = "erro %s" % e.code
        raise RuntimeError("Instagram: " + msg)


def url(m):
    return m if m.startswith("https://") else SITE.rstrip("/") + "/" + m


def problema(p, agora):
    n, v = len(p["midia"]), sum(m.lower().endswith(".mp4") for m in p["midia"])
    if "{{" in p["legenda"]:
        return "legenda com {{ }} para completar"
    if len(p["legenda"]) > 2200:
        return "legenda com mais de 2200 letras"
    ok = {"Reel": n == 1 and v == 1, "Foto": n == 1 and v == 0, "Carrossel": 2 <= n <= 10, "Stories": n == 1}
    if not ok.get(p["formato"]):
        return "arquivos não combinam com o formato " + p["formato"]
    if agora - quando(p) > timedelta(hours=24):
        return "passou mais de 24 horas do horário"
    return ""


def quando(p):
    return datetime.fromisoformat(p["data"]).replace(tzinfo=BR)


def criar(p):
    def um(m, **extra):
        return api(CONTA + "/media", "POST", **{("video_url" if m.lower().endswith(".mp4") else "image_url"): url(m)}, **extra)["id"]

    def esperar(i):
        for _ in range(60):
            s = api(i, fields="status_code").get("status_code")
            if s == "FINISHED":
                return i
            if s in ("ERROR", "EXPIRED"):
                raise RuntimeError("o Instagram não aceitou o arquivo")
            time.sleep(5)
        raise RuntimeError("o Instagram demorou demais para preparar o arquivo")

    f, m = p["formato"], p["midia"]
    if f == "Carrossel":
        filhos = [esperar(um(x, is_carousel_item="true", **({"media_type": "VIDEO"} if x.lower().endswith(".mp4") else {}))) for x in m]
        return esperar(api(CONTA + "/media", "POST", media_type="CAROUSEL", children=",".join(filhos), caption=p["legenda"])["id"])
    if f == "Stories":
        return esperar(um(m[0], media_type="STORIES"))
    return esperar(um(m[0], caption=p["legenda"], **({"media_type": "REELS"} if f == "Reel" else {})))


def gravar(d, msg):
    with open(ARQ, "w", encoding="utf-8") as a:
        json.dump(d, a, ensure_ascii=False, indent=2)
    if os.environ.get("GITHUB_ACTIONS"):
        for c in (["git", "add", "marketing.json"], ["git", "commit", "-m", msg], ["git", "pull", "--rebase"], ["git", "push"]):
            subprocess.run(c, check=True, cwd=os.path.dirname(ARQ))


def rodar(agora, simular):
    with open(ARQ, encoding="utf-8") as a:
        d = json.load(a)
    try:
        with open(os.path.join(os.path.dirname(ARQ), "equipe.json"), encoding="utf-8") as a:
            if not json.load(a)["robos"]["postador"]["ligado"]:
                print("Postador pausado no painel."); return 0
    except FileNotFoundError:
        pass
    fila = sorted((p for p in d["posts"] if p["status"] == "aprovado" and quando(p) <= agora), key=quando)
    print(len(fila), "post(s) aprovado(s) na hora")
    if not fila:
        return 0
    p = fila[0]  # um por rodada
    erro = problema(p, agora)
    if simular:
        print("SIMULAÇÃO:", p["tema"], "->", erro or "postaria agora")
        return 0
    if erro:
        p.update(status="erro", erro=erro); gravar(d, "Robo: post com problema"); return 0
    if not (TOKEN and CONTA and SITE):
        print("Faltam os segredos IG_TOKEN, IG_USER_ID ou SITE_URL. Nada foi postado."); return 0
    p.update(status="publicando", erro=""); gravar(d, "Robo: publicando")
    try:
        pronto = criar(p)
    except Exception as e:  # nada foi ao ar ainda, pode tentar de novo
        p.update(status="erro", erro=str(e)); gravar(d, "Robo: erro"); return 1
    try:
        p["ig"] = api(CONTA + "/media_publish", "POST", creation_id=pronto)["id"]
        p["status"] = "publicado"
    except Exception as e:  # pode ter saído: fica "publicando" para conferir
        p["erro"] = str(e)
    gravar(d, "Robo: " + p["status"])
    return 0 if p["status"] == "publicado" else 1


if __name__ == "__main__":
    sys.exit(rodar(datetime.now(BR), "--simular" in sys.argv))
