"use strict";
/* Público: achados e página. Privado: marketing e vendas (repositório "-gestao"). */
const TESTE = ["localhost", "127.0.0.1"].includes(location.hostname);
const DONO = location.hostname.split(".")[0], SITE = location.pathname.split("/")[1], GESTAO = SITE + "-gestao";
const ARQ = { dados: [SITE, "dados.json", "../dados.json"], marketing: [GESTAO, "marketing.json", "../../gestao/marketing.json"], vendas: [GESTAO, "vendas.json", "../../gestao/vendas.json"] };
const CATS = ["Moda", "Praia", "Beleza", "Casa"], FORM = ["Foto", "Carrossel", "Reel", "Stories"];
const $ = id => document.getElementById(id), D = {}, SHA = {};
const real = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const hoje = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const https = u => /^https:\/\/\S+$/i.test(u);
let chave = sessionStorage.achadin || localStorage.achadin || "", aba = "Início", timer;

function h(tag, props, ...filhos) { const e = document.createElement(tag); Object.assign(e, props); e.append(...filhos.filter(f => f != null && f !== false)); return e; }
function recado(t) { $("recado").textContent = t; clearTimeout(timer); timer = setTimeout(() => $("recado").textContent = "", 6000); }
const bt = (t, f, p) => h("button", { type: "button", textContent: t, className: p ? "p" : "", onclick: async ev => { const b = ev.currentTarget; b.disabled = true; try { await f(); } catch (e) { recado(e.message); } b.disabled = false; } });
const b64 = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };

async function api(repo, caminho, corpo) {
  const r = await fetch(`https://api.github.com/repos/${DONO}/${repo}/contents/${caminho}` + (corpo ? "" : "?t=" + Date.now()), {
    method: corpo ? "PUT" : "GET", cache: "no-store", body: corpo && JSON.stringify(corpo),
    headers: { Authorization: "Bearer " + chave, Accept: "application/vnd.github+json" } });
  if (r.status === 401) throw new Error("A chave não vale mais. Saia e cole uma nova.");
  if (r.status === 409 || r.status === 422) throw new Error("Mudou em outro lugar. Recarregue a página e faça de novo.");
  if (!r.ok) throw new Error("O GitHub recusou (" + r.status + "). Confira se a chave abre os dois repositórios.");
  return r.json();
}
async function ler(n) {
  const [repo, cam, local] = ARQ[n];
  if (TESTE) { D[n] = localStorage["teste-" + n] ? JSON.parse(localStorage["teste-" + n]) : await (await fetch(local)).json(); return; }
  const j = await api(repo, cam); SHA[n] = j.sha;
  D[n] = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\s/g, "")), c => c.charCodeAt(0))));
}
async function mudar(n, fn) { // só vale na tela depois de salvo
  const novo = structuredClone(D[n]); fn(novo);
  const txt = JSON.stringify(novo, null, 2);
  if (TESTE) localStorage["teste-" + n] = txt;
  else SHA[n] = (await api(ARQ[n][0], ARQ[n][1], { message: "Painel: " + n, content: b64(new TextEncoder().encode(txt)), sha: SHA[n] })).content.sha;
  D[n] = novo; recado("Salvo."); mostrar();
}
async function subir(arq) {
  let blob = arq, ext = "mp4";
  if (arq.type.startsWith("image/")) {
    const bm = await createImageBitmap(arq), k = Math.min(1, 1440 / Math.max(bm.width, bm.height)), c = h("canvas", { width: Math.round(bm.width * k), height: Math.round(bm.height * k) });
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(bm, 0, 0, c.width, c.height);
    blob = await new Promise(r => c.toBlob(r, "image/jpeg", .86)); ext = "jpg";
  } else if (arq.type !== "video/mp4") throw new Error("O vídeo precisa ser MP4.");
  if (blob.size > 25e6) throw new Error("Arquivo grande demais. O limite aqui é 25 MB.");
  if (TESTE) return URL.createObjectURL(blob);
  const cam = "fotos/" + id() + "." + ext;
  await api(SITE, cam, { message: "Painel: arquivo", content: b64(new Uint8Array(await blob.arrayBuffer())) });
  return cam;
}
function campo(rot, tipo, valor, op) {
  let e;
  if (tipo === "select") { e = h("select"); op.forEach(o => e.append(h("option", { textContent: o, value: o }))); e.value = valor || op[0]; }
  else if (tipo === "textarea") e = h("textarea", { value: valor || "" });
  else { e = h("input", { type: tipo, ...op }); if (tipo === "checkbox") e.checked = !!valor; else if (tipo !== "file") e.value = valor ?? ""; }
  return { e, no: tipo === "checkbox" ? h("label", { className: "c" }, e, rot) : h("label", {}, rot, e) };
}
function form(titulo, cs, salvar, voltar = true) {
  $("tela").replaceChildren(h("h2", { textContent: titulo }), ...Object.values(cs).map(c => c.no), h("div", { className: "l" }, bt("Salvar", salvar, 1), voltar && bt("Voltar", mostrar)));
  scrollTo(0, 0);
}
const trocar = (lista, item) => { const i = lista.findIndex(x => x.id === item.id); i < 0 ? lista.unshift(item) : lista[i] = item; };
const apagar = (arq, lista, item, nome) => bt("Apagar", async () => { if (confirm("Apagar " + nome + "?")) await mudar(arq, d => d[lista] = d[lista].filter(x => x.id !== item.id)); });

