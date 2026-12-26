"""Equipe da lojinha: roda sozinha no GitHub, por regras, sem IA paga e sem o Claude.
Com o robô "automatico" DESLIGADO, produto novo e post saem como RASCUNHO e esperam o OK no painel.
Com ele LIGADO (autorizado pelos donos em 25/12/2026): até 3 produtos da Shopee por dia no site e até 2 posts por dia, com as travas abaixo.
Uso: python equipe.py            (roda todos os ligados)
     python equipe.py marketing  (roda só um)"""
import csv, hashlib, html, io, json, os, re, shutil, subprocess, sys, tempfile, time, unicodedata, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROBO = Path(__file__).resolve().parent
SITE = ROBO.parent
BR = timezone(timedelta(hours=-3))
SHOPEE = "https://open-api.affiliate.shopee.com.br/graphql"
APP, SENHA = (os.environ.get(k, "").strip() for k in ("SHOPEE_APP_ID", "SHOPEE_SECRET"))
FEED = os.environ.get("SHOPEE_FEED", "").strip()  # planilha oficial da Shopee (Criativo > Feed de produto), renovada todo dia
AFILIADA = "18379841454"  # código da Kenia na Shopee: é ele que garante a comissão
LINK_OK = re.compile(r"^https://(onelink\.shein\.com|s\.shopee\.com\.br)/\S+$")
# Fora da lojinha: cópia de marca, promessa de saúde, íntimo, adulto e proibidos
FORA = re.compile(r"r[eé]plica|inspirad|contratipo|primeira linha|emagrec|detox|rem[eé]dio|suplement|clareador (de|para)? ?(virilha|[ií]ntim)|virilha|[ií]ntim|sexy ?shop|er[oó]tic|vape|cigarr|arma|faca t[aá]tica|bebida|vinho tinto \d", re.I)
BUSCAS = {"vestido feminino": "Moda", "conjunto feminino": "Moda", "biquini": "Praia", "maquiagem": "Beleza", "organizador casa": "Casa", "bolsa feminina": "Acessórios"}
FEED_CATS = {"Women Clothes": "Moda", "Beauty": "Beleza", "Home & Living": "Casa", "Fashion Accessories": "Acessórios", "Women Bags": "Acessórios"}
FEED_FORA = re.compile(r"\b(broca|parafuso|furadeira|ferramenta|masculin\w*|infantil|beb[eê]|menin[ao]|atacado|revenda|pe[cç]as? de reposi|piercing|anti ?-?envelhec\w*|anti ?-?rugas|anti ?-?idade|instant[aâ]ne[oa]|milagr\w*|cresciment\w*|cura|lingerie|sexy|personalizad[ao])", re.I)
FEED_FORA_TIPO = {"Tools & Home Improvement", "Gardening", "Safety & Security"}
# Travas do automático: só o que tem cara de lojinha, e a palavra precisa vir no começo do nome
AUTO_SIM = {
    "Moda": r"vestido|conjunto|blusa|blusinha|regata|saia|short|shorts|cal[cç]a|macac[aã]o|macaquinho|cropped|camisa|camiseta|bermuda|pantalona|cardigan|jaqueta|blazer|kimono",
    "Beleza": r"batom|r[ií]mel|paleta|pinc[eé]l|pinc[eé]is|gloss|m[aá]scara (de c[ií]lios|capilar|de hidrata\w+)|shampoo|hidratante|esponja|necessaire|blush|corretivo|delineador|escova|iluminador|esmalte",
    "Casa": r"toalhas?|jogo de (cama|len[cç]ol|ta[cç]as|copos|toalhas?|panelas|x[ií]caras)|len[cç]ol|colcha|cobre ?leito|ta[cç]as?|copos?|garrafa|x[ií]caras?|potes?|organizador|almofada|cortina|tapete|manta|lumin[aá]ria|abajur|vaso|tigelas?|canecas?|fronhas?|bandeja|cesto",
    "Acessórios": r"bolsa|brincos?|colar|pulseiras?|[oó]culos de sol|cinto|mochila|carteira|rel[oó]gio|tiara|presilhas?|len[cç]o"}
