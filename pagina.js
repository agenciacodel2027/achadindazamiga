"use strict";
const $ = id => document.getElementById(id);
const seguro = u => /^https:\/\//i.test(u || "") ? u : "";
const real = v => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const limpo = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function h(tag, props, ...filhos) { const e = document.createElement(tag); Object.assign(e, props); e.append(...filhos.filter(f => f != null && f !== false && f !== "")); return e; }
const REL = "sponsored noopener";
let itens = [], porId = {}, loja = "", looks = [], grupo = "", saiu = null;

function contar(nome) { // só conta se a página tiver contador configurado
  if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: "clique-" + nome, title: nome, event: true });
}
function deQuem(a) { try { return /(^|\.)shopee\.com\.br$/.test(new URL(a.link).hostname) ? "Shopee" : "Shein"; } catch { return "Shein"; } }
const img = (a, preguica = true) => h("img", { loading: preguica ? "lazy" : "eager", alt: a.foto ? a.nome : "", src: a.foto || "logo.svg", className: a.foto ? "" : "vazia" });
const preco = a => a.preco ? real(a.preco) : "Ver preço";
const visto = a => a.preco && a.precoVisto && h("div", { className: "visto", textContent: "preço visto em " + a.precoVisto.split("-").reverse().slice(0, 2).join("/") });
let semBuraco = 0; // até onde a lista vai 1, 2, 3... sem pular; depois disso o selo sai sem número
const selo = (a, numero = true) => { const t = a.ranking ? (numero && a.ranking <= semBuraco ? a.ranking + "º mais vendido" : "Mais vendido") : a.selo; return t && h("span", { className: "selo", textContent: t }); };
const comprar = (a, texto) => { const l = h("a", { className: "botao", textContent: texto || (seguro(a.link) ? "Comprar na " + deQuem(a) : "Procurar na lojinha"), href: seguro(a.link) || loja, target: "_blank", rel: REL, onclick: () => { contar(a.id); saiu = { id: a.id, hora: Date.now() }; } }); l.setAttribute("aria-label", (texto || "Comprar na " + deQuem(a)) + ": " + a.nome); return l; };
const foto = (a, extra) => { const b = h("button", { type: "button", className: "foto", onclick: () => abrirProduto(a.id) }, img(a), extra); b.setAttribute("aria-label", "Ver detalhes: " + a.nome); return b; };
const card = (a, numero) => h("article", { className: "card" }, foto(a, selo(a, numero === true)), h("div", { className: "corpo" }, h("h3", { textContent: a.nome }), a.frase && h("p", { className: "frase", textContent: a.frase }), h("div", { className: "preco", textContent: preco(a) }), visto(a), comprar(a)));
const mini = a => h("button", { type: "button", onclick: () => abrirProduto(a.id) }, h("span", { className: "q" }, img(a)), h("b", { textContent: preco(a) }), a.nome);

/* "Separei pra você": guarda só neste aparelho os últimos produtos abertos. Nada é enviado. */
const VISTOS = "achadin-vistos";
const lerVistos = () => { try { const v = JSON.parse(localStorage.getItem(VISTOS)); return Array.isArray(v) ? v : []; } catch { return []; } };
function guardarVisto(id) { try { localStorage.setItem(VISTOS, JSON.stringify([id, ...lerVistos().filter(x => x !== id)].slice(0, 12))); } catch { /* navegação privada: segue sem guardar */ } separar(); }
function separar() {
  const vistos = lerVistos().map(i => porId[i]).filter(Boolean); if (!vistos.length) return;
  const cats = [...new Set(vistos.map(a => a.categoria))], novos = cats.flatMap(k => itens.filter(a => a.categoria === k && !vistos.includes(a)).sort((a, b) => (a.ranking || 99) - (b.ranking || 99)).slice(0, 4));
  $("pravoce").hidden = false; $("listaPravoce").replaceChildren(...[...vistos.slice(0, 3), ...novos].slice(0, 8).map(card));
}
/* Setas embaixo de cada fileira; somem quando tudo já cabe na tela */
function porSetas(t) {
  const seta = (txt, nome, lado) => { const b = h("button", { type: "button", textContent: txt, onclick: () => t.scrollBy({ left: lado * t.clientWidth * .8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }) }); b.setAttribute("aria-label", nome); return b; };
  const v = seta("‹", "Ver anteriores", -1), f = seta("›", "Ver próximos", 1), d = h("div", { className: "setas" }, v, f);
  const ver = () => { d.hidden = t.scrollWidth <= t.clientWidth + 4; v.disabled = t.scrollLeft < 4; f.disabled = t.scrollLeft + t.clientWidth > t.scrollWidth - 4; };
  t.after(d); t.addEventListener("scroll", ver, { passive: true }); new ResizeObserver(ver).observe(t); new MutationObserver(ver).observe(t, { childList: true }); ver();
}