function editarAchado(a = { id: id(), ativo: true }) {
  const c = { nome: campo("Nome do achado", "text", a.nome), cat: campo("Categoria", "select", a.categoria, CATS), preco: campo("Preço em R$ (vazio = ver preço)", "number", a.preco, { step: "0.01", min: "0" }), link: campo("Seu link de afiliada", "url", a.link), foto: campo(a.foto ? "Trocar a foto" : "Foto", "file", "", { accept: "image/*" }), rk: campo("Posição nos mais vendidos (0 = fora)", "number", a.ranking || 0, { min: "0", step: "1" }), selo: campo("Selo na foto", "text", a.selo), dest: campo("Mostrar primeiro", "checkbox", a.destaque), at: campo("Aparece na página", "checkbox", a.ativo) };
  form("Achado", c, async () => {
    const nome = c.nome.e.value.trim(), link = c.link.e.value.trim(), preco = Number(c.preco.e.value) || null;
    if (!nome) throw new Error("Escreva o nome do achado.");
    if (link && !https(link)) throw new Error("O link precisa começar com https://");
    const foto = c.foto.e.files[0] ? await subir(c.foto.e.files[0]) : a.foto || "";
    await mudar("dados", d => trocar(d.achados, { ...a, nome, categoria: c.cat.e.value, preco, precoVisto: preco ? hoje() : "", link, foto, ranking: Number(c.rk.e.value) || 0, selo: c.selo.e.value.trim(), destaque: c.dest.e.checked, ativo: c.at.e.checked }));
  });
}
function editarPost(p = { id: id(), status: "rascunho", midia: [] }) {
  const c = { tema: campo("Assunto", "text", p.tema), f: campo("Formato", "select", p.formato, FORM), data: campo("Dia e hora (Brasília)", "datetime-local", p.data), leg: campo("Legenda", "textarea", p.legenda), m: campo(p.midia.length ? "Trocar arquivos (" + p.midia.length + " agora)" : "Fotos ou vídeo MP4", "file", "", { accept: "image/*,video/mp4", multiple: true }) };
  form("Post", c, async () => {
    if (!c.tema.e.value.trim() || !c.data.e.value) throw new Error("Preencha o assunto, o dia e a hora.");
    let midia = p.midia; if (c.m.e.files.length) { midia = []; for (const f of c.m.e.files) midia.push(await subir(f)); }
    await mudar("marketing", d => trocar(d.posts, { ...p, tema: c.tema.e.value.trim(), formato: c.f.e.value, data: c.data.e.value, legenda: c.leg.e.value.trim(), midia, status: "rascunho", erro: "" }));
  });
}
function falta(p) {
  const v = p.midia.filter(m => /\.mp4$/i.test(m)).length, n = p.midia.length;
  if (/\{\{/.test(p.legenda)) return "Complete o que está entre {{ }} na legenda.";
  if (!n && !TESTE) return "Falta a foto ou o vídeo.";
  if (!TESTE && p.formato === "Reel" && (n !== 1 || !v)) return "Reel precisa de um vídeo MP4.";
  if (!TESTE && p.formato === "Foto" && (n !== 1 || v)) return "Foto precisa de uma imagem.";
  if (!TESTE && p.formato === "Carrossel" && (n < 2 || n > 10)) return "Carrossel precisa de 2 a 10 arquivos.";
  if (!TESTE && p.formato === "Stories" && n !== 1) return "Stories precisa de um arquivo.";
  if (p.data < new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 16)) return "Esse horário já passou. Escolha outro.";
  return "";
}
function cardPost(p) {
  const muda = s => mudar("marketing", d => d.posts.find(x => x.id === p.id).status = s), livre = ["rascunho", "aprovado", "erro"].includes(p.status);
  return h("div", { className: "item" }, h("span", { className: "tag " + p.status, textContent: p.status }), h("h3", { textContent: p.tema }),
    h("p", { className: "s", textContent: p.formato + ", " + p.data.slice(0, 10).split("-").reverse().join("/") + " às " + p.data.slice(11, 16) }), h("p", { textContent: p.legenda }),
    p.erro && h("p", { className: "s", textContent: "Problema: " + p.erro }),
    p.status === "publicando" && h("p", { className: "s", textContent: "Confira no Instagram se saiu antes de tentar de novo." }),
    h("div", { className: "l" }, ["rascunho", "erro"].includes(p.status) && bt("Aprovar", async () => { const f = falta(p); if (f) throw new Error(f); await muda("aprovado"); }, 1),
      p.status === "aprovado" && bt("Tirar aprovação", () => muda("rascunho")), livre && bt("Editar", () => editarPost(p)),
      bt("Copiar legenda", async () => { await navigator.clipboard.writeText(p.legenda); recado("Legenda copiada."); }), p.status !== "publicado" && bt("Já postei", () => muda("publicado")), livre && apagar("marketing", "posts", p, "este post")));
}
function editarVenda(v = { id: id(), data: hoje() }) {
  const c = { data: campo("Dia", "date", v.data), a: campo("Achado", "select", v.achado, ["Não sei", ...new Set(D.dados.achados.map(x => x.nome).concat(v.achado || []))]), v: campo("Valor da compra em R$", "number", v.valor, { step: "0.01", min: "0" }), k: campo("Sua comissão em R$", "number", v.comissao, { step: "0.01", min: "0" }), s: campo("Situação", "select", v.situacao, ["Pendente", "Confirmada", "Paga", "Cancelada"]) };
  form("Venda", c, async () => {
    if (!c.data.e.value) throw new Error("Escolha o dia.");
    await mudar("vendas", d => trocar(d.vendas, { id: v.id, data: c.data.e.value, achado: c.a.e.value, valor: Number(c.v.e.value) || 0, comissao: Number(c.k.e.value) || 0, situacao: c.s.e.value }));
  });
}
const TELAS = {
  "Início"() {
    const vs = D.vendas.vendas.filter(v => v.data.startsWith(hoje().slice(0, 7)) && v.situacao !== "Cancelada"), at = D.dados.achados.filter(a => a.ativo), ps = D.marketing.posts;
    const n = (t, v) => h("div", { className: "item" }, h("b", { textContent: v }), t), por = {}; vs.forEach(v => por[v.achado] = (por[v.achado] || 0) + v.comissao);
    const top = Object.entries(por).sort((a, b) => b[1] - a[1]).slice(0, 5), fila = ps.filter(p => ["rascunho", "erro", "publicando"].includes(p.status)).sort((a, b) => a.data.localeCompare(b.data));
    return [h("h2", { textContent: "Este mês" }), h("div", { className: "n" }, n("vendas", vs.length), n("de comissão", real(vs.reduce((s, v) => s + v.comissao, 0))), n("achados na página", at.length), n("posts aprovados", ps.filter(p => p.status === "aprovado").length)),
      h("div", { className: "item" }, h("h3", { textContent: "Para arrumar" }), h("p", { textContent: at.filter(a => !a.link).length + " achados sem link próprio\n" + at.filter(a => !a.foto).length + " achados sem foto\n" + at.filter(a => a.preco && (Date.now() - Date.parse(a.precoVisto)) > 6048e5).length + " preços vistos há mais de 7 dias" })),
      top.length && h("div", { className: "item" }, h("h3", { textContent: "O que mais rendeu" }), h("p", { textContent: top.map(t => t[0] + ": " + real(t[1])).join("\n") })),
      h("h2", { textContent: "Esperando você" }), ...(fila.length ? fila.slice(0, 3).map(cardPost) : [h("p", { textContent: "Nenhum post esperando." })])];
  },
  "Achados": () => [h("h2", { textContent: "Achados" }), bt("Novo achado", () => editarAchado(), 1), ...D.dados.achados.map(a => h("div", { className: "item" }, h("h3", { textContent: a.nome }), h("p", { className: "s", textContent: a.categoria + ", " + (a.preco ? real(a.preco) : "sem preço") + (a.ativo ? "" : ", escondido") + (a.link ? "" : ", sem link próprio") }), h("div", { className: "l" }, bt("Editar", () => editarAchado(a)), bt(a.ativo ? "Esconder" : "Mostrar", () => mudar("dados", d => { const x = d.achados.find(y => y.id === a.id); x.ativo = !x.ativo; })), apagar("dados", "achados", a, a.nome))))],
  "Marketing": () => [h("h2", { textContent: "Marketing" }), h("p", { textContent: "O robô só posta o que estiver aprovado." }), bt("Novo post", () => editarPost(), 1), ...[...D.marketing.posts].sort((a, b) => a.data.localeCompare(b.data)).map(cardPost)],
  "Vendas": () => [h("h2", { textContent: "Vendas" }), h("p", { textContent: "Copie os valores do painel de afiliada da Shein." }), bt("Lançar venda", () => editarVenda(), 1), ...[...D.vendas.vendas].sort((a, b) => b.data.localeCompare(a.data)).map(v => h("div", { className: "item" }, h("span", { className: "tag", textContent: v.situacao }), h("h3", { textContent: v.achado }), h("p", { textContent: v.data.split("-").reverse().join("/") + "\nCompra " + real(v.valor) + ", comissão " + real(v.comissao) }), h("div", { className: "l" }, bt("Editar", () => editarVenda(v)), apagar("vendas", "vendas", v, "esta venda"))))],
  "Página"() {
    const k = D.dados.config, c = { nome: campo("Nome", "text", k.nome), frase: campo("Frase", "text", k.frase), rt: campo("Texto dos mais vendidos", "text", k.rankingTexto), loja: campo("Link da lojinha na Shein", "url", k.lojinha), ct: campo("Cupom: texto (vazio esconde)", "text", k.cupom.texto), cr: campo("Cupom: regra", "text", k.cupom.regra), cc: campo("Cupom: código", "text", k.cupom.codigo), g: campo("Contador de cliques: código do GoatCounter", "text", k.contador) };
    form("Página e links", c, async () => {
      if (!https(c.loja.e.value.trim())) throw new Error("O link da lojinha precisa começar com https://");
      await mudar("dados", d => Object.assign(d.config, { nome: c.nome.e.value.trim(), frase: c.frase.e.value.trim(), rankingTexto: c.rt.e.value.trim(), lojinha: c.loja.e.value.trim(), contador: c.g.e.value.trim(), cupom: { texto: c.ct.e.value.trim(), regra: c.cr.e.value.trim(), codigo: c.cc.e.value.trim() } }));
    }, false);
  }
};
function mostrar() {
  $("abas").hidden = false; $("sair").hidden = TESTE; $("teste").hidden = !TESTE;
  $("abas").replaceChildren(...Object.keys(TELAS).map(n => { const b = h("button", { type: "button", textContent: n, onclick: () => { aba = n; mostrar(); scrollTo(0, 0); } }); if (n === aba) b.setAttribute("aria-current", "page"); return b; }));
  const t = TELAS[aba](); if (t) $("tela").replaceChildren(...t.filter(Boolean));
}
function entrar(msg) {
  const c = campo("Chave do GitHub", "password", "", { autocomplete: "off" }), l = campo("Lembrar neste aparelho", "checkbox", false);
  $("tela").replaceChildren(h("h2", { textContent: "Entrar" }), h("p", { textContent: msg || "Cole a chave do GitHub. Ela fica só neste aparelho." }), c.no, l.no,
    bt("Entrar", async () => { chave = c.e.value.trim(); await carregar(); (l.e.checked ? localStorage : sessionStorage).achadin = chave; }, 1));
}
async function carregar() { await Promise.all(Object.keys(ARQ).map(ler)); mostrar(); }
$("sair").onclick = () => { delete localStorage.achadin; delete sessionStorage.achadin; location.reload(); };
if (TESTE || chave) carregar().catch(e => TESTE ? recado(e.message) : entrar(e.message)); else entrar();
