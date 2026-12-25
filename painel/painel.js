"use strict";
/* Público: achados, página e posts. Privado: vendas (repositório "-gestao"). */
const TESTE = ["localhost", "127.0.0.1"].includes(location.hostname);
const NOGITHUB = location.hostname.endsWith(".github.io"); // no domínio próprio o endereço não diz o repositório
const DONO = NOGITHUB ? location.hostname.split(".")[0] : "agenciacodel2027", SITE = NOGITHUB ? location.pathname.split("/")[1] : "achadindazamiga", GESTAO = SITE + "-gestao";
const ARQ = { dados: [SITE, "dados.json", "../dados.json"], marketing: [SITE, "robo/marketing.json", "../robo/marketing.json"], vendas: [GESTAO, "vendas.json", "../../gestao/vendas.json"], fila: [SITE, "robo/fila.json", "../robo/fila.json"], equipe: [SITE, "robo/equipe.json", "../robo/equipe.json"] };
const CATS = ["Moda", "Praia", "Beleza", "Casa", "Acessórios", "Calçados", "Masculino", "Infantil", "Eletrônicos", "Pet"], FORM = ["Foto", "Carrossel", "Reel", "Stories"];
const $ = id => document.getElementById(id), D = {}, SHA = {};
const real = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const hoje = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const https = u => /^https:\/\/\S+$/i.test(u);
let chave = sessionStorage.achadin || localStorage.achadin || "", aba = "Hoje", timer;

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
function form(titulo, cs, salvar, voltar = true, extras = []) {
  const nos = Object.entries(cs), mais = nos.filter(([k]) => extras.includes(k)).map(([, c]) => c.no);
  $("tela").replaceChildren(...[h("h2", { textContent: titulo }), ...nos.filter(([k]) => !extras.includes(k)).map(([, c]) => c.no), mais.length && h("details", {}, h("summary", { textContent: "Mais opções" }), ...mais), h("div", { className: "l" }, bt("Salvar", salvar, 1), voltar && bt("Voltar", mostrar))].filter(Boolean));
  scrollTo(0, 0);
}
const trocar = (lista, item) => { const i = lista.findIndex(x => x.id === item.id); i < 0 ? lista.unshift(item) : lista[i] = item; };
const apagar = (arq, lista, item, nome) => bt("Apagar", async () => { if (confirm("Apagar " + nome + "?")) await mudar(arq, d => d[lista] = d[lista].filter(x => x.id !== item.id)); });