AUTO_NAO = re.compile(r"calcinha|suti[aã]|cueca|lingerie|sensual|sexy|camisola|baby ?doll|fio dental|bod(y|ies)|transparen|biqu[ií]ni|mai[oô]|decot|cinta|modelador|cosplay|fantasia|pole|sado|masculin|infantil|juvenil|beb[eê]|kids|pet\b|cachorr|gato|crist[aã]|cat[oó]lic|evang[eé]lic|umbanda|time|futebol|flamengo|corinthians|palmeiras|nike|adidas|puma|lacoste|gucci|chanel|dior|prada|vuitton|hermes|versace|burberry|calvin|tommy|ray ?-?ban|oakley|rolex|pandora|vivara|disney|stitch|hello kitty|barbie|stanley|kit \d{2,}|\d{3,}|defeito|usad[oa]|avulso|esquerda|direita|bolsonar|lula|petista|patriota|pol[ií]tic|religios|nossa senhora|santo|santa|jesus|b[ií]blic|orix|harry|potter|hulk|marvel|crep[uú]sculo|anime|naruto|basquete|meme|stresse|uniforme|scrub|jaleco|enfermagem|unissex|punk|baddy|vi[uú]v|costas nuas|natal|r[eé]veillon|p[aá]scoa|18k|banhad[oa] a ouro|polygel|plafon|emerg[eê]ncia|lixeira|frase", re.I)
AUTO_CAT_NAO = re.compile(r"lingerie|sleep|under|intim|swim|sex|religi|party|hosiery|socks", re.I)
AUTO_PRODUTOS, AUTO_POSTS, AUTO_DIAS = 3, 2, 7
MIN_VENDAS, MIN_NOTA, MIN_COMISSAO, MAX_FILA = 1000, 4.6, .07, 24


def agora(): return datetime.now(BR)
def ler(p): return json.loads(Path(p).read_text(encoding="utf-8"))
def gravar(p, d): Path(p).write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8", newline="\n")
def real(v): return ("R$ %.2f" % v).replace(".", ",")
def dia(iso): return "/".join(reversed(iso.split("-")[1:]))
def chave(s): return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()).strip("-")
def vendidos(n): return f"{n // 1000} mil+ vendidos" if n >= 1000 else ""
def loja(a): return "Shopee" if "shopee.com.br" in a["link"] else "Shein"


# ---------- Shopee (acesso oficial de afiliada) ----------
def assinar(app, senha, ts, corpo): return hashlib.sha256(f"{app}{ts}{corpo}{senha}".encode()).hexdigest()


def shopee(filtro):
    q = "{productOfferV2(%s){nodes{itemId productName priceMin priceMax sales ratingStar commissionRate imageUrl offerLink}}}" % filtro
    corpo, ts = json.dumps({"query": q}), int(time.time())
    req = urllib.request.Request(SHOPEE, corpo.encode(), {"Content-Type": "application/json", "Authorization": f"SHA256 Credential={APP}, Timestamp={ts}, Signature={assinar(APP, SENHA, ts, corpo)}"})
    with urllib.request.urlopen(req, timeout=40) as r:
        j = json.load(r)
    if j.get("errors"):
        raise RuntimeError("Shopee: " + str(j["errors"][0].get("message", "erro"))[:160])
    return j["data"]["productOfferV2"]["nodes"]


def serve(n):
    """Diz por que um produto NÃO serve. Vazio = serve."""
    try: v, nota, com, p = int(n["sales"]), float(n["ratingStar"] or 0), float(n["commissionRate"] or 0), float(n["priceMin"])
    except (TypeError, ValueError, KeyError): return "dados incompletos"
    if v < MIN_VENDAS: return "vende pouco"
    if nota < MIN_NOTA: return "nota baixa"
    if com < MIN_COMISSAO: return "comissão baixa"
    if p <= 0: return "sem preço"
    if FORA.search(n["productName"]): return "fora da lojinha"
    if not LINK_OK.match(n.get("offerLink") or ""): return "sem link de afiliada"
    return ""


def baixar(url, destino):
    if not re.match(r"^https://[\w.-]*(susercontent\.com|shopee\.com\.br)/", url): raise RuntimeError("foto de endereço desconhecido")
    with tempfile.TemporaryDirectory() as t:
        bruto = Path(t) / "foto"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=40) as r:
            bruto.write_bytes(r.read(12_000_000))
        rodar(["ffmpeg", "-y", "-loglevel", "error", "-i", str(bruto), "-vf", "scale='min(900,iw)':-2", "-frames:v", "1", "-q:v", "3", str(destino)])


