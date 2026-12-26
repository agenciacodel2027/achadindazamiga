"""Posta no Instagram o que estiver APROVADO em marketing.json e já na hora.
Segurança: marca "publicando" e envia ao GitHub ANTES de postar, então uma queda
no meio nunca causa post repetido. Sem os segredos, não faz nada."""
import json, os, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone

ARQ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "marketing.json")
API = "https://graph.facebook.com/v27.0/"
BR = timezone(timedelta(hours=-3))
TOKEN, SITE = (os.environ.get(k, "").strip() for k in ("IG_TOKEN", "SITE_URL"))
PERFIL = "achadindazamiga"  # trava: o robô só posta nesta conta
CONTA = ""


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


def conectar():
    """Acha a conta da lojinha entre as que a chave alcança e recusa qualquer outra."""
    global CONTA
    contas = api("me/assigned_instagram_accounts", fields="id,username", limit="100").get("data", [])
    CONTA = next((str(c["id"]) for c in contas if c.get("username") == PERFIL), "")
    if not CONTA:
        raise RuntimeError("a chave não alcança @%s (alcança: %s)" % (PERFIL, ", ".join("@" + c.get("username", "?") for c in contas) or "nenhuma"))


def validade():
    """Avisa quando a chave está perto de vencer. Nunca mostra a chave."""
    try:
        fim = api("debug_token", input_token=TOKEN)["data"].get("expires_at", 0)
    except Exception:
        print("Não deu para ver a validade da chave."); return
    if not fim:
        print("Chave sem data para vencer."); return
    dias = int((fim - time.time()) // 86400)
    print("Chave vence em", dias, "dias")
    if dias < 15:
        sys.exit("A chave do Instagram vence em %s dias: gerar outra e trocar o IG_TOKEN." % dias)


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


def tem_ia(p):
    """Rótulo de IA ligado, menos nos posts dos robôs, que só usam foto de produto."""
    return p.get("ia", not p.get("auto"))


def story(d, p, agora):
    """Põe na fila o Story do post que acabou de sair: o mesmo vídeo ou a arte em pé. Sai na rodada seguinte."""
    i = "st-" + p["id"]
    if p["formato"] not in ("Foto", "Reel") or p.get("semStory") or any(x["id"] == i for x in d["posts"]):
        return
    d["posts"].append({"id": i, "data": agora.strftime("%Y-%m-%dT%H:%M"), "formato": "Stories", "tema": "Story: " + p["tema"], "legenda": "",
                       "midia": [p.get("story") or p["midia"][0]], "status": "aprovado", "erro": "", "ia": tem_ia(p), **({"semOk": True} if p.get("semOk") else {})})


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
    ia = {"is_ai_generated": "true"} if tem_ia(p) else {}
    if f == "Carrossel":
        filhos = [esperar(um(x, is_carousel_item="true", **({"media_type": "VIDEO"} if x.lower().endswith(".mp4") else {}))) for x in m]
        return esperar(api(CONTA + "/media", "POST", media_type="CAROUSEL", children=",".join(filhos), caption=p["legenda"], **ia)["id"])
    if f == "Stories":
        return esperar(um(m[0], media_type="STORIES", **ia))
    return esperar(um(m[0], caption=p["legenda"], **ia, **({"media_type": "REELS"} if f == "Reel" else {})))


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
            robos = json.load(a)["robos"]
            if not robos["postador"]["ligado"]:
                print("Postador pausado no painel."); return 0
    except FileNotFoundError:
        robos = {}
    auto = robos.get("automatico", {}).get("ligado", False)  # desligou no painel: post sem aprovação não sai mais
    fila = sorted((p for p in d["posts"] if p["status"] == "aprovado" and quando(p) <= agora and (auto or not p.get("semOk"))), key=quando)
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
    if not (TOKEN and SITE):
        print("Falta o segredo IG_TOKEN. Nada foi postado."); return 0
    try:
        conectar()
    except Exception as e:  # chave com problema: a fila fica como está
        print("::error::Instagram não conectou:", e); return 1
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
    if p["status"] == "publicado" and tem_ia(p):
        try:
            if not api(p["ig"], fields="is_ai_generated").get("is_ai_generated"):
                p["erro"] = "saiu sem o rótulo de IA: ligar no app"
        except Exception:
            p["erro"] = "conferir o rótulo de IA no app"
    if p["status"] == "publicado":
        story(d, p, agora)
    gravar(d, "Robo: " + p["status"])
    return 0 if p["status"] == "publicado" else 1


if __name__ == "__main__":
    if "--testar" in sys.argv:  # confere a ligação sem postar nada
        if not TOKEN:
            sys.exit("Falta o segredo IG_TOKEN.")
        conectar()
        uso = api(CONTA + "/content_publishing_limit", fields="quota_usage")
        print("LIGADO em @%s, com permissão de postar. Nada foi publicado." % PERFIL, uso.get("data"))
        validade()
        sys.exit(0)
    sys.exit(rodar(datetime.now(BR), "--simular" in sys.argv))