function editarAchado(a = { id: id(), ativo: true }, depois) {
  const novo = !a.nome, c = { link: campo("Link de afiliada (Shein ou Shopee)", "url", a.link), nome: campo("Nome", "text", a.nome), preco: campo("Preço em R$", "number", a.preco, { step: "0.01", min: "0", inputMode: "decimal" }), foto: campo(a.foto ? "Trocar a foto" : "Foto", "file", "", { accept: "image/*" }), cat: campo("Categoria", "select", a.categoria, CATS), at: campo("Aparece na vitrine", "checkbox", a.ativo), frase: campo("Frase que dá vontade", "text", a.frase), dest: campo("Mostrar primeiro", "checkbox", a.destaque), selo: campo("Selo na foto", "text", a.selo), rk: campo("Posição nos mais vendidos (0 = fora)", "number", a.ranking || 0, { min: "0", step: "1" }) };
  form(novo ? "Novo produto" : a.nome, c, async () => {
    const nome = c.nome.e.value.trim(), link = c.link.e.value.trim(), preco = Number(c.preco.e.value) || null;
    if (!nome) throw new Error("Escreva o nome do produto.");
    if (link && !https(link)) throw new Error("O link precisa começar com https://");
    const foto = c.foto.e.files[0] ? await subir(c.foto.e.files[0]) : a.foto || "";
    await mudar("dados", d => trocar(d.achados, { ...a, nome, categoria: c.cat.e.value, preco, precoVisto: preco ? hoje() : "", link, foto, frase: c.frase.e.value.trim(), ranking: Number(c.rk.e.value) || 0, selo: c.selo.e.value.trim(), destaque: c.dest.e.checked, ativo: c.at.e.checked }));
    if (depois) await depois();
  }, true, ["frase", "dest", "selo", "rk"]);
  if (!novo && !depois) $("tela").append(h("div", { className: "l" }, apagar("dados", "achados", a, a.nome)));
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
  if (p.data < agora()) return "Esse horário já passou. Escolha outro.";
  return "";
}
const caminho = m => /^(https|blob):/.test(m) ? m : "../" + m;
const midia = m => h("a", { className: "arte", href: caminho(m), target: "_blank", rel: "noopener" }, /\.mp4$/i.test(m) ? h("video", { src: caminho(m), muted: true, controls: true, preload: "metadata" }) : h("img", { src: caminho(m), alt: "Abrir a arte", loading: "lazy" }));
const agora = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 16);
const noAr = p => p.status === "aprovado" && Date.parse(p.data + ":00-03:00") < Date.now() - 2 * 36e5;
function cardPost(p) {
  const muda = s => mudar("marketing", d => d.posts.find(x => x.id === p.id).status = s), livre = ["rascunho", "aprovado", "erro"].includes(p.status);
  return h("div", { className: "item" }, h("span", { className: "tag " + p.status, textContent: p.status }), h("h3", { textContent: p.tema }),
    h("p", { className: "s", textContent: p.formato + ", " + p.data.slice(0, 10).split("-").reverse().join("/") + " às " + p.data.slice(11, 16) }), h("p", { textContent: p.legenda }), p.midia[0] && midia(p.midia[0]), noAr(p) && h("p", { className: "s", textContent: "Já passou da hora e não saiu. Poste pelo celular e toque em Já postei." }),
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
const velho = a => a.ativo && a.preco && (Date.now() - Date.parse(a.precoVisto)) > 3 * 864e5;
const aberto = p => ["rascunho", "erro", "publicando"].includes(p.status) || noAr(p);
function conferir(a) { // preço e link sem sair da tela
  const v = h("input", { type: "number", step: "0.01", min: "0", inputMode: "decimal", value: a.preco || "" }); v.setAttribute("aria-label", "Preço de " + a.nome);
  return h("div", { className: "item linha" }, a.foto && h("img", { src: caminho(a.foto), alt: "", loading: "lazy" }), h("div", {}, h("h3", { textContent: a.nome }), h("div", { className: "l" }, a.link && h("a", { className: "bt", href: a.link, target: "_blank", rel: "noopener", textContent: "Abrir na loja" }), v,
    bt("Salvar preço", () => { const n = Number(v.value); if (!n) throw new Error("Escreva o preço."); return mudar("dados", d => Object.assign(d.achados.find(x => x.id === a.id), { preco: n, precoVisto: hoje() })); }, 1), bt("Esgotou", () => mudar("dados", d => d.achados.find(x => x.id === a.id).ativo = false)))));
}
let procura = "", periodo = 30;
/* Visitas e toques: contador público do GoatCounter, sem nome nem dado de quem visitou */
async function medir(cod, desde) {
  const um = async cam => {
    const r = await fetch("https://" + cod + ".goatcounter.com/counter/" + encodeURIComponent(cam) + ".json" + (desde ? "?start=" + desde : ""));
    if (r.status === 404) return 0; // ainda sem nenhuma contagem
    if (r.status === 403) throw new Error("O GoatCounter bloqueou. Lá, em Settings, permita mostrar os contadores no site.");
    if (!r.ok) throw new Error("O contador não respondeu (" + r.status + "). Tente daqui a pouco.");
    return Number(String((await r.json()).count).replace(/\D/g, "")) || 0;
  };
  const visitas = await um("TOTAL"), grupo = await um("clique-grupo"), l = [], fila = [...D.dados.achados];
  await Promise.all([0, 1, 2].map(async () => { for (let a; (a = fila.shift());) { const qtd = await um("clique-" + a.id); if (qtd) l.push({ nome: a.nome, qtd }); } }));
  l.sort((a, b) => b.qtd - a.qtd);
  return { visitas: await visitasDaPagina(um, visitas), grupo, cliques: l.reduce((s, x) => s + x.qtd, 0), produtos: l };
}
const visitasDaPagina = async (um, total) => await um("/" + SITE + "/") + await um("/") || total; // endereço antigo + domínio próprio
/* Revisão: junta tudo que espera um OK. O que tem dúvida aparece primeiro. */
const LINK = /^https:\/\/(onelink\.shein\.com|s\.shopee\.com\.br)\/\S+$/;
const dataBR = d => d ? d.split("-").reverse().slice(0, 2).join("/") : "";
const produtoDe = p => D.dados.achados.find(a => a.id === p.produto);
function duvidas(p) { // o que conferir antes de aprovar um post
  const a = produtoDe(p), l = [], f = falta(p); if (f) l.push(f);
  if (!p.auto) l.push("Se aparece a vendedora de IA, o robô liga o rótulo de IA sozinho. Se postar pelo celular, ligue o rótulo e toque em Já postei.");
  if (!/#publi/i.test(p.legenda)) l.push("Falta #publi na legenda.");
  if (a) {
    if (!a.ativo) l.push("O produto está escondido no site.");
    if (a.preco && /R\$/.test(p.legenda) && !p.legenda.replace(/\s/g, " ").includes(real(a.preco).replace(/\s/g, " "))) l.push("O preço mudou: agora é " + real(a.preco) + ".");
    if (velho(a)) l.push("Preço visto há mais de 3 dias.");
  }
  return l;
}
const lista = (certo, alerta) => h("ul", { className: "confere" }, ...alerta.map(t => h("li", { className: "olho", textContent: t })), ...certo.map(t => h("li", { textContent: t })));
const abrirLink = a => a && a.link && h("a", { className: "bt", href: a.link, target: "_blank", rel: "noopener", textContent: "Testar o link" });
const tirarDaFila = (id, recusar) => mudar("fila", d => { d.produtos = d.produtos.filter(x => x.id !== id); if (recusar) d.recusados = [...new Set([...d.recusados, String(recusar)])]; });
function revisarProduto(p) {
  const { alertas = [], nota, comissao, ...limpo } = p, dv = [...alertas, ...(LINK.test(p.link) ? [] : ["O link não é de afiliada."])];
  return { duvidas: dv, no: h("div", { className: "item" }, h("span", { className: "tag", textContent: "Produto novo" }), h("div", { className: "linha" }, h("img", { src: caminho(p.foto), alt: "", loading: "lazy" }), h("div", {}, h("h3", { textContent: p.nome }), h("p", { textContent: real(p.preco) + " em " + dataBR(p.precoVisto) + "\n" + p.categoria }))),
    lista([p.selo, nota && "Nota " + String(nota).replace(".", ","), comissao && "Você ganha cerca de " + real(p.preco * comissao) + " por venda", LINK.test(p.link) && "Com o seu link de afiliada"].filter(Boolean), dv),
    h("div", { className: "l" }, bt("Aprovar", async () => { if (!LINK.test(p.link)) throw new Error("Sem link de afiliada não entra no site."); await mudar("dados", d => trocar(d.achados, limpo)); await tirarDaFila(p.id); }, 1), bt("Corrigir", () => editarAchado(limpo, () => tirarDaFila(p.id))), bt("Recusar", () => tirarDaFila(p.id, p.itemId)), abrirLink(p))) };
}
function revisarPost(p) {
  const a = produtoDe(p), dv = duvidas(p), c = cardPost(p);
  c.querySelector(".l").before(lista([a && "Preço de hoje no site: " + real(a.preco) + ", visto em " + dataBR(a.precoVisto), a && LINK.test(a.link) && "O site leva para o seu link de afiliada"].filter(Boolean), dv));
  if (a) c.querySelector(".l").append(abrirLink(a) || "");
  return { duvidas: dv, no: c };
}
const paraRevisar = () => [...D.fila.produtos.map(revisarProduto), ...D.marketing.posts.filter(p => ["rascunho", "erro"].includes(p.status)).sort((a, b) => a.data.localeCompare(b.data)).map(revisarPost)].sort((a, b) => (b.duvidas.length > 0) - (a.duvidas.length > 0));
/* Contador: fecha o mês com o que foi lançado em Vendas. Fica só no seu aparelho e no repositório privado. */
function fechamento() {
  const m = {}; for (const v of D.vendas.vendas) { const k = v.data.slice(0, 7), x = m[k] ||= { qtd: 0, vendido: 0, receber: 0, pago: 0 }; if (v.situacao === "Cancelada") continue; x.qtd++; x.vendido += v.valor || 0; x[v.situacao === "Paga" ? "pago" : "receber"] += v.comissao || 0; }
  return Object.entries(m).sort().reverse();
}
function planilha() {
  const t = v => { const x = String(v ?? ""); return '"' + (/^[=+\-@]/.test(x) ? "'" : "") + x.replace(/"/g, '""') + '"'; }, n = v => String(v || 0).replace(".", ",");
  const txt = "\ufeff" + [["Dia", "Produto", "Valor da compra", "Comissão", "Situação"].map(t).join(";"), ...[...D.vendas.vendas].sort((a, b) => a.data.localeCompare(b.data)).map(v => [t(v.data.split("-").reverse().join("/")), t(v.achado), n(v.valor), n(v.comissao), t(v.situacao)].join(";"))].join("\r\n");
  const l = h("a", { href: URL.createObjectURL(new Blob([txt], { type: "text/csv" })), download: "vendas-achadin.csv" }); l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000);
}
async function rodarEquipe() {
  if (TESTE) throw new Error("No modo teste os robôs não rodam por aqui.");
  const r = await fetch(`https://api.github.com/repos/${DONO}/${SITE}/actions/workflows/equipe.yml/dispatches`, { method: "POST", headers: { Authorization: "Bearer " + chave, Accept: "application/vnd.github+json" }, body: JSON.stringify({ ref: "main" }) });
  if (!r.ok) throw new Error(r.status === 403 || r.status === 404 ? "A chave precisa da permissão Actions: escrita." : "O GitHub recusou (" + r.status + ").");
  recado("Equipe chamada. Recarregue daqui a uns 5 minutos.");
}
const TELAS = {
  "Revisar"() {
    const l = paraRevisar(), dv = l.filter(x => x.duvidas.length).length;
    return [h("h2", { textContent: l.length ? "Esperando você (" + l.length + ")" : "Tudo revisado" }), h("p", { textContent: !l.length ? "Quando os robôs trouxerem produto ou post novo, aparece aqui." : dv ? dv + " com algo para conferir. Eles vêm primeiro." : "Nenhuma dúvida encontrada. Veja a foto e o texto antes de aprovar." }), ...l.map(x => x.no)];
  },
  "Hoje"() {
    const vs = D.vendas.vendas.filter(v => v.data.startsWith(hoje().slice(0, 7)) && v.situacao !== "Cancelada"), fila = D.marketing.posts.filter(aberto).sort((a, b) => a.data.localeCompare(b.data)), pr = D.dados.achados.filter(velho), sem = D.dados.achados.filter(a => a.ativo && !a.link), rev = paraRevisar().length;
    return [h("div", { className: "mes" }, h("b", { textContent: real(vs.reduce((s, v) => s + v.comissao, 0)) }), "de comissão neste mês, em " + vs.length + (vs.length === 1 ? " venda" : " vendas")),
      h("div", { className: "atalhos" }, bt("Lançar venda", () => editarVenda(), 1), bt("Novo produto", () => editarAchado()), bt("Novo post", () => editarPost())),
      h("div", { className: "item" }, h("h3", { textContent: rev ? rev + (rev === 1 ? " item espera" : " itens esperam") + " sua revisão" : "Nada esperando revisão" }), bt("Revisar", () => { aba = "Revisar"; mostrar(); scrollTo(0, 0); }, rev)), ...fila.filter(p => p.status === "publicando" || noAr(p)).map(cardPost),
      !D.dados.config.grupo && h("div", { className: "item" }, h("h3", { textContent: "Falta o link do grupo" }), h("p", { textContent: "Com ele, o site mostra o botão Entrar no grupo da lojinha." }), bt("Pôr o link do grupo", () => { aba = "Ajustes"; mostrar(); scrollTo(0, 0); })),
      sem.length && h("h2", { textContent: "Produtos sem link (" + sem.length + ")" }), ...sem.slice(0, 5).map(a => h("div", { className: "item" }, h("h3", { textContent: a.nome }), bt("Pôr o link", () => editarAchado(a)))),
      pr.length && h("h2", { textContent: "Conferir preço (" + pr.length + ")" }), ...pr.slice(0, 5).map(conferir)];
  },
  "Produtos"() {
    const lista = h("div"), b = h("input", { type: "search", placeholder: "Buscar produto", value: procura }); b.setAttribute("aria-label", "Buscar produto");
    const limpo = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const ver = () => lista.replaceChildren(...D.dados.achados.filter(a => limpo(a.nome + " " + a.categoria).includes(limpo(procura))).map(a => h("button", { type: "button", className: "item linha", onclick: () => editarAchado(a) }, h("img", { src: caminho(a.foto || "logo.svg"), alt: "", loading: "lazy" }), h("span", {}, h("b", { textContent: a.nome }), (a.preco ? real(a.preco) : "Sem preço") + (a.ativo ? "" : ", escondido") + (a.link ? "" : ", sem link")))));
    b.oninput = () => { procura = b.value; ver(); }; ver();
    return [h("div", { className: "topo" }, h("h2", { textContent: "Produtos" }), bt("Novo produto", () => editarAchado(), 1)), b, lista];
  },
  "Posts": () => [h("div", { className: "topo" }, h("h2", { textContent: "Posts" }), bt("Novo post", () => editarPost(), 1)), h("p", { textContent: D.equipe.robos.automatico?.ligado ? "Automático ligado: além do que você aprovar, saem até 2 posts por dia sozinhos. Para desligar, vá em Equipe." : "Só sai o que você aprovar." }), ...[...D.marketing.posts].sort((a, b) => aberto(b) - aberto(a) || a.data.localeCompare(b.data)).map(cardPost)],
  "Vendas": () => [h("div", { className: "topo" }, h("h2", { textContent: "Vendas" }), bt("Lançar venda", () => editarVenda(), 1)), h("p", { textContent: "Copie os valores do painel de afiliada da loja." }), ...fechamento().map(([k, x]) => h("div", { className: "item" }, h("span", { className: "tag", textContent: k.split("-").reverse().join("/") }), h("p", { textContent: x.qtd + (x.qtd === 1 ? " venda" : " vendas") + ", " + real(x.vendido) + " vendidos\nJá pago: " + real(x.pago) + "\nA receber: " + real(x.receber) }))), D.vendas.vendas.length > 0 && bt("Baixar planilha", planilha), ...[...D.vendas.vendas].sort((a, b) => b.data.localeCompare(a.data)).map(v => h("div", { className: "item" }, h("span", { className: "tag", textContent: v.situacao }), h("h3", { textContent: v.achado }), h("p", { textContent: v.data.split("-").reverse().join("/") + "\nCompra " + real(v.valor) + ", comissão " + real(v.comissao) }), h("div", { className: "l" }, bt("Editar", () => editarVenda(v)), apagar("vendas", "vendas", v, "esta venda"))))],
  "Resultados"() {
    const desde = periodo ? new Date(Date.now() - 3 * 36e5 - (periodo - 1) * 864e5).toISOString().slice(0, 10) : "", vs = D.vendas.vendas.filter(v => v.situacao !== "Cancelada" && v.data >= desde);
    const soma = (l, k) => l.reduce((s, v) => s + (v[k] || 0), 0), achado = n => D.dados.achados.find(a => a.nome === n), loja = a => !a ? "Não sei" : /shopee\.com\.br/.test(a.link) ? "Shopee" : "Shein";
    const junta = f => Object.values(vs.reduce((m, v) => { const k = f(v); (m[k] ||= { nome: k, qtd: 0, comissao: 0 }).qtd++; m[k].comissao += v.comissao || 0; return m; }, {})).sort((a, b) => b.qtd - a.qtd || b.comissao - a.comissao);
    const num = (t, n) => h("div", { className: "item" }, h("b", { textContent: n }), t), barras = (l, vazio) => l.length ? h("div", { className: "item" }, ...l.slice(0, 10).map(x => h("div", { className: "barra" }, h("span", { textContent: x.nome }), h("b", { textContent: x.texto ?? x.qtd }), h("progress", { max: Math.max(1, l[0].qtd), value: x.qtd })))) : h("p", { textContent: vazio });
    const sel = h("select", { onchange: () => { periodo = Number(sel.value); mostrar(); } }, ...[[1, "Hoje"], [7, "Últimos 7 dias"], [30, "Últimos 30 dias"], [0, "Desde o começo"]].map(([v, t]) => h("option", { value: v, textContent: t }))); sel.value = periodo; sel.setAttribute("aria-label", "Período");
    const visitas = h("div"), cod = D.dados.config.contador;
    if (/^[a-z0-9-]+$/.test(cod || "")) {
      visitas.append(h("p", { textContent: "Buscando visitas e cliques..." }));
      medir(cod, desde).then(r => visitas.replaceChildren(h("div", { className: "n" }, num("visitas no site", r.visitas), num("toques para comprar", r.cliques), num("toques no grupo", r.grupo), num("vendas a cada 100 toques", r.cliques ? (vs.length / r.cliques * 100).toFixed(1).replace(".", ",") : "0")), h("h2", { textContent: "Mais clicados" }), barras(r.produtos, "Nenhum toque nesse período.")))
        .catch(e => visitas.replaceChildren(h("p", { textContent: e.message })));
    } else visitas.append(h("div", { className: "item" }, h("h3", { textContent: "Ligue o contador de visitas" }), h("p", { textContent: "1. Crie a conta grátis no GoatCounter e escolha um código.\n2. Lá, em Settings, marque a opção que permite mostrar os contadores no site.\n3. Cole o código em Ajustes, Mais opções." }), h("div", { className: "l" }, h("a", { className: "bt", href: "https://www.goatcounter.com/signup", target: "_blank", rel: "noopener", textContent: "Criar conta" }), bt("Ir para Ajustes", () => { aba = "Ajustes"; mostrar(); }))));
    return [h("div", { className: "topo" }, h("h2", { textContent: "Resultados" }), sel), h("div", { className: "n" }, num("vendas", vs.length), num("comissão", real(soma(vs, "comissao"))), num("valor vendido", real(soma(vs, "valor")))), visitas,
      h("h2", { textContent: "Mais vendidos" }), barras(junta(v => v.achado).map(x => ({ ...x, texto: x.qtd + " (" + real(x.comissao) + ")" })), "Nenhuma venda lançada nesse período."),
      vs.length > 0 && h("h2", { textContent: "Por loja" }), vs.length > 0 && barras(junta(v => loja(achado(v.achado))).map(x => ({ ...x, texto: x.qtd + " (" + real(x.comissao) + ")" })), "")];
  },
  "Equipe"() {
    const e = D.equipe, m = e.mensagem;
    return [h("div", { className: "topo" }, h("h2", { textContent: "Equipe" }), bt("Rodar agora", rodarEquipe, 1)), h("p", { textContent: "Trabalha sozinha todo dia de manhã. O postador olha de hora em hora." }),
      m.texto && h("div", { className: "item" }, h("span", { className: "tag", textContent: "Grupo, " + dataBR(m.data) }), h("p", { textContent: m.texto }), h("div", { className: "l" }, bt("Copiar mensagem", async () => { await navigator.clipboard.writeText(m.texto); recado("Copiada. Cole no grupo."); }, 1), h("a", { className: "bt", href: "https://wa.me/?text=" + encodeURIComponent(m.texto), target: "_blank", rel: "noopener", textContent: "Abrir no WhatsApp" }))),
      ...Object.entries(e.robos).map(([k, r]) => h("div", { className: "item" }, h("span", { className: "tag" + (r.ok ? "" : " erro"), textContent: !r.ligado ? "Pausado" : r.ok ? "Ligado" : "Com erro" }), h("h3", { textContent: r.nome }), h("p", { textContent: r.faz }), k !== "postador" && h("p", { className: "s", textContent: (r.ultima ? dataBR(r.ultima.slice(0, 10)) + " às " + r.ultima.slice(11) + ": " : "") + r.resultado }), r.avisos.length > 0 && lista([], r.avisos.slice(0, 8)), h("div", { className: "l" }, bt(r.ligado ? "Pausar" : "Ligar", () => mudar("equipe", d => d.robos[k].ligado = !d.robos[k].ligado))))),
      h("div", { className: "item" }, h("h3", { textContent: "Financeiro e Contador" }), h("p", { textContent: "Somam comissões e fecham o mês na aba Vendas, com os valores que você lança. A parte fiscal precisa de um contador de verdade." }), bt("Ver o fechamento", () => { aba = "Vendas"; mostrar(); scrollTo(0, 0); }))];
  },
  "Ajustes"() {
    const k = D.dados.config, at = D.dados.achados.filter(a => a.ativo), porNome = n => (at.find(a => a.nome === n) || {}).id || "", nomeDe = i => (at.find(a => a.id === i) || {}).nome;
    const c = { ct: campo("Cupom (vazio esconde)", "text", k.cupom.texto), cr: campo("Regra do cupom", "text", k.cupom.regra), cc: campo("Código do cupom", "text", k.cupom.codigo), gr: campo("Link do grupo da lojinha (vazio esconde)", "url", k.grupo), gt: campo("Convite do grupo", "text", k.grupoTexto), es: campo("Peça estrela, a foto grande", "select", nomeDe(k.estrela), ["Nenhuma", ...at.map(a => a.nome)]), nome: campo("Nome da página", "text", k.nome), frase: campo("Frase de abertura fora das datas especiais", "text", k.frase), rt: campo("Texto dos mais vendidos", "text", k.rankingTexto), loja: campo("Link da lojinha na Shein", "url", k.lojinha), g: campo("Contador de cliques: código do GoatCounter", "text", k.contador) };
    form("Ajustes", c, async () => {
      if (!https(c.loja.e.value.trim())) throw new Error("O link da lojinha precisa começar com https://");
      const gr = c.gr.e.value.trim(); if (gr && !https(gr)) throw new Error("O link do grupo precisa começar com https://");
      await mudar("dados", d => Object.assign(d.config, { grupo: gr, grupoTexto: c.gt.e.value.trim(), nome: c.nome.e.value.trim(), frase: c.frase.e.value.trim(), rankingTexto: c.rt.e.value.trim(), lojinha: c.loja.e.value.trim(), contador: c.g.e.value.trim(), estrela: porNome(c.es.e.value), cupom: { texto: c.ct.e.value.trim(), regra: c.cr.e.value.trim(), codigo: c.cc.e.value.trim() } }));
    }, false, ["nome", "frase", "rt", "loja", "g"]);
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