def link_afiliada(url):
    """Formato oficial da Shopee para montar o link com o código da afiliada."""
    return "https://s.shopee.com.br/an_redir?" + urllib.parse.urlencode({"origin_link": url, "affiliate_id": AFILIADA, "sub_id": "site"})


_feed = None
def ler_feed():
    global _feed
    if _feed is None:
        if not re.match(r"^https://affiliate\.shopee\.com\.br/api/v1/datafeed/download\?", FEED): raise RuntimeError("endereço da planilha da Shopee inválido")
        with urllib.request.urlopen(FEED, timeout=60) as r:
            _feed = list(csv.DictReader(io.TextIOWrapper(r, "utf-8-sig", errors="replace", newline="")))
        if not _feed or not {"itemid", "title", "sale_price", "item_rating", "product_link", "image_link"} <= set(_feed[0]):
            _feed = None; raise RuntimeError("a planilha da Shopee mudou de formato")
    return _feed


def numero(v):
    try: return float(v or 0)
    except ValueError: return 0.0


def serve_feed(x):
    """A planilha não traz as vendas: escolhe por nota alta, desconto real e preço que cabe no bolso."""
    p, cheio, desc = numero(x["sale_price"]), numero(x.get("price")), numero(x.get("discount_percentage"))
    if x.get("global_category1") not in FEED_CATS or x.get("global_category2") in FEED_FORA_TIPO: return "outra categoria"
    if numero(x["item_rating"]) < 4.8: return "nota baixa"
    if not 10 <= p <= 200: return "preço fora da faixa"
    if not 20 <= desc <= 70 or cheio <= p: return "sem desconto bom"
    if FORA.search(x["title"]) or FEED_FORA.search(x["title"]): return "fora da lojinha"
    if not re.match(r"^https://shopee\.com\.br/product/\d+/\d+$", x["product_link"]): return "link estranho"
    return ""


def nome_curto(t):
    t = re.split(r"\s+[-–|/]\s+|[,(\[]", re.sub(r"\s+", " ", t).strip())[0].strip()
    t = t if len(t) <= 60 else t[:60].rsplit(" ", 1)[0]
    return re.sub(r"(\s+(de|da|do|para|com|em|e|a|o|no|na|\+|-|&))+$", "", t, flags=re.I)


def automatico_ligado(D): return bool(D["equipe"]["robos"].get("automatico", {}).get("ligado"))


def serve_auto(x):
    """Travas de quando ninguém olha antes. Vazio = serve."""
    r, cat, n = serve_feed(x), FEED_CATS.get(x.get("global_category1")), nome_curto(x["title"])
    if r: return r
    if AUTO_NAO.search(x["title"]) or AUTO_CAT_NAO.search(x.get("global_category2") or ""): return "não entra sem revisão"
    if not re.match(r"^(kit (com )?(\d )?|\d )?(" + AUTO_SIM[cat] + r")\b", n, re.I): return "não tem cara da lojinha"
    if not 3 <= len(n.split()) <= 9 or len(n) < 14 or re.search(r"[^\w\s.%+-]|_", n) or n.isupper() or not n[-1].isalpha() and not n.endswith("cm"): return "nome confuso"
    return ""