/* Página do produto: endereço próprio (#p/id), então dá para mandar o link e o voltar do celular fecha */
function abrirProduto(id) { history.pushState(null, "", "#p/" + id); rota(); contar("detalhe-" + id); }
function rota() {
  const m = /^#p\/([\w-]+)$/.exec(location.hash), a = m && porId[m[1]], d = $("produto");
  if (!a) { if (d.open) d.close(); return; }
  const look = looks.find(l => l.itens.includes(a.id));
  const junto = [...(look ? look.itens.map(i => porId[i]).filter(Boolean) : []), ...itens.filter(x => x.categoria === a.categoria)].filter((x, i, l) => x !== a && l.indexOf(x) === i).slice(0, 6);
  const fecha = h("button", { type: "button", className: "fecha", textContent: "×", onclick: () => d.close() }); fecha.setAttribute("aria-label", "Fechar");
  const zap = h("a", { className: "zap", textContent: "Mandar pra uma amiga no WhatsApp", target: "_blank", rel: "noopener", onclick: () => contar("zap-" + a.id), href: "https://wa.me/?text=" + encodeURIComponent("Olha esse achado: " + a.nome + " " + (seguro(a.link) || loja) + " (link de afiliada)") });
  d.replaceChildren(fecha, h("div", { className: "pfoto" }, img(a, false), selo(a)), h("div", { className: "pdados" },
    h("div", { className: "ptexto" }, h("h2", { id: "pNome", textContent: a.nome }), a.frase && h("p", { textContent: a.frase }), visto(a), zap),
    junto.length && h("div", { className: "junto" }, h("h3", { textContent: look ? "Combina com" : "Quem viu esse, olha também" }), h("div", { className: "mini" }, ...junto.map(mini))),
    h("div", { className: "compra" }, h("div", { className: "preco", textContent: preco(a) }), comprar(a))));
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  guardarVisto(a.id);
}
$("produto").addEventListener("close", () => { if (location.hash.startsWith("#p/")) history.replaceState(null, "", location.pathname + location.search); });
$("produto").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
addEventListener("popstate", rota);

/* Quem foi para a loja e voltou: sugere parecidos. Uma vez por produto e no máximo 3 por visita, só na memória da página */
const sugeridos = new Set();
function voltou() {
  if (document.visibilityState !== "visible" || !saiu) return;
  const a = porId[saiu.id], rapido = Date.now() - saiu.hora < 3000, d = $("voltou");
  if (rapido) return;
  saiu = null;
  if (!a || d.open || sugeridos.has(a.id) || sugeridos.size >= 3) return;
  const longe = x => a.preco && x.preco ? Math.abs(x.preco - a.preco) : 1e9;
  const outros = itens.filter(x => x !== a && x.categoria === a.categoria && seguro(x.link)).sort((x, y) => longe(x) - longe(y)).slice(0, 3);
  if (!outros.length) return;
  sugeridos.add(a.id); contar("voltou-" + a.id);
  const fecha = h("button", { type: "button", className: "fecha", textContent: "×", onclick: () => d.close() }); fecha.setAttribute("aria-label", "Fechar");
  const de = comprar(a, "Abrir de novo: " + a.nome); de.className = "denovo";
  const zap = grupo && h("a", { className: "botao claro", textContent: "Receber ofertas no grupo", href: grupo, target: "_blank", rel: "noopener", onclick: () => contar("grupo-voltou") });
  d.replaceChildren(fecha, h("h2", { id: "vNome", textContent: "Ainda na dúvida? Olha esses parecidos" }), h("div", { className: "opcoes" }, ...outros.map(x => { const c = card(x); c.querySelector(".foto").onclick = () => { d.close(); abrirProduto(x.id); }; return c; })), h("div", { className: "fim" }, zap, de));
  d.showModal(); d.scrollTop = 0;
}
document.addEventListener("visibilitychange", voltou);
$("voltou").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.close(); });

