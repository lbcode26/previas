/* Doce Negócio — interface e estado. Dados: data.js · cálculos: calc.js */
(function () {
  'use strict';

  var D = window.DOCE_DATA;
  var C = window.Calc;
  var KEY = 'doceNegocio.v1';
  var CATS = ['Todos', 'No Pote', 'Na Travessa', 'Unidade/Caixa', 'Datas Especiais'];
  var RECIPES = D.recipesProf0005;
  var RECIPE_BY_ID = {};
  RECIPES.forEach(function (r) { RECIPE_BY_ID[r.id] = r; });

  /* ================= utilitários ================= */
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var brlFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var brl = function (n) { return n == null || !isFinite(n) ? '—' : brlFmt.format(n); };
  var unitFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 });
  var numFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  var nf = function (n) { return numFmt.format(n); };
  var pct = function (n) { return n == null || !isFinite(n) ? '—' : numFmt.format(Math.round(n * 10) / 10) + '%'; };
  var norm = function (s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
  var fmtIn = function (n) { return n == null ? '' : String(n).replace('.', ','); };
  /** Aceita "12,5", "12.5" e "1.234,50". Vazio ou inválido → null. */
  function parseNum(v) {
    var s = String(v == null ? '' : v).trim().replace(/[^\d.,-]/g, '');
    if (!s) return null;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var n = parseFloat(s);
    return isFinite(n) && n >= 0 ? n : null;
  }
  var round2 = function (n) { return Math.round(n * 100) / 100; };

  /* ================= estado ================= */
  function defaultRS(r) {
    return {
      rendimento: r.rendimentoVerificado == null ? null : r.rendimentoVerificado,
      ingredientes: r.ingredientes.map(function (i) { return { ingredienteId: i.ingredienteId, quantidade: i.quantidade }; }),
      emb: null, minutos: null, perdas: null, indiretos: null, taxa: null, preco: null, margem: null
    };
  }
  function defaultState() {
    var recipes = {};
    RECIPES.forEach(function (r) { recipes[r.id] = defaultRS(r); });
    return { v: 1, settings: { valorHora: null }, ingredients: clone(D.baseIngredients), recipes: recipes, shopping: { lotes: {}, checked: {} } };
  }
  /** Valida e completa um estado vindo do localStorage ou de um arquivo importado. Retorna null se inválido. */
  function sanitize(s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.ingredients) || !s.recipes || typeof s.recipes !== 'object') return null;
    var base = defaultState();
    var ings = [];
    for (var i = 0; i < s.ingredients.length; i++) {
      var g = s.ingredients[i];
      if (!g || typeof g.id !== 'string' || typeof g.nome !== 'string') return null;
      ings.push({
        id: g.id, nome: g.nome, categoria: typeof g.categoria === 'string' ? g.categoria : 'Outros',
        unidade: ['g', 'ml', 'un'].indexOf(g.unidade) >= 0 ? g.unidade : 'g',
        tamanhoEmbalagem: typeof g.tamanhoEmbalagem === 'number' && g.tamanhoEmbalagem > 0 ? g.tamanhoEmbalagem : 1,
        precoCompra: typeof g.precoCompra === 'number' && g.precoCompra >= 0 ? g.precoCompra : null
      });
    }
    var ids = {}; ings.forEach(function (g) { ids[g.id] = 1; });
    RECIPES.forEach(function (r) {
      var rs = s.recipes[r.id];
      if (!rs || !Array.isArray(rs.ingredientes)) return;
      var o = base.recipes[r.id];
      ['rendimento', 'emb', 'minutos', 'perdas', 'indiretos', 'taxa', 'preco', 'margem'].forEach(function (k) {
        o[k] = typeof rs[k] === 'number' && isFinite(rs[k]) && rs[k] >= 0 ? rs[k] : null;
      });
      o.ingredientes = rs.ingredientes.filter(function (x) {
        return x && ids[x.ingredienteId] && typeof x.quantidade === 'number' && x.quantidade >= 0;
      }).map(function (x) { return { ingredienteId: x.ingredienteId, quantidade: x.quantidade }; });
    });
    var sh = s.shopping || {};
    var lotes = {}, checked = {};
    Object.keys(sh.lotes || {}).forEach(function (k) { if (RECIPE_BY_ID[k] && sh.lotes[k] > 0) lotes[k] = Math.min(99, Math.floor(sh.lotes[k])); });
    Object.keys(sh.checked || {}).forEach(function (k) { if (ids[k] && sh.checked[k]) checked[k] = true; });
    var vh = s.settings && typeof s.settings.valorHora === 'number' && s.settings.valorHora >= 0 ? s.settings.valorHora : null;
    return { v: 1, settings: { valorHora: vh }, ingredients: ings, recipes: base.recipes, shopping: { lotes: lotes, checked: checked } };
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var s = sanitize(JSON.parse(raw)); if (s) return s; }
    } catch (e) { /* ignora e começa do zero */ }
    return defaultState();
  }

  var real = load();
  var demo = null; // estado fictício, só em memória
  var S = function () { return demo || real; };
  function save() {
    if (demo) return;
    try { localStorage.setItem(KEY, JSON.stringify(real)); }
    catch (e) { toast('Não consegui salvar neste aparelho. Exporte um backup.'); }
  }
  var ingMap = function () { var m = {}; S().ingredients.forEach(function (g) { m[g.id] = g; }); return m; };
  var ui = { tab: 'receitas', recipeId: null, calcId: null, cat: 'Todos', q: '', icat: 'Todas', iq: '' };

  /* ---------- modo exemplo (valores fictícios) ---------- */
  var DEMO_PRICES = {
    ing_farinha_trigo: 5.5, ing_acucar_refinado: 4.8, ing_acucar_mascavo: 6.9, ing_amido_milho: 6.5,
    ing_fermento_quimico: 5, ing_fermento_biologico: 3.5, ing_farinha_rosca: 5, ing_melhorador_farinha: 8,
    ing_manteiga: 14, ing_margarina: 7.5, ing_leite_condensado: 7, ing_creme_leite: 3.8, ing_leite_integral: 5.2,
    ing_leite_coco: 4.5, ing_ovo: 14, ing_chocolate_po_50: 8, ing_cacau_po: 12, ing_chocolate_ao_leite: 38,
    ing_chocolate_meio_amargo: 42, ing_chocolate_branco: 40, ing_cobertura_fracionada: 30, ing_cobertura_branca: 20,
    ing_biscoito_maizena: 5, ing_doce_leite: 12, ing_goiabada: 8, ing_coco_ralado: 4, ing_nozes: 40,
    ing_gelatina_sem_sabor: 3, ing_essencia_baunilha: 6, ing_mel: 14, ing_especiarias_pao_mel: 7, ing_canela: 5, ing_agua: 1.5
  };
  var DEMO_RECIPE = RECIPE_BY_ID.rec_13 ? 'rec_13' : RECIPES[0].id;
  function buildDemo() {
    var d = defaultState();
    d.ingredients.forEach(function (g) { g.precoCompra = DEMO_PRICES[g.id] != null ? DEMO_PRICES[g.id] : 8; });
    d.settings.valorHora = 15;
    RECIPES.forEach(function (r) {
      var o = d.recipes[r.id];
      if (o.rendimento == null) o.rendimento = r.unidadeRendimento === 'potes' ? 8 : 10;
      o.emb = 1.5; o.minutos = 90; o.perdas = 5; o.indiretos = 4; o.taxa = 3;
    });
    if (d.recipes[DEMO_RECIPE] && d.recipes[DEMO_RECIPE].preco == null) d.recipes[DEMO_RECIPE].preco = 12;
    return d;
  }
  function setDemo(on) {
    demo = on ? buildDemo() : null;
    document.body.classList.toggle('demo', !!on);
    ui.recipeId = null; ui.calcId = null;
    if (on && ui.tab === 'calc') ui.calcId = DEMO_RECIPE;
    render(true);
    toast(on ? 'Exemplo ligado. Nada disso é salvo nos seus dados.' : 'Exemplo desligado. Seus dados reais voltaram.');
  }

  /* ================= feedback ================= */
  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2800);
  }
  function openDialog(html) {
    var d = $('#dlg');
    d.innerHTML = '<div class="dlg">' + html + '</div>';
    if (!d.open) d.showModal();
    return d;
  }
  function closeDialog() { var d = $('#dlg'); if (d.open) d.close(); }
  function confirmBox(msg, okLabel, danger) {
    return new Promise(function (resolve) {
      var d = openDialog('<h2>Confirmar</h2><p>' + esc(msg) + '</p><div class="actions">' +
        '<button type="button" class="btn" data-dlg="no">Cancelar</button>' +
        '<button type="button" class="btn ' + (danger ? 'danger' : 'primary') + '" data-dlg="yes">' + esc(okLabel || 'Confirmar') + '</button></div>');
      var done = function (v) { d.removeEventListener('click', h); d.removeEventListener('close', onClose); closeDialog(); resolve(v); };
      var h = function (e) { var b = e.target.closest('[data-dlg]'); if (b) done(b.dataset.dlg === 'yes'); };
      var onClose = function () { d.removeEventListener('click', h); d.removeEventListener('close', onClose); resolve(false); };
      d.addEventListener('click', h); d.addEventListener('close', onClose);
    });
  }

  /* ================= navegação ================= */
  var TABS = [
    { id: 'receitas', label: 'Receitas', icon: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>' },
    { id: 'calc', label: 'Calculadora', icon: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/>' },
    { id: 'ingredientes', label: 'Ingredientes', icon: '<path d="M4 10h16l-1.5 9a2 2 0 0 1-2 1.7H7.5a2 2 0 0 1-2-1.7z"/><path d="M8 10a4 4 0 0 1 8 0"/>' },
    { id: 'compras', label: 'Compras', icon: '<path d="M4 5h2l2 11h10l2-8H7"/><circle cx="9" cy="20" r="1.2"/><circle cx="17" cy="20" r="1.2"/>' }
  ];
  function navHtml() {
    return TABS.map(function (t) {
      return '<button type="button" class="navbtn" data-action="tab" data-tab="' + t.id + '"' + (ui.tab === t.id ? ' aria-current="page"' : '') + '>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true">' + t.icon + '</svg><span>' + t.label + '</span></button>';
    }).join('');
  }

  function render(scrollTop) {
    $('#topnav').innerHTML = navHtml();
    $('#tabbar').innerHTML = navHtml();
    var v = ui.tab === 'receitas' ? (ui.recipeId ? viewDetail() : viewCatalog())
      : ui.tab === 'calc' ? viewCalc()
      : ui.tab === 'ingredientes' ? viewIngredients()
      : viewShopping();
    $('#app').innerHTML = v;
    if (ui.tab === 'calc') updateCalc();
    if (scrollTop) window.scrollTo(0, 0);
  }
  function go(tab, extra) {
    ui.tab = tab;
    if (extra) Object.keys(extra).forEach(function (k) { ui[k] = extra[k]; });
    render(true);
  }

  /* ================= 1. catálogo ================= */
  function rsOf(id) { return S().recipes[id]; }
  function pricedCount(rs, map) {
    var n = 0;
    rs.ingredientes.forEach(function (it) { if (C.unitCost(map[it.ingredienteId]) !== null) n++; });
    return n;
  }
  function viewCatalog() {
    return '<div class="page-head"><h1>Receitas</h1><p>Escolha uma receita para ver a ficha, informar o rendimento e calcular o preço. Toque em uma para começar.</p></div>' +
      '<div class="stack">' +
      '<div class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<label class="sr-only" for="rq">Buscar receita ou ingrediente</label>' +
      '<input id="rq" class="input" type="search" placeholder="Buscar por nome ou ingrediente" value="' + esc(ui.q) + '" autocomplete="off"></div>' +
      '<div class="chips" role="group" aria-label="Filtrar por categoria">' +
      CATS.map(function (c) { return '<button type="button" class="chip" data-action="rcat" data-cat="' + esc(c) + '" aria-pressed="' + (ui.cat === c) + '">' + esc(c) + '</button>'; }).join('') +
      '</div><div id="rlist" class="grid recipes">' + catalogList() + '</div></div>';
  }
  function catalogList() {
    var q = norm(ui.q.trim()), map = ingMap();
    var list = RECIPES.filter(function (r) {
      if (ui.cat !== 'Todos' && r.categoriaApp !== ui.cat) return false;
      if (!q) return true;
      if (norm(r.nome).indexOf(q) >= 0) return true;
      return rsOf(r.id).ingredientes.some(function (it) { var g = map[it.ingredienteId]; return g && norm(g.nome).indexOf(q) >= 0; });
    });
    if (!list.length) return '<div class="empty" style="grid-column:1/-1"><strong>Nenhuma receita encontrada</strong>Tente outro nome ou toque em “Todos”.</div>';
    return list.map(function (r) {
      var rs = rsOf(r.id), total = rs.ingredientes.length, priced = pricedCount(rs, map);
      var rend = rs.rendimento != null && rs.rendimento > 0
        ? '<span class="badge ok">✓ Rendimento: ' + nf(rs.rendimento) + ' ' + esc(r.unidadeRendimento) + '</span>'
        : '<span class="badge todo">Rendimento a informar</span>';
      var pr = total && priced === total ? '<span class="badge ok">✓ Preços completos</span>'
        : '<span class="badge todo">Preços: ' + priced + ' de ' + total + '</span>';
      return '<button type="button" class="rcard" data-action="open-recipe" data-id="' + r.id + '" data-cat="' + esc(r.categoriaApp) + '">' +
        '<div class="badges"><span class="badge cat">' + esc(r.categoriaApp) + '</span><span class="badge review">Sujeita à revisão técnica</span></div>' +
        '<h3>' + esc(r.nome) + '</h3><div class="meta">' + esc(r.formatoVenda) + ' · ' + esc(r.profId) + '</div>' +
        '<div class="badges">' + rend + pr + '</div></button>';
    }).join('');
  }

  /* ================= 2. ficha da receita ================= */
  function viewDetail() {
    var r = RECIPE_BY_ID[ui.recipeId], rs = rsOf(r.id);
    var map = ingMap();
    var used = {}; rs.ingredientes.forEach(function (it) { used[it.ingredienteId] = 1; });
    var options = S().ingredients.filter(function (g) { return !used[g.id]; })
      .map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.nome) + ' (' + g.unidade + ')</option>'; }).join('');
    return '<button type="button" class="btn ghost back" data-action="back-recipes">← Voltar às receitas</button>' +
      '<div class="stack">' +
      '<div class="detail-head"><div class="badges"><span class="badge cat">' + esc(r.categoriaApp) + '</span><span class="badge review">Sujeita à revisão técnica</span></div>' +
      '<h1>' + esc(r.nome) + '</h1></div>' +
      '<div class="card"><div class="kv">' +
      '<div><b>Formato de venda</b>' + esc(r.formatoVenda) + '</div>' +
      '<div><b>Categoria na curadoria</b>' + esc(r.categoriaProf) + '</div>' +
      '<div><b>Referência</b>' + esc(r.profId) + ' · canal ' + esc(r.canalReferencia) + '</div>' +
      '<div><b>Vídeo de origem</b><a class="link" href="' + esc(r.videoReferencia) + '" target="_blank" rel="noopener noreferrer">Abrir no YouTube ↗</a></div>' +
      '</div>' +
      (r.referenciaVisual ? '<p class="small muted" style="margin-top:12px"><b>Como aparece no vídeo:</b> ' + esc(r.referenciaVisual) + '</p>' : '') + '</div>' +
      '<div class="card"><h2>Observações da curadoria</h2><ul class="obs">' +
      r.observacoesCuradoria.map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ul>' +
      (r.listaIncompletaNaCuradoria ? '<p class="notice warn" style="margin-top:12px">A curadoria avisa que esta lista de ingredientes pode estar incompleta. Confira com o vídeo antes de fechar o preço.</p>' : '') +
      '</div>' +
      '<div class="card"><h2>Rendimento do lote</h2><p class="hint">' + esc(r.notaRendimento) + '</p>' +
      '<div class="field" style="max-width:320px"><label for="d-rend">Quantos(as) ' + esc(r.unidadeRendimento) + ' rende o lote?</label>' +
      '<input id="d-rend" class="input' + (rs.rendimento ? '' : ' miss') + '" inputmode="decimal" data-field="d-rend" placeholder="Informe o rendimento" value="' + fmtIn(rs.rendimento) + '"></div></div>' +
      '<div class="card"><h2>Ingredientes do lote</h2>' +
      '<p class="hint">Quantidades vêm da curadoria. Você pode ajustar, tirar ou incluir ingredientes. O custo aparece quando o preço está cadastrado.</p>' +
      '<div id="d-lines">' + detailLines(rs, map) + '</div>' +
      '<div class="row" style="margin-top:14px;align-items:flex-end"><div class="field" style="flex:1;min-width:200px"><label for="d-add">Incluir ingrediente</label>' +
      '<select id="d-add" class="input"' + (options ? '' : ' disabled') + '>' + (options || '<option>Todos já estão na receita</option>') + '</select></div>' +
      '<button type="button" class="btn" data-action="add-line"' + (options ? '' : ' disabled') + '>+ Incluir</button></div>' +
      '<div class="row" style="margin-top:8px"><button type="button" class="btn ghost" data-action="reset-recipe">Voltar aos ingredientes originais</button></div></div>' +
      '<div class="row"><button type="button" class="btn primary" data-action="to-calc" data-id="' + r.id + '">Calcular preço desta receita</button>' +
      '<button type="button" class="btn sage" data-action="to-shop" data-id="' + r.id + '">Adicionar à lista de compras</button></div></div>';
  }
  function detailLines(rs, map) {
    if (!rs.ingredientes.length) return '<div class="empty"><strong>Sem ingredientes</strong>Use “Incluir ingrediente” abaixo.</div>';
    var total = 0, miss = 0;
    var html = rs.ingredientes.map(function (it, i) {
      var g = map[it.ingredienteId], uc = C.unitCost(g);
      var cost = uc === null ? null : uc * it.quantidade;
      if (cost === null) miss++; else total += cost;
      var orig = originalNote(ui.recipeId, it.ingredienteId);
      return '<div class="ing-line"><div class="name">' + esc(g.nome) + '</div>' +
        '<div class="qty"><div class="input-unit"><label class="sr-only" for="q' + i + '">Quantidade de ' + esc(g.nome) + '</label>' +
        '<input id="q' + i + '" class="input" inputmode="decimal" data-field="line-qty" data-idx="' + i + '" value="' + fmtIn(it.quantidade) + '"><span class="u">' + g.unidade + '</span></div>' +
        '<button type="button" class="iconbtn xbtn" data-action="rm-line" data-idx="' + i + '" aria-label="Remover ' + esc(g.nome) + ' da receita">×</button></div>' +
        (orig ? '<div class="note">' + esc(orig) + '</div>' : '<div class="note">Ingrediente incluído por você</div>') +
        '<div class="cost' + (cost === null ? ' miss' : '') + '" data-cost="' + i + '" style="grid-column:1/-1;text-align:left">' + lineCost(g, cost) + '</div></div>';
    }).join('');
    return html + '<div class="total-line"><span>Custo dos ingredientes do lote</span><span class="num" id="d-total">' + brl(total) + '</span></div>' +
      '<p class="small muted" id="d-miss" style="margin-top:6px">' + (miss ? miss + (miss > 1 ? ' ingredientes ainda sem preço — o total está incompleto.' : ' ingrediente ainda sem preço — o total está incompleto.') : '') + '</p>';
  }
  function lineCost(g, cost) {
    return cost === null
      ? 'Sem preço · <button type="button" class="btn ghost small" style="min-height:44px" data-action="price" data-id="' + esc(g.id) + '">Informar o preço</button>'
      : 'Custo proporcional: ' + brl(cost);
  }
  function originalNote(recId, ingId) {
    var o = RECIPE_BY_ID[recId].ingredientes.filter(function (x) { return x.ingredienteId === ingId; })[0];
    return o ? o.nota : '';
  }
  function refreshDetailCosts() {
    var rs = rsOf(ui.recipeId), map = ingMap(), total = 0, miss = 0;
    rs.ingredientes.forEach(function (it, i) {
      var g = map[it.ingredienteId], uc = C.unitCost(g), cost = uc === null ? null : uc * it.quantidade;
      if (cost === null) miss++; else total += cost;
      var el = $('[data-cost="' + i + '"]'); if (el) { el.innerHTML = lineCost(g, cost); el.classList.toggle('miss', cost === null); }
    });
    var t = $('#d-total'); if (t) t.textContent = brl(total);
    var m = $('#d-miss'); if (m) m.textContent = miss ? miss + (miss > 1 ? ' ingredientes ainda sem preço — o total está incompleto.' : ' ingrediente ainda sem preço — o total está incompleto.') : '';
  }

  /* ================= 3. ingredientes ================= */
  function ingCats() {
    var seen = {}, out = [];
    S().ingredients.forEach(function (g) { if (!seen[g.categoria]) { seen[g.categoria] = 1; out.push(g.categoria); } });
    return out;
  }
  function viewIngredients() {
    var list = S().ingredients, withPrice = list.filter(function (g) { return C.unitCost(g) !== null; }).length;
    return '<div class="page-head"><h1>Ingredientes e preços</h1><p>Informe quanto você paga em cada embalagem. O app calcula sozinho o custo por grama, mililitro ou unidade.</p></div>' +
      '<div class="stack">' +
      '<div class="notice' + (withPrice === list.length ? ' good' : '') + '" id="i-progress">' + progressText(withPrice, list.length) + '</div>' +
      '<div class="row"><div class="search" style="flex:1;min-width:220px"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<label class="sr-only" for="iq">Buscar ingrediente</label><input id="iq" class="input" type="search" placeholder="Buscar ingrediente" value="' + esc(ui.iq) + '" autocomplete="off"></div>' +
      '<button type="button" class="btn primary" data-action="ing-new">+ Novo ingrediente</button></div>' +
      '<div class="chips" role="group" aria-label="Filtrar por categoria">' +
      ['Todas'].concat(ingCats()).map(function (c) { return '<button type="button" class="chip" data-action="icat" data-cat="' + esc(c) + '" aria-pressed="' + (ui.icat === c) + '">' + esc(c) + '</button>'; }).join('') +
      '</div><div id="ilist" class="ing-list">' + ingList() + '</div>' +
      '<div class="card"><h2>Backup dos seus dados</h2><p class="hint">Seus preços ficam salvos só neste aparelho. Exporte um arquivo para guardar uma cópia ou levar para outro aparelho.</p>' +
      (demo ? '<p class="notice warn" style="margin-bottom:12px">Backup e restauração ficam desativados durante o exemplo ilustrativo.</p>' : '') +
      '<div class="row backup-actions"><button type="button" class="btn" data-action="export"' + (demo ? ' disabled' : '') + '>Exportar backup (JSON)</button>' +
      '<button type="button" class="btn" data-action="import"' + (demo ? ' disabled' : '') + '>Importar backup (JSON)</button>' +
      '<button type="button" class="btn danger" data-action="restore"' + (demo ? ' disabled' : '') + '>Restaurar dados padrão</button></div>' +
      '<input type="file" id="importFile" accept="application/json,.json" hidden></div></div>';
  }
  function progressText(n, total) {
    return n === total ? '✓ Todos os ' + total + ' ingredientes têm preço.' : '<b>' + n + ' de ' + total + '</b> ingredientes com preço informado. Os que faltam aparecem como “Informe o preço”.';
  }
  function ingList() {
    var q = norm(ui.iq.trim());
    var list = S().ingredients.filter(function (g) {
      return (ui.icat === 'Todas' || g.categoria === ui.icat) && (!q || norm(g.nome).indexOf(q) >= 0);
    });
    if (!list.length) return '<div class="empty" style="grid-column:1/-1"><strong>Nenhum ingrediente encontrado</strong>Use “+ Novo ingrediente” para cadastrar.</div>';
    return list.map(function (g) {
      return '<div class="ing-row" data-ing="' + esc(g.id) + '"><div class="top"><div><div class="nm">' + esc(g.nome) + '</div><div class="cat">' + esc(g.categoria) + ' · compra em ' + g.unidade + '</div></div>' +
        '<button type="button" class="btn small" data-action="ing-edit" data-id="' + esc(g.id) + '" aria-label="Editar ' + esc(g.nome) + '">Editar</button></div>' +
        '<div class="fields"><div class="field"><label for="p-' + esc(g.id) + '">Tamanho da embalagem</label><div class="input-unit"><input id="p-' + esc(g.id) + '" class="input" inputmode="decimal" data-field="ing-size" data-id="' + esc(g.id) + '" value="' + fmtIn(g.tamanhoEmbalagem) + '"><span class="u">' + g.unidade + '</span></div></div>' +
        '<div class="field"><label for="r-' + esc(g.id) + '">Preço pago</label><div class="input-unit has-pre"><span class="pre">R$</span><input id="r-' + esc(g.id) + '" class="input' + (g.precoCompra == null ? ' miss' : '') + '" inputmode="decimal" data-field="ing-price" data-id="' + esc(g.id) + '" placeholder="Informe o preço" value="' + fmtIn(g.precoCompra) + '"></div></div></div>' +
        '<div class="uc" data-uc="' + esc(g.id) + '">' + ucText(g) + '</div></div>';
    }).join('');
  }
  function ucText(g) {
    var uc = C.unitCost(g);
    return uc === null ? 'Custo por ' + g.unidade + ': <span class="muted">aparece quando você informar o preço</span>'
      : 'Custo por ' + g.unidade + ': <b class="num">' + unitFmt.format(uc) + ' / ' + g.unidade + '</b>';
  }
  function ingForm(g) {
    var edit = !!g; g = g || { nome: '', categoria: 'Outros', unidade: 'g', tamanhoEmbalagem: null, precoCompra: null };
    var cats = ingCats();
    return openDialog('<h2>' + (edit ? 'Editar ingrediente' : 'Novo ingrediente') + '</h2>' +
      '<form id="ingForm" data-id="' + esc(g.id || '') + '" class="stack" novalidate>' +
      '<div class="field"><label for="f-nome">Nome</label><input id="f-nome" class="input" name="nome" required value="' + esc(g.nome) + '" placeholder="Ex.: Leite em pó"></div>' +
      '<div class="field"><label for="f-cat">Categoria</label><input id="f-cat" class="input" name="categoria" list="cats" value="' + esc(g.categoria) + '"><datalist id="cats">' + cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist></div>' +
      '<div class="row" style="align-items:flex-end"><div class="field" style="flex:1;min-width:120px"><label for="f-un">Unidade de compra</label><select id="f-un" class="input" name="unidade">' +
      ['g', 'ml', 'un'].map(function (u) { return '<option' + (g.unidade === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></div>' +
      '<div class="field" style="flex:1;min-width:120px"><label for="f-tam">Tamanho da embalagem</label><input id="f-tam" class="input" name="tam" inputmode="decimal" value="' + fmtIn(g.tamanhoEmbalagem) + '" placeholder="Ex.: 500"></div></div>' +
      '<div class="field"><label for="f-preco">Preço pago (R$)</label><input id="f-preco" class="input" name="preco" inputmode="decimal" value="' + fmtIn(g.precoCompra) + '" placeholder="Informe o preço"><span class="help">Pode deixar em branco e preencher depois.</span></div>' +
      '<p class="notice warn" id="f-err" hidden></p>' +
      '<div class="actions">' + (edit ? '<button type="button" class="btn danger" data-dlg-action="ing-delete">Excluir</button>' : '') +
      '<button type="button" class="btn" data-dlg-action="cancel">Cancelar</button><button type="submit" class="btn primary">Salvar</button></div></form>');
  }
  function priceDialog(id) {
    var g = ingMap()[id]; if (!g) return;
    openDialog('<h2>Preço de ' + esc(g.nome) + '</h2><p class="muted">Veja na etiqueta ou na nota: quanto custou a embalagem e quanto ela traz.</p>' +
      '<form id="priceForm" data-id="' + esc(id) + '" class="stack" novalidate>' +
      '<div class="field"><label for="pf-tam">Tamanho da embalagem (' + g.unidade + ')</label><input id="pf-tam" class="input" inputmode="decimal" value="' + fmtIn(g.tamanhoEmbalagem) + '"></div>' +
      '<div class="field"><label for="pf-preco">Preço pago (R$)</label><input id="pf-preco" class="input" inputmode="decimal" placeholder="Informe o preço" value="' + fmtIn(g.precoCompra) + '"></div>' +
      '<p class="notice warn" id="pf-err" hidden></p>' +
      '<div class="actions"><button type="button" class="btn" data-dlg-action="cancel">Cancelar</button><button type="submit" class="btn primary">Salvar preço</button></div></form>');
    setTimeout(function () { var el = $('#pf-preco'); if (el) el.focus(); }, 30);
  }

  /* ================= 4 + 5 + 6. calculadora ================= */
  function viewCalc() {
    var opts = RECIPES.map(function (r) { return '<option value="' + r.id + '"' + (ui.calcId === r.id ? ' selected' : '') + '>' + esc(r.nome) + '</option>'; }).join('');
    var head = '<div class="page-head"><h1>Calculadora de preço</h1><p>Escolha a receita, confira os custos e teste preços de venda. Tudo é calculado na hora, passo a passo.</p></div>' +
      '<div class="card"><div class="field"><label for="c-sel">Qual receita você quer calcular?</label><select id="c-sel" class="input" data-field="calc-sel"><option value="">Escolha uma receita…</option>' + opts + '</select></div></div>';
    if (!ui.calcId) return head + '<div class="empty"><strong>Comece escolhendo uma receita</strong>Depois é só informar o rendimento e os preços.</div>';
    var r = RECIPE_BY_ID[ui.calcId], rs = rsOf(r.id), st = S().settings;
    var fld = function (label, field, val, unit, pre, help, ph) {
      return '<div class="field"><label for="c-' + field + '">' + label + '</label><div class="input-unit' + (pre ? ' has-pre' : '') + '">' + (pre ? '<span class="pre">' + pre + '</span>' : '') +
        '<input id="c-' + field + '" class="input" inputmode="decimal" data-field="' + field + '" value="' + fmtIn(val) + '" placeholder="' + (ph || '0') + '">' + (unit ? '<span class="u">' + unit + '</span>' : '') + '</div>' + (help ? '<span class="help">' + help + '</span>' : '') + '</div>';
    };
    return head + '<div class="calc-grid" style="margin-top:16px"><div class="stack">' +
      '<div class="card"><h2>Rendimento do lote</h2><p class="hint">' + esc(r.notaRendimento) + '</p>' +
      '<div class="field"><label for="c-rend">Quantos(as) ' + esc(r.unidadeRendimento) + ' o lote rende?</label><input id="c-rend" class="input' + (rs.rendimento ? '' : ' miss') + '" inputmode="decimal" data-field="rend" placeholder="Informe o rendimento" value="' + fmtIn(rs.rendimento) + '"></div>' +
      '<p class="small muted" style="margin-top:8px"><span class="badge review">Sujeita à revisão técnica</span> · <button type="button" class="btn ghost small" data-action="open-recipe" data-id="' + r.id + '">Ver ficha da receita</button></p></div>' +
      '<div class="card"><h2>Ingredientes do lote</h2><p class="hint">Custo proporcional ao que a receita usa.</p><div id="c-ings"></div></div>' +
      '<div class="card"><h2>Embalagem, mão de obra e outros custos</h2><p class="hint">Preencha o que se aplica. O que ficar em branco conta como zero.</p><div class="cost-blocks">' +
      '<div class="block"><h3><span class="ico">1</span>Embalagem por unidade</h3><div class="fields">' + fld('Pote, caixa, etiqueta, colher…', 'emb', rs.emb, 'R$/un', 'R$', 'Some tudo que vai em cada unidade vendida.') + '</div></div>' +
      '<div class="block"><h3><span class="ico">2</span>Mão de obra</h3><div class="fields">' + fld('Tempo de preparo do lote', 'minutos', rs.minutos, 'min', '', 'Do início ao fim, contando o preparo.') +
      fld('Valor da sua hora', 'hora', st.valorHora, 'R$/h', 'R$', 'Vale para todas as receitas.') + '</div></div>' +
      '<div class="block"><h3><span class="ico">3</span>Perdas e quebras</h3><div class="fields">' + fld('Perda sobre ingredientes e embalagem', 'perdas', rs.perdas, '%', '', 'Massa que sobra, item que quebra ou estraga.') + '</div></div>' +
      '<div class="block"><h3><span class="ico">4</span>Custos do lote e taxas</h3><div class="fields">' + fld('Gás, energia e água do lote', 'indiretos', rs.indiretos, 'R$/lote', 'R$', 'Estimativa do que o preparo gasta.') +
      fld('Taxa de pagamento ou entrega', 'taxa', rs.taxa, '% venda', '', 'Cobrada sobre o preço de venda (cartão, app, etc.).') + '</div></div>' +
      '</div></div></div>' +
      '<div class="stack sticky"><div class="card"><h2>Resumo do custo</h2><div id="c-sum"></div></div>' +
      '<div class="card"><h2>Simulador de preço de venda</h2><p class="hint">Mexa no controle ou digite o preço. Veja o lucro, a margem e o markup mudarem.</p>' +
      '<div class="sim-controls"><div class="field"><label for="c-preco">Preço de venda por unidade</label><div class="input-unit has-pre"><span class="pre">R$</span><input id="c-preco" class="input" inputmode="decimal" data-field="preco" placeholder="Digite o preço" value="' + fmtIn(rs.preco) + '"></div></div>' +
      '<div><label class="sr-only" for="c-slider">Ajustar preço de venda</label><input id="c-slider" type="range" min="0" max="50" step="0.05" value="' + (rs.preco || 0) + '" data-field="slider"></div>' +
      '<div class="row" style="align-items:flex-end"><div class="field" style="flex:1;min-width:150px"><label for="c-margem">Quero uma margem de</label><div class="input-unit"><input id="c-margem" class="input" inputmode="decimal" data-field="margem" placeholder="Ex.: 40" value="' + fmtIn(rs.margem) + '"><span class="u">%</span></div></div>' +
      '<button type="button" class="btn" data-action="suggest">Sugerir preço</button></div></div>' +
      '<div id="c-simout" style="margin-top:16px"></div></div>' +
      '<div class="didactic" id="c-didactic"></div></div></div>';
  }

  function calcData() {
    var rs = rsOf(ui.calcId);
    return { rs: rs, res: C.compute(rs, ingMap(), S().settings, rs.preco) };
  }
  function updateCalc() {
    if (!ui.calcId || !$('#c-ings')) return;
    var d = calcData(), res = d.res, rs = d.rs;
    $('#c-ings').innerHTML = calcIngs(res);
    $('#c-sum').innerHTML = calcSummary(res);
    $('#c-simout').innerHTML = simOut(res);
    $('#c-didactic').innerHTML = didactic(res);
    var sl = $('#c-slider');
    if (sl) {
      var base = res.baseUn || 5;
      var mx = Math.max(20, Math.ceil(Math.max(base * 5, (rs.preco || 0) * 1.3) / 5) * 5);
      sl.max = mx; sl.value = rs.preco || 0;
    }
  }
  function calcIngs(res) {
    var html = res.lines.map(function (l) {
      return '<div class="ing-line"><div class="name">' + esc(l.ing.nome) + '<div class="small muted">' + nf(l.qty) + ' ' + l.ing.unidade + '</div></div>' +
        (l.cost === null
          ? '<div class="cost miss"><button type="button" class="btn small" data-action="price" data-id="' + esc(l.ing.id) + '">Informar o preço</button></div>'
          : '<div class="cost num">' + brl(l.cost) + '</div>') + '</div>';
    }).join('');
    var warn = res.missing ? '<p class="notice warn" style="margin-top:12px">' + res.missing + (res.missing > 1 ? ' ingredientes estão sem preço' : ' ingrediente está sem preço') + '. O custo abaixo está incompleto até você informar.</p>' : '';
    return (html || '<div class="empty">Esta receita está sem ingredientes.</div>') +
      '<div class="total-line"><span>Custo de ingredientes do lote</span><span class="num">' + brl(res.ingTotal) + '</span></div>' +
      '<div class="total-line" style="border-top:1px solid var(--line);font-weight:600"><span>Por unidade</span><span class="num">' + (res.ingUn == null ? 'informe o rendimento' : brl(res.ingUn)) + '</span></div>' + warn;
  }
  function calcSummary(res) {
    if (!res.rend) return '<p class="notice warn">Informe o <b>rendimento do lote</b> para ver o custo por unidade. Enquanto isso, o custo do lote é ' + brl(res.baseLote) + '.</p>';
    var rows = [['Ingredientes', res.ingTotal], ['Embalagem', res.embLote], ['Perdas e quebras', res.perdaVal], ['Mão de obra', res.mao], ['Gás, energia e água', res.ind]];
    return (res.partial ? '<p class="notice warn" style="margin-bottom:10px">Custo parcial: faltam preços de ' + res.missing + (res.missing > 1 ? ' ingredientes.' : ' ingrediente.') + '</p>' : '') +
      '<table class="sum-table"><thead><tr><th>Componente</th><th>Lote</th><th>Por unidade</th></tr></thead><tbody>' +
      rows.map(function (x) { return '<tr><th>' + x[0] + '</th><td class="num">' + brl(x[1]) + '</td><td class="num">' + brl(x[1] / res.rend) + '</td></tr>'; }).join('') +
      '</tbody><tfoot><tr><th>Custo total</th><td class="num">' + brl(res.baseLote) + '</td><td class="num">' + brl(res.baseUn) + '</td></tr></tfoot></table>' +
      '<p class="small muted" style="margin-top:8px">' + (res.taxaPct ? 'A taxa de ' + pct(res.taxaPct) + ' incide sobre o preço de venda e entra no simulador abaixo.' : 'Sem taxa de pagamento ou entrega informada.') + '</p>';
  }
  function simOut(res) {
    if (!res.rend) return '<p class="notice warn">Informe o rendimento do lote para simular o preço.</p>';
    if (res.preco === null) return '<p class="notice">Digite um preço, mova o controle ou peça uma sugestão pela margem desejada. O custo total por unidade hoje é <b>' + brl(res.baseUn) + '</b>' + (res.partial ? ' (parcial)' : '') + '.</p>';
    var neg = res.lucroUn < 0;
    return (res.partial ? '<p class="notice warn" style="margin-bottom:10px">Atenção: faltam preços de ingredientes. O lucro real será menor que o mostrado.</p>' : '') +
      '<div class="compare">' +
      '<div class="stat"><span class="l">Custo total por unidade' + (res.taxaPct ? ' (com taxa)' : '') + '</span><strong class="num">' + brl(res.totalUn) + '</strong><small>' + (res.taxaPct ? brl(res.baseUn) + ' + taxa ' + brl(res.taxaUn) : 'ingredientes, embalagem, mão de obra…') + '</small></div>' +
      '<div class="stat price"><span class="l">Preço de venda por unidade</span><strong class="num">' + brl(res.preco) + '</strong><small>o que o cliente paga</small></div>' +
      '<div class="stat ' + (neg ? 'neg' : 'profit') + '"><span class="l">' + (neg ? 'Prejuízo por unidade' : 'Lucro líquido por unidade') + '</span><strong class="num">' + brl(res.lucroUn) + '</strong><small>no lote: ' + brl(res.lucroLote) + '</small></div>' +
      '<div class="stat ' + (neg ? 'neg' : 'profit') + '"><span class="l">Margem de lucro</span><strong class="num">' + pct(res.margem) + '</strong><small>parte do preço que sobra como lucro</small></div>' +
      '<div class="stat" style="grid-column:1/-1"><span class="l">Markup (quanto você colocou em cima do custo)</span><strong class="num">' + pct(res.markup) + ' <span style="font-size:1rem;color:var(--ink-3)">· ' + (res.mult == null ? '—' : numFmt.format(Math.round(res.mult * 100) / 100) + 'x') + '</span></strong><small>sobre o custo de ' + brl(res.baseUn) + ' (sem a taxa)</small></div></div>';
  }
  function didactic(res) {
    var mine = res.preco !== null && res.markup !== null
      ? '<p class="notice good" style="margin-top:10px"><b>No seu cálculo:</b> markup de ' + pct(res.markup) + ' e margem de lucro de ' + pct(res.margem) + '.</p>' : '';
    return '<h3>Margem e markup: qual a diferença?</h3>' +
      '<p>São duas formas de olhar o mesmo preço. Elas parecem iguais, mas não são.</p>' +
      '<div class="bars" aria-hidden="true"><div class="bar-row"><div class="lab"><span>Exemplo: custo R$ 10,00 e venda por R$ 20,00</span></div>' +
      '<div class="bar"><i class="cost" style="width:50%">custo 50%</i><i class="gain" style="width:50%">lucro 50%</i></div></div></div>' +
      '<ul class="obs"><li><b>Markup</b> = quanto você somou ao custo. Dobrou o custo? É <b>100%</b> (ou 2,0x).</li>' +
      '<li><b>Margem de lucro</b> = quanto do preço de venda vira lucro. No mesmo exemplo, metade do preço é lucro: <b>50%</b>, e não 100%.</li></ul>' +
      '<p class="small muted" style="margin-top:8px">Esses números do quadro são só para explicar. Na sua receita, valem os valores acima.</p>' + mine;
  }

  /* ================= 7. lista de compras ================= */
  function viewShopping() {
    var lotes = S().shopping.lotes;
    var picks = RECIPES.map(function (r) {
      var n = lotes[r.id] || 0;
      return '<div class="pick"><div><div class="nm">' + esc(r.nome) + '</div><div class="small muted">' + esc(r.categoriaApp) + '</div></div>' +
        '<div class="stepper"><button type="button" class="iconbtn" data-action="lote-" data-id="' + r.id + '" aria-label="Menos um lote de ' + esc(r.nome) + '"' + (n ? '' : ' disabled') + '>−</button>' +
        '<output aria-label="Lotes de ' + esc(r.nome) + '">' + n + '</output>' +
        '<button type="button" class="iconbtn" data-action="lote+" data-id="' + r.id + '" aria-label="Mais um lote de ' + esc(r.nome) + '">+</button></div></div>';
    }).join('');
    return '<div class="page-head"><h1>Lista de compras</h1><p>Marque as receitas que vai fazer e quantos lotes de cada. A lista soma tudo e diz quantas embalagens comprar.</p></div>' +
      '<div class="shop-grid stack"><div class="card"><h2>O que vai produzir?</h2><p class="hint">Use + e − para escolher os lotes.</p>' + picks + '</div>' +
      '<div class="card" id="shop-out">' + shopOut() + '</div></div>';
  }
  function shopData() {
    return C.shopping(S().shopping.lotes, function (id) { return rsOf(id); }, ingMap());
  }
  function packLabel(i) {
    return i.packs + (i.packs === 1 ? ' embalagem' : ' embalagens') + ' de ' + nf(i.ing.tamanhoEmbalagem) + ' ' + i.ing.unidade;
  }
  function shopOut() {
    var sd = shopData();
    if (!sd.items.length) return '<div class="empty"><strong>Sua lista está vazia</strong>Escolha pelo menos uma receita ao lado.</div>';
    var checked = S().shopping.checked;
    var items = sd.items.slice().sort(function (a, b) { return a.ing.categoria.localeCompare(b.ing.categoria, 'pt-BR') || a.ing.nome.localeCompare(b.ing.nome, 'pt-BR'); });
    var done = items.filter(function (i) { return checked[i.ing.id]; }).length;
    var sell = sd.selling.filter(function (s) { return s.unidades; });
    var sellTxt = sd.selling.length ? '<p class="small muted" style="margin-top:10px">' + (sell.length === sd.selling.length
      ? 'Você vai produzir cerca de <b>' + nf(sell.reduce(function (a, s) { return a + s.unidades; }, 0)) + '</b> unidades/porções no total, o que pede o mesmo número de embalagens de venda.'
      : 'Informe o rendimento de todas as receitas escolhidas para saber quantas embalagens de venda comprar' + (sell.length ? ' (já dá para contar ' + nf(sell.reduce(function (a, s) { return a + s.unidades; }, 0)) + ').' : '.')) + '</p>' : '';
    return '<div class="row between"><h2>Itens para comprar</h2><button type="button" class="btn small" data-action="clear-shop">Limpar lista</button></div>' +
      '<p id="shop-prog" class="small" style="margin:6px 0"><b>' + done + ' de ' + items.length + '</b> comprados</p><div class="progress" aria-hidden="true"><i id="shop-bar" style="width:' + (done / items.length * 100) + '%"></i></div>' +
      '<div style="margin-top:10px">' + items.map(function (i) {
        var id = 'sc-' + i.ing.id;
        return '<div class="shop-item' + (checked[i.ing.id] ? ' done' : '') + '"><input type="checkbox" id="' + esc(id) + '" data-field="check" data-id="' + esc(i.ing.id) + '"' + (checked[i.ing.id] ? ' checked' : '') + '>' +
          '<label for="' + esc(id) + '"><span class="t">' + esc(i.ing.nome) + '</span><span class="s">Precisa de ' + nf(i.total) + ' ' + i.ing.unidade + ' → comprar ' + packLabel(i) + '</span></label>' +
          '<span class="c num">' + (i.cost === null ? '<span class="badge todo">sem preço</span>' : brl(i.cost)) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="total-line"><span>Gasto estimado</span><span class="num">' + brl(sd.spend) + '</span></div>' +
      (sd.noPrice ? '<p class="notice warn" style="margin-top:10px">' + sd.noPrice + (sd.noPrice > 1 ? ' itens estão sem preço' : ' item está sem preço') + ', então o gasto é maior que o mostrado. <button type="button" class="btn ghost small" data-action="tab" data-tab="ingredientes">Informar preços</button></p>' : '') +
      sellTxt + '<div class="row" style="margin-top:14px"><button type="button" class="btn primary" data-action="copy-shop" id="copyBtn">Copiar lista para WhatsApp</button></div>';
  }
  function shopText() {
    var sd = shopData(), checked = S().shopping.checked, lotes = S().shopping.lotes;
    var lines = ['*Lista de compras — Doce Negócio*', '', '*Receitas:*'];
    sd.selling.forEach(function (s) { lines.push('• ' + RECIPE_BY_ID[s.recId].nome + ' × ' + s.lotes + (s.lotes > 1 ? ' lotes' : ' lote')); });
    lines.push('', '*Ingredientes:*');
    sd.items.slice().sort(function (a, b) { return a.ing.nome.localeCompare(b.ing.nome, 'pt-BR'); }).forEach(function (i) {
      lines.push((checked[i.ing.id] ? '✅ ' : '⬜ ') + i.ing.nome + ' — ' + packLabel(i) + ' (precisa de ' + nf(i.total) + ' ' + i.ing.unidade + ')' + (i.cost === null ? '' : ' ≈ ' + brl(i.cost)));
    });
    lines.push('', 'Gasto estimado: ' + brl(sd.spend) + (sd.noPrice ? ' (+ ' + sd.noPrice + ' sem preço)' : ''));
    void lotes;
    return lines.join('\n');
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? resolve() : reject(); } catch (e) { reject(e); } finally { document.body.removeChild(ta); }
    });
  }

  /* ================= backup ================= */
  function exportBackup() {
    var blob = new Blob([JSON.stringify({ app: 'doce-negocio', version: 1, exportedAt: new Date().toISOString(), state: real }, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'doce-negocio-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('Backup salvo no seu aparelho.');
  }
  function importBackup(file) {
    var fr = new FileReader();
    fr.onload = function () {
      var s = null;
      try { var j = JSON.parse(fr.result); s = sanitize(j && j.state ? j.state : j); } catch (e) { s = null; }
      if (!s) { toast('Esse arquivo não parece um backup do Doce Negócio.'); return; }
      confirmBox('Importar este backup vai substituir os preços e receitas que estão salvos agora. Continuar?', 'Importar').then(function (ok) {
        if (!ok) return;
        real = s; save(); render(); toast('Backup importado com sucesso.');
      });
    };
    fr.onerror = function () { toast('Não consegui ler o arquivo.'); };
    fr.readAsText(file);
  }

  /* ================= ações (cliques) ================= */
  function addToShop(id) {
    var l = S().shopping.lotes;
    l[id] = Math.max(1, l[id] || 0); save();
    toast('Receita na lista de compras. Veja na aba Compras.');
  }
  var actions = {
    tab: function (b) {
      ui.recipeId = null;
      if (demo && b.dataset.tab === 'calc' && !ui.calcId) ui.calcId = DEMO_RECIPE;
      go(b.dataset.tab);
    },
    'demo-on': function () { setDemo(true); },
    'demo-off': function () { setDemo(false); },
    rcat: function (b) { ui.cat = b.dataset.cat; render(); },
    icat: function (b) { ui.icat = b.dataset.cat; render(); },
    'open-recipe': function (b) { go('receitas', { recipeId: b.dataset.id }); },
    'back-recipes': function () { ui.recipeId = null; render(true); },
    'to-calc': function (b) { go('calc', { calcId: b.dataset.id, recipeId: null }); },
    'to-shop': function (b) { addToShop(b.dataset.id); },
    'add-line': function () {
      var id = $('#d-add').value, rs = rsOf(ui.recipeId);
      if (!id || rs.ingredientes.some(function (x) { return x.ingredienteId === id; })) return;
      rs.ingredientes.push({ ingredienteId: id, quantidade: 0 }); save(); render();
      toast('Incluído. Agora informe a quantidade.');
    },
    'rm-line': function (b) { rsOf(ui.recipeId).ingredientes.splice(+b.dataset.idx, 1); save(); render(); },
    'reset-recipe': function () {
      confirmBox('Voltar aos ingredientes e quantidades originais da curadoria? Suas alterações nesta lista serão perdidas.', 'Voltar ao original').then(function (ok) {
        if (!ok) return;
        rsOf(ui.recipeId).ingredientes = defaultRS(RECIPE_BY_ID[ui.recipeId]).ingredientes; save(); render();
      });
    },
    price: function (b) { priceDialog(b.dataset.id); },
    'ing-new': function () { ingForm(null); },
    'ing-edit': function (b) { ingForm(ingMap()[b.dataset.id]); },
    export: exportBackup,
    import: function () { $('#importFile').click(); },
    restore: function () {
      confirmBox('Restaurar os dados padrão apaga seus preços, ingredientes novos, rendimentos e listas salvos. Isso não pode ser desfeito. Dica: exporte um backup antes.', 'Restaurar', true).then(function (ok) {
        if (!ok) return; real = defaultState(); save(); render(); toast('Dados padrão restaurados.');
      });
    },
    suggest: function () {
      var d = calcData();
      if (!d.res.rend) { toast('Informe primeiro o rendimento do lote.'); return; }
      if (d.rs.margem == null) { toast('Digite a margem que você quer, por exemplo 40.'); $('#c-margem').focus(); return; }
      var p = C.suggestPrice(d.res.baseUn, d.rs.margem, d.res.taxaPct);
      if (p === null) { toast('Essa margem não é possível junto com a taxa. Tente um número menor.'); return; }
      d.rs.preco = Math.ceil(p * 100 - 1e-9) / 100; save();
      $('#c-preco').value = fmtIn(d.rs.preco); updateCalc();
    },
    'lote+': function (b) { var l = S().shopping.lotes; l[b.dataset.id] = Math.min(99, (l[b.dataset.id] || 0) + 1); save(); render(); },
    'lote-': function (b) { var l = S().shopping.lotes; l[b.dataset.id] = (l[b.dataset.id] || 0) - 1; if (l[b.dataset.id] <= 0) delete l[b.dataset.id]; save(); render(); },
    'clear-shop': function () { S().shopping.lotes = {}; S().shopping.checked = {}; save(); render(); },
    'copy-shop': function (b) {
      copyText(shopText()).then(function () {
        b.textContent = '✓ Copiado! Cole no WhatsApp'; b.classList.add('sage'); b.classList.remove('primary');
        setTimeout(function () { b.textContent = 'Copiar lista para WhatsApp'; b.classList.add('primary'); b.classList.remove('sage'); }, 2500);
        toast('Lista copiada.');
      }, function () { toast('Não consegui copiar. Tente de novo.'); });
    }
  };

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-action]');
    if (b && actions[b.dataset.action]) { actions[b.dataset.action](b, e); return; }
    var d = e.target.closest('[data-dlg-action]');
    if (!d) return;
    if (d.dataset.dlgAction === 'cancel') closeDialog();
    if (d.dataset.dlgAction === 'ing-delete') {
      var id = $('#ingForm').dataset.id, g = ingMap()[id];
      var usedIn = RECIPES.filter(function (r) { return rsOf(r.id).ingredientes.some(function (x) { return x.ingredienteId === id; }); });
      confirmBox('Excluir “' + g.nome + '”?' + (usedIn.length ? ' Ele também será retirado de: ' + usedIn.map(function (r) { return r.nome; }).join(', ') + '.' : ''), 'Excluir', true).then(function (ok) {
        if (!ok) return;
        var s = S();
        s.ingredients = s.ingredients.filter(function (x) { return x.id !== id; });
        Object.keys(s.recipes).forEach(function (k) { s.recipes[k].ingredientes = s.recipes[k].ingredientes.filter(function (x) { return x.ingredienteId !== id; }); });
        delete s.shopping.checked[id]; save(); render(); toast('Ingrediente excluído.');
      });
    }
  });

  /* ---------- campos ---------- */
  function setRS(field, val) {
    var rs = rsOf(ui.calcId);
    var key = { rend: 'rendimento', emb: 'emb', minutos: 'minutos', perdas: 'perdas', indiretos: 'indiretos', taxa: 'taxa', preco: 'preco', margem: 'margem' }[field];
    if (field === 'hora') S().settings.valorHora = val; else rs[key] = val;
    save();
  }
  document.addEventListener('input', function (e) {
    var t = e.target, f = t.dataset && t.dataset.field;
    if (t.id === 'rq') { ui.q = t.value; $('#rlist').innerHTML = catalogList(); return; }
    if (t.id === 'iq') { ui.iq = t.value; $('#ilist').innerHTML = ingList(); return; }
    if (!f) return;
    if (f === 'slider') {
      var p = round2(parseFloat(t.value) || 0);
      rsOf(ui.calcId).preco = p > 0 ? p : null; save();
      $('#c-preco').value = p > 0 ? fmtIn(p) : ''; updateCalc(); return;
    }
    if (['rend', 'emb', 'minutos', 'perdas', 'indiretos', 'taxa', 'preco', 'margem', 'hora'].indexOf(f) >= 0) {
      var v = parseNum(t.value);
      if (f === 'perdas' && v != null) v = Math.min(v, 100);
      setRS(f, v);
      if (f === 'rend') t.classList.toggle('miss', !v);
      updateCalc();
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target, f = t.dataset && t.dataset.field;
    if (t.id === 'importFile') { if (t.files[0]) importBackup(t.files[0]); t.value = ''; return; }
    if (!f) return;
    if (f === 'calc-sel') { ui.calcId = t.value || null; render(); return; }
    if (f === 'd-rend') {
      var v = parseNum(t.value); rsOf(ui.recipeId).rendimento = v && v > 0 ? v : null; save();
      t.classList.toggle('miss', !(v && v > 0)); return;
    }
    if (f === 'line-qty') {
      var q = parseNum(t.value); var line = rsOf(ui.recipeId).ingredientes[+t.dataset.idx];
      line.quantidade = q == null ? 0 : q; save(); refreshDetailCosts(); return;
    }
    if (f === 'ing-size' || f === 'ing-price') {
      var g = ingMap()[t.dataset.id], n = parseNum(t.value);
      if (f === 'ing-size') {
        if (!n || n <= 0) { t.value = fmtIn(g.tamanhoEmbalagem); toast('O tamanho da embalagem precisa ser maior que zero.'); return; }
        g.tamanhoEmbalagem = n;
      } else {
        g.precoCompra = n; t.classList.toggle('miss', n == null);
      }
      save();
      var uc = $('[data-uc="' + t.dataset.id + '"]'); if (uc) uc.innerHTML = ucText(g);
      var pr = $('#i-progress');
      if (pr) { var all = S().ingredients, k = all.filter(function (x) { return C.unitCost(x) !== null; }).length; pr.innerHTML = progressText(k, all.length); pr.classList.toggle('good', k === all.length); }
      return;
    }
    if (f === 'check') {
      var ck = S().shopping.checked; if (t.checked) ck[t.dataset.id] = true; else delete ck[t.dataset.id];
      save(); t.closest('.shop-item').classList.toggle('done', t.checked);
      var all2 = $('#shop-out').querySelectorAll('[data-field="check"]'), dn = $('#shop-out').querySelectorAll('[data-field="check"]:checked').length;
      $('#shop-prog').innerHTML = '<b>' + dn + ' de ' + all2.length + '</b> comprados';
      $('#shop-bar').style.width = (dn / all2.length * 100) + '%';
    }
  });
  /* normaliza o texto do campo ao sair (ex.: "12.5" → "12,5") */
  document.addEventListener('focusout', function (e) {
    var t = e.target;
    if (!t.matches || !t.matches('input[inputmode="decimal"]')) return;
    var n = parseNum(t.value);
    if (t.value.trim() !== '' && n != null) t.value = fmtIn(n);
  });

  /* ---------- formulários em diálogo ---------- */
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (form.id === 'ingForm') {
      e.preventDefault();
      var el = form.elements, nome = el.nome.value.trim(), tam = parseNum(el.tam.value), preco = parseNum(el.preco.value);
      var err = $('#f-err'), bad = !nome ? 'Escreva o nome do ingrediente.' : (!tam || tam <= 0) ? 'Informe o tamanho da embalagem (maior que zero).' : (el.preco.value.trim() && preco == null) ? 'O preço precisa ser um número, por exemplo 12,90.' : '';
      if (bad) { err.textContent = bad; err.hidden = false; return; }
      var id = form.dataset.id, s = S();
      var data = { nome: nome, categoria: el.categoria.value.trim() || 'Outros', unidade: el.unidade.value, tamanhoEmbalagem: tam, precoCompra: preco };
      if (id) Object.assign(ingMap()[id], data);
      else s.ingredients.push(Object.assign({ id: 'ing_u_' + Date.now().toString(36) }, data));
      save(); closeDialog(); render(); toast(id ? 'Ingrediente atualizado.' : 'Ingrediente cadastrado.');
    }
    if (form.id === 'priceForm') {
      e.preventDefault();
      var tam2 = parseNum($('#pf-tam').value), pr2 = parseNum($('#pf-preco').value), er = $('#pf-err');
      if (!tam2 || tam2 <= 0) { er.textContent = 'Informe o tamanho da embalagem (maior que zero).'; er.hidden = false; return; }
      if (pr2 == null) { er.textContent = 'Informe o preço, por exemplo 12,90.'; er.hidden = false; return; }
      var g2 = ingMap()[form.dataset.id]; g2.tamanhoEmbalagem = tam2; g2.precoCompra = pr2;
      save(); closeDialog();
      if (ui.tab === 'calc') updateCalc(); else render();
      toast('Preço salvo.');
    }
  });

  /* ================= início ================= */
  render();
})();