def automatico(D):
    """Coloca até 3 produtos por dia no site e tira os que passaram de 7 dias, porque a planilha muda todo dia e o preço não dá para conferir de novo."""
    if not FEED: raise RuntimeError("falta o endereço da planilha da Shopee")
    ach, hoje, avisos, sairam = D["dados"]["achados"], agora().date(), [], 0
    for a in ach:
        if a["ativo"] and a.get("autoEm") and (hoje - datetime.fromisoformat(a["precoVisto"]).date()).days >= AUTO_DIAS: a["ativo"] = False; sairam += 1
    postos = [a for a in ach if a.get("autoEm") == hoje.isoformat()]
    ids = {str(a.get("itemId")) for a in ach} | {str(i) for i in D["fila"]["recusados"]} | {str(p.get("itemId")) for p in D["fila"]["produtos"]}
    nomes, por = {chave(a["nome"]) for a in ach}, {}
    for x in ler_feed():
        if x["itemid"] not in ids and not serve_auto(x) and chave(nome_curto(x["title"])) not in nomes: por.setdefault(FEED_CATS[x["global_category1"]], []).append(x)
    for l in por.values(): l.sort(key=lambda x: (numero(x["item_rating"]) < 5, numero(x["item_rating"]) * 10 + min(numero(x["discount_percentage"]), 50) / 10, hashlib.md5((hoje.isoformat() + x["itemid"]).encode()).hexdigest()), reverse=True)
    # um por categoria no dia, e cada dia começa por uma categoria diferente
    cats = sorted(por); k = hoje.toordinal() % max(1, len(cats)); usadas = {a["categoria"] for a in postos}
    for cat in cats[k:] + cats[:k]:
        if len(postos) >= AUTO_PRODUTOS: break
        if cat in usadas: continue
        for x in por[cat][:4]:
            i = x["itemid"]; foto = f"fotos/sp-{i}.jpg"
            try:
                baixar(x["image_link"], SITE / foto)
                if (SITE / foto).stat().st_size < 12000: raise RuntimeError("foto ruim")
            except Exception as e: (SITE / foto).unlink(missing_ok=True); avisos.append(f"Foto não serviu: {str(e)[:80]}"); continue
            a = {"id": "sp-" + i, "itemId": i, "nome": (lambda n: n[0].upper() + n[1:])(nome_curto(x["title"])), "categoria": cat, "preco": numero(x["sale_price"]), "precoVisto": hoje.isoformat(), "link": link_afiliada(x["product_link"]), "foto": foto, "selo": "", "frase": "", "ranking": 0, "destaque": False, "ativo": True, "autoEm": hoje.isoformat()}
            ach.append(a); postos.append(a); break
    if len(postos) < AUTO_PRODUTOS: avisos.append(f"Só {len(postos)} produto(s) passaram nas travas hoje.")
    return f"{len(postos)} produto(s) de hoje no site. {sairam} saíram por passar de {AUTO_DIAS} dias.", avisos


def buscador_feed(D):
    fila = D["fila"]; conhecidos = {str(a.get("itemId")) for a in D["dados"]["achados"]} | set(fila["recusados"]) | {str(p.get("itemId")) for p in fila["produtos"]}
    por, avisos, novos, hoje = {}, [], 0, agora().date().isoformat()
    for x in ler_feed():
        if not serve_feed(x) and x["itemid"] not in conhecidos: por.setdefault(FEED_CATS[x["global_category1"]], []).append(x)
    # reveza as categorias. Nota 5,0 cravada costuma ser de poucas avaliações, então vai para o fim; o dia desempata para variar
    for l in por.values(): l.sort(key=lambda x: (numero(x["item_rating"]) < 5, numero(x["item_rating"]) * 10 + min(numero(x["discount_percentage"]), 50) / 10, hashlib.md5((hoje + x["itemid"]).encode()).hexdigest()), reverse=True)
    for x in [l[i] for i in range(4) for l in por.values() if i < len(l)]:
        if novos >= 8 or len(fila["produtos"]) >= MAX_FILA: break
        i = x["itemid"]; foto = f"fotos/sp-{i}.jpg"
        try: baixar(x["image_link"], SITE / foto)
        except Exception as e: avisos.append(f"Foto não baixou: {str(e)[:80]}"); continue
        fila["produtos"].append({"id": "sp-" + i, "itemId": i, "nome": nome_curto(x["title"]), "categoria": FEED_CATS[x["global_category1"]], "preco": numero(x["sale_price"]), "precoVisto": hoje, "link": link_afiliada(x["product_link"]), "foto": foto, "selo": "", "nota": numero(x["item_rating"]), "frase": "", "ranking": 0, "destaque": False, "ativo": True, "alertas": ["A planilha da Shopee não informa quantos já vendeu.", "O nome veio da loja. Encurte se precisar."]})
        novos += 1
    return f"{novos} produto(s) novo(s) da Shopee, com o seu link, para você revisar.", avisos