function montarLook(l) {
  const p = l.itens.map(i => porId[i]).filter(Boolean); if (p.length < 2) return null;
  const completo = p.every(a => a.preco);
  return h("article", { className: "look" }, h("div", { className: "fotos" + (p.length < 4 ? " dois" : "") }, ...p.slice(0, 4).map(a => foto(a))),
    h("div", {}, h("h3", { textContent: l.titulo }), h("p", { textContent: l.texto }),
      h("ul", { className: "pecas" }, ...p.map(a => h("li", {}, h("button", { type: "button", textContent: a.nome, onclick: () => abrirProduto(a.id) }), h("b", { textContent: preco(a) }), (() => { const c = comprar(a, "Quero"); c.className = ""; return c; })()))),
      completo && h("p", { className: "soma" }, "Tudo junto: ", h("b", { textContent: real(p.reduce((s, a) => s + a.preco, 0)) }))));
}
async function abrir() {
  const r = await fetch("dados.json?" + Date.now());
  if (!r.ok) throw new Error(r.status);
  const d = await r.json(), c = d.config; loja = seguro(c.lojinha);
  itens = d.achados.filter(a => a.ativo).sort((a, b) => (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0) || (a.ranking || 99) - (b.ranking || 99)); porId = Object.fromEntries(itens.map(a => [a.id, a])); looks = d.looks || [];
  while (itens.some(a => a.ranking === semBuraco + 1)) semBuraco++;
  $("nome").textContent = c.nome; $("frase").textContent = c.frase;
  $("lojinha").href = loja; $("lojinha").onclick = () => contar("lojinha");
  $("insta").href = "https://www.instagram.com/" + encodeURIComponent(c.instagram) + "/";
  const g = grupo = seguro(c.grupo);
  if (g) { $("grupo").hidden = $("grupoTopo").hidden = false; $("grupoTexto").textContent = c.grupoTexto || "Entra que eu mando os achados do dia por lá."; for (const i of ["grupoLink", "grupoTopo"]) { $(i).href = g; $(i).onclick = () => contar("grupo"); } }
  // Tema de época: vale até a data "ate" (horário de Brasília) e troca ou some sozinho
  const dia = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10), t = (d.epocas || []).find(x => x.ate >= dia && (!x.de || x.de <= dia));
  if (t) document.body.dataset.epoca = t.id; else delete document.body.dataset.epoca;
  document.querySelector("meta[name=theme-color]").content = t && t.id === "reveillon" ? "#fffdf7" : "#ff4f64";
  if (t) {
    $("luzes").hidden = false; if (t.frase) $("frase").textContent = t.frase;
    const l = t.itens.map(i => porId[i]).filter(Boolean);
    if (l.length) { $("epoca").hidden = false; $("epocaTitulo").textContent = t.titulo; $("epocaTexto").textContent = t.texto; $("epocaItens").append(...l.map(card)); }
  }
  if (c.cupom && c.cupom.texto) {
    $("cupom").hidden = false; $("cupomTexto").textContent = c.cupom.texto; $("cupomRegra").textContent = c.cupom.regra || "";
    const b = $("copiar"); b.hidden = !c.cupom.codigo; b.textContent = "Copiar " + c.cupom.codigo;
    b.onclick = async () => { try { await navigator.clipboard.writeText(c.cupom.codigo); b.textContent = "Copiado"; } catch { b.textContent = c.cupom.codigo; } contar("cupom"); };
  }
  if (c.vendedora) $("vendedora").src = c.vendedora; else $("cena").hidden = true;
  // Abertura: cada cena do vídeo mostra a fala e a peça dela
  const v = porId[c.vendedoraVeste], ab = c.abertura || {}, cenas = (ab.cenas || []).filter(x => porId[x.id]);
  const vestir = (a, fala) => { $("veste").hidden = false; $("veste").replaceChildren(h("b", { textContent: preco(a) }), "Ver a peça"); $("veste").setAttribute("aria-label", "Ver a peça: " + a.nome); $("veste").onclick = () => abrirProduto(a.id); $("balao").hidden = !fala; $("balao").textContent = fala || ""; };
  if (cenas.length) vestir(porId[cenas[0].id], cenas[0].fala); else if (v) vestir(v);
  if (ab.video && cenas.length) {
    const f = $("filme"), bp = $("pausa"); let atual = 0, parou = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const toca = () => f.play().catch(() => {}), rotulo = () => { bp.textContent = f.paused ? "Ver em movimento" : "Pausar"; };
    f.muted = true; f.src = ab.video; bp.hidden = false; rotulo();
    const bs = $("som"), som = liga => { f.muted = !liga; bs.textContent = liga ? "Desligar o som" : "Ligar o som"; bs.setAttribute("aria-pressed", liga); };
    bs.hidden = false; bs.onclick = () => { const liga = f.muted; if (liga) { document.querySelectorAll("#listaVideos video").forEach(o => { o.muted = true; o.parentElement.dataset.som = ""; }); f.currentTime = 0; parou = false; toca(); contar("som-abertura"); } som(liga); };
    f.onplaying = () => { f.hidden = false; rotulo(); }; f.onpause = rotulo; f.onerror = () => { f.hidden = true; bp.hidden = bs.hidden = true; };
    f.ontimeupdate = () => { let n = 0; cenas.forEach((x, i) => { if (f.currentTime >= x.de) n = i; }); if (n !== atual) { atual = n; vestir(porId[cenas[n].id], cenas[n].fala); } };
    bp.onclick = () => { parou = !f.paused; if (parou) f.pause(); else toca(); };
    new IntersectionObserver(es => { if (es[es.length - 1].isIntersecting) { if (!parou) toca(); } else { f.pause(); som(false); } }, { threshold: .2 }).observe($("cena"));
  }
  const top = itens.filter(a => a.ranking).sort((a, b) => a.ranking - b.ranking);
  $("lado").append(...itens.filter(a => a.destaque && a !== v).slice(0, 2).map(a => { const b = h("button", { type: "button", onclick: () => abrirProduto(a.id) }, img(a, false), h("span", { className: "selo", textContent: preco(a) })); b.setAttribute("aria-label", a.nome); return b; }));
  if (top.length) { $("top").hidden = false; $("rankingTexto").textContent = c.rankingTexto || ""; $("trilho").append(...top.map(a => card(a, true))); }
  const vd = (d.videos || []).filter(v => porId[v.id]);
  if (vd.length) {
    $("videos").hidden = false;
    const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches, olho = new IntersectionObserver(es => es.forEach(e => { const v = e.target; if (e.isIntersecting && !calmo) v.play().catch(() => {}); else if (!e.isIntersecting) { v.pause(); v.muted = true; v.parentElement.dataset.som = ""; } }), { threshold: .6 });
    $("listaVideos").append(...vd.map(x => {
      const a = porId[x.id], v = h("video", { src: x.src, poster: x.capa || "", muted: true, loop: true, playsInline: true, preload: "none" }), b = h("button", { type: "button", className: "tela" }, v);
      b.setAttribute("aria-label", "Ligar ou desligar o som: " + a.nome);
      b.onclick = () => { const liga = v.muted; document.querySelectorAll("#listaVideos video").forEach(o => { o.muted = true; o.parentElement.dataset.som = ""; }); v.muted = !liga; if (liga) { v.currentTime = 0; b.dataset.som = "1"; contar("video-" + a.id); } v.play().catch(() => {}); };
      olho.observe(v); return h("article", { className: "video" }, b, h("div", { className: "nome" }, a.nome, h("b", { textContent: preco(a) })), comprar(a));
    }));
  }
  const sp = (d.shopee || []).map(i => porId[i]).filter(Boolean); if (sp.length) { $("shopee").hidden = false; $("listaShopee").append(...sp.map(card)); }
  const nec = (d.necessidades || []).filter(n => porId[n.id]);
  if (nec.length) { $("precisa").hidden = false; $("listaPrecisa").append(...nec.map(n => { const a = porId[n.id]; return h("article", {}, foto(a), h("div", {}, h("h3", { textContent: n.pergunta }), h("p", { textContent: n.resposta }), h("div", { className: "preco", textContent: preco(a) }), comprar(a))); })); }
  const lk = looks.map(montarLook).filter(Boolean); if (lk.length) { $("looks").hidden = false; $("listaLooks").append(...lk); }
  const e = porId[c.estrela];
  if (e) { $("estrela").hidden = false; $("estrela").append(img(e), h("div", {}, h("h2", { textContent: e.nome }), e.frase && h("p", { textContent: e.frase }), h("div", { className: "preco", textContent: preco(e) }), visto(e), (() => { const b = comprar(e); b.className = "botao claro"; return b; })())); }

  const TEMAS = { "Até R$ 30": a => a.preco && a.preco <= 30 };
  for (const n of ["Moda", "Casa", "Praia", "Beleza", "Acessórios", ...itens.map(a => a.categoria)]) TEMAS[n] = a => a.categoria === n;
  TEMAS["Tudo"] = () => true;
  const CAPA = { "Até R$ 30": "brincos-flor", "Praia": "maio-preto", "Moda": "vestido-fenda", "Beleza": "lapis-labial", "Casa": "tacas", "Acessórios": "bolsa-preta", "Tudo": "calca-jeans" };
  let tema = "Tudo", quantosVer = 16;
  const mostrar = () => {
    const q = limpo($("busca").value.trim()), o = $("ordem").value;
    let l = itens.filter(a => (q || TEMAS[tema](a)) && limpo([a.nome, a.categoria, a.frase, deQuem(a)].join(" ")).includes(q));
    if (o) l = [...l].sort((a, b) => o === "menor" ? (a.preco || 1e9) - (b.preco || 1e9) : (b.preco || 0) - (a.preco || 0));
    const emOrdem = !q && !o && tema === "Tudo"; // o número só aparece quando a lista sai na ordem 1, 2, 3...
    $("grade").replaceChildren(...l.slice(0, quantosVer).map(a => card(a, emOrdem)));
    const falta = l.length - quantosVer; $("mais").hidden = falta <= 0; $("mais").textContent = "Ver mais " + Math.min(12, falta) + (falta === 1 ? " achado" : " achados");
    $("quantos").textContent = l.length ? l.length + (l.length === 1 ? " achado" : " achados") + (q ? " para “" + $("busca").value.trim() + "”" : tema === "Tudo" ? "" : " em " + tema) : "Não achei esse. Tenta outra palavra ou abre a lojinha completa, aqui embaixo.";
    [...$("temas").children].forEach(b => b.setAttribute("aria-pressed", !q && b.dataset.t === tema));
  };
  const doZero = () => { quantosVer = 16; mostrar(); };
  $("temas").append(...Object.keys(TEMAS).filter(t => itens.some(TEMAS[t])).map(t => {
    const b = h("button", { type: "button", onclick: () => { tema = t; $("busca").value = ""; doZero(); } }, h("img", { alt: "", loading: "lazy", src: (porId[CAPA[t]] || itens.find(TEMAS[t])).foto || "logo.svg" }), h("span", { textContent: t })); b.dataset.t = t; return b;
  }));
  $("busca").oninput = doZero; $("ordem").onchange = doZero; mostrar();
  $("mais").onclick = () => { const n = $("grade").children.length; quantosVer += 12; mostrar(); $("grade").children[n].querySelector(".foto").focus({ preventScroll: true }); contar("ver-mais"); }; separar(); rota();
  document.querySelectorAll(".trilho").forEach(porSetas);
  if (/^[a-z0-9-]+$/.test(c.contador || "")) {
    const s = h("script", { async: true, src: "https://gc.zgo.at/count.js" }); s.dataset.goatcounter = "https://" + c.contador + ".goatcounter.com/count"; document.body.append(s);
  }
}
abrir().catch(e => { console.error(e); $("quantos").textContent = "Não consegui carregar os achados. Atualize a página."; });
