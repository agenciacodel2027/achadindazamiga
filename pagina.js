"use strict";
const $ = id => document.getElementById(id);
const seguro = u => /^https:\/\//i.test(u || "") ? u : "";
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt) e.textContent = txt; return e; };
const real = v => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function contar(nome) { // só conta se a página tiver contador configurado
  if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: "clique-" + nome, title: nome, event: true });
}
function card(a, lojinha) {
  const c = el("article", "card"), f = el("div", "foto"), i = el("img");
  i.loading = "lazy"; i.alt = a.foto ? a.nome : "";
  i.src = a.foto || "logo.svg"; if (!a.foto) i.className = "vazia";
  f.append(i);
  const selo = a.ranking ? a.ranking + "º mais vendido" : a.selo; if (selo) f.append(el("span", "selo", selo));
  const b = el("div", "corpo"); b.append(el("h2", "", a.nome));
  b.append(el("div", "preco", a.preco ? real(a.preco) : "Ver preço"));
  if (a.preco && a.precoVisto) b.append(el("div", "visto", "visto em " + a.precoVisto.split("-").reverse().slice(0, 2).join("/")));
  const l = el("a", "botao", seguro(a.link) ? "Ver na Shein" : "Procurar na lojinha");
  l.href = seguro(a.link) || lojinha; l.target = "_blank"; l.rel = "sponsored noopener";
  l.setAttribute("aria-label", l.textContent + ": " + a.nome);
  l.onclick = () => contar(a.id);
  const z = el("a", "zap", "Mandar pra uma amiga"); z.target = "_blank"; z.rel = "noopener"; z.onclick = () => contar("zap-" + a.id);
  z.href = "https://wa.me/?text=" + encodeURIComponent("Olha esse achado: " + a.nome + " " + l.href + " (link de afiliada)");
  b.append(l, z); c.append(f, b); return c;
}
async function abrir() {
  const r = await fetch("dados.json?" + Date.now());
  if (!r.ok) throw new Error(r.status);
  const d = await r.json(), c = d.config, loja = seguro(c.lojinha);
  $("nome").textContent = c.nome; $("frase").textContent = c.frase;
  $("lojinha").href = loja; $("lojinha").onclick = () => contar("lojinha");
  $("insta").href = "https://www.instagram.com/" + encodeURIComponent(c.instagram) + "/";
  if (c.cupom && c.cupom.texto) {
    $("cupom").hidden = false; $("cupomTexto").textContent = c.cupom.texto; $("cupomRegra").textContent = c.cupom.regra || "";
    const b = $("copiar"); b.hidden = !c.cupom.codigo; b.textContent = "Copiar " + c.cupom.codigo;
    b.onclick = async () => { try { await navigator.clipboard.writeText(c.cupom.codigo); b.textContent = "Copiado"; } catch { b.textContent = c.cupom.codigo; } contar("cupom"); };
  }
  const itens = d.achados.filter(a => a.ativo).sort((a, b) => (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0));
  if (c.vendedora) $("vendedora").src = c.vendedora; else document.querySelector(".topo figure").hidden = true;
  const top = itens.filter(a => a.ranking).sort((a, b) => a.ranking - b.ranking);
  if (top.length) { $("top").hidden = false; $("rankingTexto").textContent = c.rankingTexto || ""; $("trilho").replaceChildren(...top.map(a => card(a, loja))); }
  const limpo = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  let cat = "Tudo";
  const mostrar = () => {
    const q = limpo($("busca").value.trim()), o = $("ordem").value;
    let l = itens.filter(a => (cat === "Tudo" || a.categoria === cat) && limpo(a.nome + " " + a.categoria).includes(q));
    if (o) l = [...l].sort((a, b) => o === "menor" ? (a.preco || 1e9) - (b.preco || 1e9) : (b.preco || 0) - (a.preco || 0));
    $("grade").replaceChildren(...(l.length ? l.map(a => card(a, loja)) : [el("p", "", "Não achei esse. Tenta outra palavra ou abre a lojinha completa.")]));
    $("filtros").replaceChildren(...["Tudo", ...new Set(itens.map(a => a.categoria))].map(n => {
      const b = el("button", "", n); b.type = "button"; b.setAttribute("aria-pressed", n === cat); b.onclick = () => { cat = n; mostrar(); }; return b;
    }));
  };
  $("busca").oninput = mostrar; $("ordem").onchange = mostrar; mostrar();
  if (/^[a-z0-9-]+$/.test(c.contador || "")) {
    const s = el("script"); s.async = true; s.src = "https://gc.zgo.at/count.js"; s.dataset.goatcounter = "https://" + c.contador + ".goatcounter.com/count"; document.body.append(s);
  }
}
abrir().catch(() => { $("grade").textContent = "Não consegui carregar os achados. Atualize a página."; });