def buscador(D):
    """Traz os mais vendidos da Shopee com o link dela."""
    if automatico_ligado(D): return "O automático está escolhendo os produtos.", []
    if not (APP and SENHA) and FEED: return buscador_feed(D)
    if not (APP and SENHA): return "Esperando a chave da Shopee (AppID e Senha).", ["A conta precisa pedir o acesso em Abrir API, na área de afiliados da Shopee."]
    fila, conhecidos = D["fila"], {str(a.get("itemId")) for a in D["dados"]["achados"]} | set(D["fila"]["recusados"]) | {str(p.get("itemId")) for p in D["fila"]["produtos"]}
    achou, avisos = [], []
    for termo, cat in [("", ""), *BUSCAS.items()]:
        try: nos = shopee("listType:2,page:1,limit:30" if not termo else f"keyword:{json.dumps(termo)},sortType:2,page:1,limit:20")
        except Exception as e: avisos.append(str(e)[:160]); continue
        achou += [(n, cat) for n in nos if not serve(n)]
        time.sleep(1)
    novos = 0
    for n, cat in sorted(achou, key=lambda x: int(x[0]["sales"]) * float(x[0]["commissionRate"]), reverse=True):
        i = str(n["itemId"])
        if i in conhecidos or novos >= 8 or len(fila["produtos"]) >= MAX_FILA: continue
        conhecidos.add(i); foto = f"fotos/sp-{i}.jpg"
        try: baixar(n["imageUrl"], SITE / foto)
        except Exception as e: avisos.append(f"Foto não baixou: {str(e)[:80]}"); continue
        lo, hi = float(n["priceMin"]), float(n["priceMax"] or n["priceMin"])
        al = ["O nome veio da loja. Encurte se precisar."] + ([] if cat else ["Escolha a categoria."]) + ([f"O preço muda com a opção: de {real(lo)} a {real(hi)}."] if hi > lo * 1.05 else [])
        fila["produtos"].append({"id": "sp-" + i, "itemId": i, "nome": n["productName"][:70].strip(), "categoria": cat or "Casa", "preco": lo, "precoVisto": agora().date().isoformat(), "link": n["offerLink"], "foto": foto, "selo": vendidos(int(n["sales"])), "vendas": int(n["sales"]), "nota": float(n["ratingStar"]), "comissao": float(n["commissionRate"]), "frase": "O preço muda com a opção escolhida." if hi > lo * 1.05 else "", "ranking": 0, "destaque": False, "ativo": True, "alertas": al})
        novos += 1
    return f"{novos} produto(s) novo(s) para você revisar.", avisos


def vitrine(D):
    """Atualiza preço e vendas do que está no site e avisa o que precisa de olho."""
    avisos, mud, hoje = [], 0, agora().date()
    feed = {}
    if FEED and not (APP and SENHA):
        try: feed = {x["itemid"]: x for x in ler_feed()}
        except Exception as e: avisos.append(str(e)[:120])
    for a in D["dados"]["achados"]:
        if not a["ativo"]: continue
        if not LINK_OK.match(a["link"]): avisos.append(f"{a['nome']}: sem link de afiliada."); continue
        x = feed.get(str(a.get("itemId")))
        if x:
            p = numero(x["sale_price"])
            if p <= 0 or (a["preco"] and abs(p / a["preco"] - 1) > .4): avisos.append(f"{a['nome']}: o preço mudou muito, para {real(p)}. Confira antes."); continue
            a.update(preco=p, precoVisto=hoje.isoformat()); mud += 1; continue
        if a.get("itemId") and APP and SENHA:
            try: nos = [n for n in shopee(f"itemId:{int(a['itemId'])}") if str(n["itemId"]) == str(a["itemId"])]; time.sleep(.5)
            except Exception as e: avisos.append(f"{a['nome']}: {str(e)[:100]}"); continue
            if not nos: avisos.append(f"{a['nome']}: não apareceu na Shopee. Confira se esgotou."); continue
            p = float(nos[0]["priceMin"] or 0)
            if p <= 0 or (a["preco"] and abs(p / a["preco"] - 1) > .4): avisos.append(f"{a['nome']}: o preço mudou muito, para {real(p)}. Confira antes."); continue
            a.update(preco=p, precoVisto=hoje.isoformat(), selo=vendidos(int(nos[0]["sales"] or 0)) or a.get("selo", ""), vendas=int(nos[0]["sales"] or 0)); mud += 1
    velhos = [a for a in D["dados"]["achados"] if a["ativo"] and a.get("precoVisto") and (hoje - datetime.fromisoformat(a["precoVisto"]).date()).days > 3]
    if velhos: avisos.append(f"{len(velhos)} produto(s) com preço visto há mais de 3 dias.")
    return f"{mud} preço(s) atualizado(s).", avisos


# ---------- Criativos ----------
GANCHOS = {"Moda": ["Esse look resolve o dia", "Olha o que eu garimpei", "Vestiu, tá pronta"], "Praia": ["Praia marcada?", "Partiu piscina?", "O verão pede esse"], "Beleza": ["Achado pra sua necessaire", "Se arruma comigo?", "Cinco minutos e pronto"], "Casa": ["Sua casa pediu isso", "Achado bom pra casa", "Facilita a vida, viu?"], "Acessórios": ["O detalhe que faltava", "Básico com um toque a mais", "Pequeno e faz diferença"]}
PERGUNTAS = {"Moda": "Usaria no trabalho ou no passeio?", "Praia": "Praia ou piscina?", "Beleza": "Você já usa algo assim?", "Casa": "Ficaria na sua casa ou é presente?", "Acessórios": "Pra você ou pra dar de presente?"}


def rodar(c): 
    r = subprocess.run(c, capture_output=True, text=True, timeout=240)
    if r.returncode: raise RuntimeError(Path(c[0]).name + ": " + r.stderr[-200:])


def navegador():
    for c in ("google-chrome", "chromium", r"C:\Program Files\Google\Chrome\Application\chrome.exe", r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"):
        if shutil.which(c) or os.path.exists(c): return c
    raise RuntimeError("sem navegador para montar a arte")


def tela(d, saida, alto, camada=""):
    u = (ROBO / "arte.html").as_uri() + "?" + urllib.parse.urlencode({"d": json.dumps(d), "alto": int(alto), "c": camada})
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as t:
        rodar([navegador(), "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "--default-background-color=00000000", "--virtual-time-budget=6000", f"--user-data-dir={t}", f"--window-size=1080,{1920 if alto else 1350}", f"--screenshot={saida}", u])
    if not os.path.exists(saida): raise RuntimeError("a arte não saiu")


def criativo(a, formato, base):
    g = GANCHOS.get(a["categoria"], GANCHOS["Casa"])
    d = {"gancho": g[sum(map(ord, a["id"])) % len(g)], "nome": a["nome"], "preco": real(a["preco"]), "dia": dia(a["precoVisto"]), "selo": a.get("selo") if "vendid" in (a.get("selo") or "") else "", "loja": loja(a), "foto": "../" + a["foto"]}
    with tempfile.TemporaryDirectory() as t:
        t = Path(t)
        if formato != "Reel":
            tela(d, t / "a.png", formato == "Stories"); out = f"{base}.jpg"
            rodar(["ffmpeg", "-y", "-loglevel", "error", "-i", str(t / "a.png"), "-frames:v", "1", "-update", "1", "-q:v", "2", str(SITE / out)]); return out, ""
        for c in ("fundo", "titulo", "card", "preco"): tela(d, t / f"{c}.png", True, c)
        ent = sum((["-loop", "1", "-framerate", "30", "-t", "9", "-i", str(t / f"{c}.png")] for c in ("fundo", "titulo", "card", "preco")), [])
        ease = lambda t0, de: f"if(lt(t,{t0}),{de},{de}*pow(1-min((t-{t0})/0.5,1),3))"
        f = f"[0][1]overlay=0:'{ease(.1, -700)}':eval=frame[a];[a][2]overlay='{ease(1.2, 1080)}':0:eval=frame[b];[b][3]overlay=0:'{ease(3, 1100)}':eval=frame,format=yuv420p[v];[4]atrim=0:9,afade=t=out:st=8:d=1,loudnorm=I=-15:TP=-1.5,aresample=44100[s]"
        out, capa = f"{base}.mp4", f"{base}-capa.jpg"
        rodar(["ffmpeg", "-y", "-loglevel", "error", *ent, "-i", str(ROBO / "som/refrao.mp3"), "-filter_complex", f, "-map", "[v]", "-map", "[s]", "-t", "9", "-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(SITE / out)])
        rodar(["ffmpeg", "-y", "-loglevel", "error", "-ss", "5", "-i", str(SITE / out), "-frames:v", "1", "-update", "1", "-q:v", "3", str(SITE / capa)])
        return out, capa


def arte_story(a, f, base, avisos):
    """Foto ganha uma arte em pé para o Story. Se falhar, o Story usa a própria foto do post."""
    if f != "Foto": return {}
    try: return {"story": criativo(a, "Stories", base + "-story")[0]}
    except Exception as e: avisos.append(f"{a['nome']}: Story sem arte própria ({str(e)[:80]})"); return {}


def legenda(a):
    g = GANCHOS.get(a["categoria"], GANCHOS["Casa"]); v = f" Na {loja(a)}, {a['selo']}." if "vendid" in (a.get("selo") or "") else ""
    abre = g[(sum(map(ord, a["id"])) + 1) % len(g)]; abre += "" if abre[-1] in "?!." else "."
    return f"{abre} {a['nome']}. {a.get('frase') or ''}{v} {real(a['preco'])} no dia {dia(a['precoVisto'])}, e o preço pode mudar. {PERGUNTAS.get(a['categoria'], PERGUNTAS['Casa'])} Link na bio. #publi #achadinhos #{loja(a).lower()}".replace("  ", " ").replace("  ", " ")


def marketing_auto(D, posts, t):
    """Posts de HOJE com os produtos que entraram hoje: o preço foi visto nesta manhã. No máximo 2 posts por dia, somando os de vocês."""
    hoje, avisos, feitos = t.date().isoformat(), [], 0
    for p in [p for p in posts if p.get("auto") and p["status"] == "rascunho" and p["data"][:10] <= hoje]:
        for m in [*p["midia"], p.get("capa"), p.get("story")]:
            if m and m.startswith("fotos/auto/"): (SITE / m).unlink(missing_ok=True)
        posts.remove(p)
    do_dia = [p for p in posts if p["data"][:10] == hoje and p["status"] != "rascunho" and p["formato"] != "Stories"]  # Story não gasta vaga de post
    ja = {p.get("produto") for p in posts}
    novos = [a for a in D["dados"]["achados"] if a["ativo"] and a.get("autoEm") == hoje and a["precoVisto"] == hoje and a["id"] not in ja and LINK_OK.match(a["link"])]
    vagas = [f"{hoje}T{h}:00" for h in ("12", "19") if f"{hoje}T{h}" not in {p["data"][:13] for p in do_dia} and f"{hoje}T{h}:00" > (t + timedelta(minutes=20)).strftime("%Y-%m-%dT%H:%M")]
    for vaga in vagas[:max(0, AUTO_POSTS - len(do_dia))]:
        while novos:
            a = novos.pop(0); f = "Foto" if vaga[11:13] == "12" else "Reel"
            try: arq, capa = criativo(a, f, f"fotos/auto/{a['id']}-{hoje}")
            except Exception as e: avisos.append(f"{a['nome']}: {str(e)[:120]}"); continue
            posts.append({"id": f"auto-{a['id']}-{hoje}", "auto": True, "semOk": True, "produto": a["id"], "data": vaga, "formato": f, "tema": a["nome"], "legenda": legenda(a), "midia": [arq], **({"capa": capa} if capa else {}), **arte_story(a, f, f"fotos/auto/{a['id']}-{hoje}", avisos), "status": "aprovado", "erro": ""}); feitos += 1; break
    return f"{feitos} post(s) automáticos para hoje. {len(do_dia)} já estavam marcados.", avisos


def marketing(D):
    """Monta arte, vídeo curto e legenda dos próximos posts, como rascunho (ou já liberado, se o automático estiver ligado)."""
    posts, t = D["marketing"]["posts"], agora()
    if automatico_ligado(D): return marketing_auto(D, posts, t)
    limite = (t - timedelta(days=2)).strftime("%Y-%m-%dT%H:%M")
    for p in [p for p in posts if p.get("auto") and p["status"] == "rascunho" and p["data"] < limite]:
        for m in [*p["midia"], p.get("capa"), p.get("story")]:
            if m and m.startswith("fotos/auto/"): (SITE / m).unlink(missing_ok=True)
        posts.remove(p)
    ocupados, corte = {p["data"][:13] for p in posts if p["formato"] != "Stories"}, (t - timedelta(days=14)).strftime("%Y-%m-%d")
    recentes = {p.get("produto") for p in posts if p["data"] >= corte} | {a["id"] for a in D["dados"]["achados"] for p in posts if p["data"] >= corte and any(a["id"] in m for m in p["midia"])}
    bons = [a for a in D["dados"]["achados"] if a["ativo"] and a["preco"] and a["foto"] and LINK_OK.match(a["link"]) and a["id"] not in recentes and not a.get("semPost") and (t.date() - datetime.fromisoformat(a["precoVisto"]).date()).days <= 3]
    bons.sort(key=lambda a: (a.get("vendas") or 0, -(a.get("ranking") or 99)), reverse=True)
    vez = {}  # reveza as categorias: o campeão de cada uma, depois o segundo...
    for a in bons: vez.setdefault(a["categoria"], []).append(a)
    bons = [l[i] for i in range(max(map(len, vez.values()), default=0)) for l in vez.values() if i < len(l)]
    esperando = sum(p["status"] == "rascunho" and bool(p.get("auto")) for p in posts); feitos, avisos = 0, []
    vagas = [f"{(t + timedelta(days=d)).date()}T{h}" for d in range(1, 8) for h in ("12", "19") if f"{(t + timedelta(days=d)).date()}T{h}" not in ocupados]
    for a, vaga in zip(bons, vagas):
        if esperando + feitos >= 6: break
        f = "Reel" if feitos % 2 else "Foto"; base = f"fotos/auto/{a['id']}-{vaga[:10]}"
        try: arq, capa = criativo(a, f, base)
        except Exception as e: avisos.append(f"{a['nome']}: {str(e)[:120]}"); continue
        posts.append({"id": f"auto-{a['id']}-{vaga[:10]}", "auto": True, "produto": a["id"], "data": vaga + ":00", "formato": f, "tema": a["nome"], "legenda": legenda(a), "midia": [arq], **({"capa": capa} if capa else {}), **arte_story(a, f, base, avisos), "status": "rascunho", "erro": ""}); feitos += 1
    if not bons: avisos.append("Sem produto com preço recente para divulgar. Confira os preços no painel.")
    return f"{feitos} post(s) montado(s), {esperando + feitos} esperando você.", avisos


def comercial(D):
    """Escreve a mensagem do dia para o grupo do WhatsApp, com três links dela."""
    t = agora(); bons = [a for a in D["dados"]["achados"] if a["ativo"] and a["preco"] and LINK_OK.match(a["link"]) and (t.date() - datetime.fromisoformat(a["precoVisto"]).date()).days <= 3]
    if len(bons) < 3: return "Poucos produtos com preço recente.", ["Confira os preços para liberar a mensagem do grupo."]
    n = t.date().toordinal() * 3; tres = [bons[(n + k) % len(bons)] for k in range(3)]
    D["equipe"]["mensagem"] = {"data": t.date().isoformat(), "texto": "🛍️ *Achadinhos de hoje*\n\n" + "\n\n".join(f"*{a['nome']}*\n{real(a['preco'])} (visto em {dia(a['precoVisto'])}) na {loja(a)}\n{a['link']}" for a in tres) + "\n\nO preço pode mudar a qualquer hora.\nPubli: ganho comissão pelos links."}
    return "Mensagem do grupo pronta para copiar.", []


ROBOS = {"buscador": buscador, "vitrine": vitrine, "automatico": automatico, "marketing": marketing, "comercial": comercial}
ARQS = {"dados": SITE / "dados.json", "fila": ROBO / "fila.json", "equipe": ROBO / "equipe.json", "marketing": ROBO / "marketing.json"}


def main(so=None):
    D = {k: ler(p) for k, p in ARQS.items()}; falhou = False
    for nome, f in ROBOS.items():
        r = D["equipe"]["robos"][nome]
        if (so and nome != so) or not r["ligado"]: continue
        try: r["resultado"], r["avisos"] = f(D); r["ok"] = True
        except Exception as e: r.update(resultado="Parou com erro: " + str(e)[:160], avisos=[], ok=False); falhou = True
        r["ultima"] = agora().strftime("%Y-%m-%dT%H:%M"); print(nome, "->", r["resultado"], r["avisos"])
    for k, p in ARQS.items(): gravar(p, D[k])
    return int(falhou)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else None))
