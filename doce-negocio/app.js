/* Doce Negócio — interface e estado. Dados: data.js · cálculos: calc.js */
(function () {
  'use strict';

  var D = window.DOCE_DATA;
  var C = window.Calc;
  var KEY = 'doceNegocio.v1'; // mesma chave da v1 para não perder os dados já salvos
  var STATE_V = 3; // v3 mantém o mesmo formato da v2 (aceita backups v1, v2 e v3)
  var CATS_APP = ['No Pote', 'Na Travessa', 'Unidade/Caixa', 'Datas Especiais'];
  var CATS = ['Todos'].concat(CATS_APP);
  var RECIPES = D.recipesProf0005;
  var RECIPE_BY_ID = {};
  RECIPES.forEach(function (r) { RECIPE_BY_ID[r.id] = r; });
  var BASE_ING_BY_ID = {};
  D.baseIngredients.forEach(function (g) { BASE_ING_BY_ID[g.id] = g; });

  /* Ingredientes e quantidades padrão da v1 (antes da revisão v2), para migrar backups antigos. */
  var V1_SIG = {
    rec_32: 'ing_chocolate_po_50:80|ing_amido_milho:30|ing_chocolate_ao_leite:90|ing_chocolate_branco:250|ing_creme_leite:100',
    rec_39: 'ing_leite_condensado:800|ing_creme_leite:400|ing_gelatina_sem_sabor:12|ing_acucar_refinado:158|ing_agua:275',
    rec_31: 'ing_acucar_refinado:190|ing_agua:180',
    rec_34: 'ing_biscoito_maizena:400|ing_manteiga:40|ing_agua:105|ing_leite_condensado:790|ing_creme_leite:400',
    rec_35: 'ing_leite_condensado:395|ing_creme_leite:400|ing_gelatina_sem_sabor:18|ing_essencia_baunilha:13|ing_chocolate_meio_amargo:50|ing_chocolate_ao_leite:100',
    rec_27: 'ing_leite_condensado:395|ing_creme_leite:30|ing_manteiga:27|ing_chocolate_po_50:14|ing_biscoito_maizena:100',
    rec_41: 'ing_acucar_refinado:250|ing_farinha_trigo:240|ing_fermento_quimico:10|ing_leite_condensado:395|ing_leite_integral:450|ing_coco_ralado:100',
    rec_42: 'ing_acucar_mascavo:150|ing_mel:150|ing_leite_integral:240|ing_margarina:50|ing_cacau_po:20|ing_farinha_trigo:240|ing_fermento_quimico:30|ing_especiarias_pao_mel:5|ing_canela:2',
    rec_13: 'ing_manteiga:100|ing_acucar_refinado:90|ing_farinha_trigo:140|ing_amido_milho:300|ing_doce_leite:200|ing_cobertura_fracionada:300|ing_cobertura_branca:30',
    rec_19: 'ing_farinha_trigo:140|ing_amido_milho:150|ing_acucar_refinado:90|ing_manteiga:150|ing_goiabada:200|ing_agua:30',
    rec_01: 'ing_farinha_trigo:205|ing_acucar_refinado:135|ing_ovo:1|ing_fermento_quimico:8|ing_manteiga:70',
    rec_12: 'ing_ovo:1|ing_manteiga:100|ing_acucar_refinado:90|ing_fermento_quimico:4.5|ing_farinha_trigo:205|ing_amido_milho:85',
    rec_36: 'ing_nozes:500|ing_ovo:12|ing_acucar_refinado:807|ing_farinha_rosca:38|ing_agua:240|ing_leite_coco:200',
    rec_43: 'ing_farinha_trigo:475|ing_fermento_biologico:10|ing_agua:215|ing_acucar_refinado:102|ing_ovo:6|ing_melhorador_farinha:6|ing_manteiga:100|ing_mel:12'
  };

  /* ================= utilitários ================= */
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var isNum = function (v) { return typeof v === 'number' && isFinite(v); };
  var brlFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var brl = function (n) { return !isNum(n) ? '—' : brlFmt.format(n); };
  var unitFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 });
  var numFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
  var nf = function (n) { return isNum(n) ? numFmt.format(n) : '—'; };
  var pct = function (n) { return !isNum(n) ? '—' : numFmt.format(Math.round(n * 10) / 10) + '%'; };
  var norm = function (s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
  /* campos: número em pt-BR ("1.234", "12,5") e dinheiro ("1.234,50"); o estado guarda sempre o float exato */
  var fmtIn = function (n) { return isNum(n) ? C.formatBR(n, 0, 6) : ''; };
  var fmtMoney = function (n) { return isNum(n) ? C.formatBR(n, 2, 4) : ''; };
  var parseNum = C.parseNum;
  var round2 = function (n) { return Math.round(n * 100) / 100; };
  var uLabel = function (u) { return u === 'l' ? 'L' : (u || ''); };
  var plural = function (n, um, varios) { return n + ' ' + (n === 1 ? um : varios); };
  var newId = function (p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  var str = function (v, max) { return typeof v === 'string' ? v.slice(0, max || 200) : ''; };

  /* ================= estado ================= */
  var NUM_KEYS = ['rendimento', 'emb', 'minutos', 'perdas', 'indiretos', 'taxa', 'preco', 'margem'];
  function blankRS() {
    return { rendimento: null, ingredientes: [], emb: null, embDesc: '', minutos: null, perdas: null, indiretos: null, taxa: null, preco: null, margem: null };
  }
  function defaultLines(r) {
    return r.ingredientes.map(function (i) { return { ingredienteId: i.ingredienteId, quantidade: isNum(i.quantidade) ? i.quantidade : null, unidade: i.unidade }; });
  }
  function defaultRS(r) {
    var o = blankRS();
    o.rendimento = isNum(r.rendimentoVerificado) && r.rendimentoVerificado > 0 ? r.rendimentoVerificado : null;
    o.ingredientes = defaultLines(r);
    return o;
  }
  function defaultState() {
    var recipes = {};
    RECIPES.forEach(function (r) { recipes[r.id] = defaultRS(r); });
    return { v: STATE_V, settings: { valorHora: null }, ingredients: clone(D.baseIngredients), recipes: recipes, own: [], shopping: { lotes: {}, checked: {}, checkedEmb: {} } };
  }
  function sigOf(lines) { return lines.map(function (x) { return x.ingredienteId + ':' + x.quantidade; }).join('|'); }

  /** Valida e completa um estado (v1, v2 ou v3) vindo do localStorage ou de um backup. Retorna null se inválido. */
  function sanitize(s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.ingredients) || !s.recipes || typeof s.recipes !== 'object') return null;
    var isV1 = !(isNum(s.v) && s.v >= 2); // v2 e v3 têm o mesmo formato; só a v1 passa pela migração
    var base = defaultState();
    var ings = [], ids = {};
    for (var i = 0; i < s.ingredients.length; i++) {
      var g = s.ingredients[i];
      if (!g || typeof g.id !== 'string' || typeof g.nome !== 'string') return null;
      if (ids[g.id]) continue;
      ids[g.id] = g;
      ings.push({
        id: g.id, nome: g.nome.slice(0, 120), categoria: typeof g.categoria === 'string' && g.categoria ? g.categoria.slice(0, 60) : 'Outros',
        unidade: ['g', 'ml', 'un'].indexOf(g.unidade) >= 0 ? g.unidade : 'g',
        tamanhoEmbalagem: isNum(g.tamanhoEmbalagem) && g.tamanhoEmbalagem > 0 ? g.tamanhoEmbalagem : 1,
        precoCompra: isNum(g.precoCompra) && g.precoCompra >= 0 ? g.precoCompra : null
      });
    }
    var byId = {}; ings.forEach(function (x) { byId[x.id] = x; });

    var own = [];
    (Array.isArray(s.own) ? s.own : []).forEach(function (o) {
      if (!o || typeof o.id !== 'string' || !/^own_/.test(o.id) || typeof o.nome !== 'string') return;
      if (own.some(function (x) { return x.id === o.id; })) return;
      own.push({
        id: o.id, nome: o.nome.slice(0, 120) || 'Receita sem nome',
        categoriaApp: CATS_APP.indexOf(o.categoriaApp) >= 0 ? o.categoriaApp : 'Unidade/Caixa',
        unidadeRendimento: str(o.unidadeRendimento, 40) || 'unidades',
        modoPreparo: Array.isArray(o.modoPreparo) ? o.modoPreparo.filter(function (p) { return typeof p === 'string' && p.trim(); }).map(function (p) { return p.slice(0, 600); }) : [],
        observacoes: str(o.observacoes, 2000),
        origem: str(o.origem, 60)
      });
    });

    function cleanRS(rs, rec) {
      var o = blankRS();
      NUM_KEYS.forEach(function (k) { o[k] = isNum(rs[k]) && rs[k] >= 0 ? rs[k] : null; });
      if (o.perdas != null) o.perdas = C.clampPct(o.perdas);
      if (o.taxa != null) o.taxa = C.clampPct(o.taxa);
      if (o.rendimento === 0) o.rendimento = null;
      o.embDesc = str(rs.embDesc, 80);
      var seen = {};
      o.ingredientes = (Array.isArray(rs.ingredientes) ? rs.ingredientes : []).filter(function (x) {
        if (!x || typeof x.ingredienteId !== 'string' || seen[x.ingredienteId]) return false;
        seen[x.ingredienteId] = 1; return true;
      }).map(function (x) {
        var ing = byId[x.ingredienteId];
        var origLine = rec ? rec.ingredientes.filter(function (y) { return y.ingredienteId === x.ingredienteId; })[0] : null;
        var unidade = isV1 ? (ing ? ing.unidade : (origLine ? origLine.unidade : 'g')) : (C.normUnit(x.unidade) || (ing ? ing.unidade : (origLine ? origLine.unidade : 'g')));
        var line = { ingredienteId: x.ingredienteId, quantidade: isNum(x.quantidade) && x.quantidade > 0 ? x.quantidade : null, unidade: unidade };
        if (typeof x.nomeRef === 'string' && x.nomeRef) line.nomeRef = x.nomeRef.slice(0, 120);
        return line;
      });
      if (rs.revisaoV2 === true) o.revisaoV2 = true;
      return o;
    }

    var recipes = base.recipes;
    RECIPES.forEach(function (r) {
      var rs = s.recipes[r.id];
      if (!rs || typeof rs !== 'object' || !Array.isArray(rs.ingredientes)) return;
      var o = cleanRS(rs, r);
      if (isV1) {
        // v1 → v2: se a lista era a padrão da v1, carrega a ficha revisada; se a usuária mudou, mantém e avisa.
        var oldSig = sigOf(rs.ingredientes.filter(function (x) { return x && typeof x.ingredienteId === 'string'; }));
        if (oldSig === V1_SIG[r.id]) o.ingredientes = defaultLines(r);
        else o.revisaoV2 = true;
        if (o.rendimento == null && isNum(r.rendimentoVerificado)) o.rendimento = r.rendimentoVerificado;
      }
      recipes[r.id] = o;
    });
    own.forEach(function (m) {
      var rs = s.recipes[m.id];
      recipes[m.id] = rs && typeof rs === 'object' ? cleanRS(rs, null) : blankRS();
    });

    var validRec = function (k) { return !!RECIPE_BY_ID[k] || own.some(function (m) { return m.id === k; }); };
    var sh = s.shopping && typeof s.shopping === 'object' ? s.shopping : {};
    var lotes = {}, checked = {}, checkedEmb = {};
    Object.keys(sh.lotes || {}).forEach(function (k) { if (validRec(k) && isNum(sh.lotes[k]) && sh.lotes[k] >= 1) lotes[k] = Math.min(99, Math.floor(sh.lotes[k])); });
    Object.keys(sh.checked || {}).forEach(function (k) { if (byId[k] && sh.checked[k] === true) checked[k] = true; });
    Object.keys(sh.checkedEmb || {}).forEach(function (k) { if (validRec(k) && sh.checkedEmb[k] === true) checkedEmb[k] = true; });
    var vh = s.settings && isNum(s.settings.valorHora) && s.settings.valorHora >= 0 ? s.settings.valorHora : null;
    return { v: STATE_V, settings: { valorHora: vh }, ingredients: ings, recipes: recipes, own: own, shopping: { lotes: lotes, checked: checked, checkedEmb: checkedEmb } };
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var s = sanitize(JSON.parse(raw)); if (s) return s; }
    } catch (e) { /* ignora e começa do zero */ }
    return defaultState();
  }

  var real = load();
  var demo = null; // estado fictício, só em memória — nunca vai para o localStorage
  var S = function () { return demo || real; };
  function save() {
    if (demo) return;
    try { localStorage.setItem(KEY, JSON.stringify(real)); }
    catch (e) { toast('Não consegui salvar neste aparelho. Exporte um backup.'); }
  }
  var ingMap = function () { var m = {}; S().ingredients.forEach(function (g) { m[g.id] = g; }); return m; };
  var ui = { tab: 'receitas', recipeId: null, calcId: null, editId: null, draft: null, cat: 'Todos', q: '', icat: 'Todas', iq: '', focus: null };

  /* ---------- receitas (fichas-base do catálogo + próprias) ---------- */
  var isOwn = function (id) { return /^own_/.test(String(id)); };
  function ownById(id) { return S().own.filter(function (o) { return o.id === id; })[0] || null; }
  function meta(id) { return RECIPE_BY_ID[id] || ownById(id); }
  function allRecipes() { return S().own.concat(RECIPES); }
  function rsOf(id) {
    var s = S();
    if (!s.recipes[id] && RECIPE_BY_ID[id]) s.recipes[id] = defaultRS(RECIPE_BY_ID[id]);
    if (!s.recipes[id] && ownById(id)) s.recipes[id] = blankRS();
    return s.recipes[id] || null;
  }
  function computeOf(id) { var rs = rsOf(id); return C.compute(rs, ingMap(), S().settings, rs.preco); }
  function lineName(l) {
    if (l.ing) return l.ing.nome;
    var it = l.item || l;
    return it.nomeRef || (BASE_ING_BY_ID[it.ingredienteId] && BASE_ING_BY_ID[it.ingredienteId].nome) || 'ingrediente sem cadastro';
  }
  function originBadge(id) {
    return isOwn(id) ? '<span class="badge own">Receita própria</span>' : '<span class="badge prof">Ficha-base editável</span>';
  }

  /* ---------- modo exemplo (valores fictícios, só em memória) ---------- */
  var DEMO_PRICES = {
    ing_farinha_trigo: 5.5, ing_acucar_refinado: 4.8, ing_acucar_mascavo: 6.9, ing_amido_milho: 6.5,
    ing_fermento_quimico: 5, ing_fermento_biologico: 3.5, ing_farinha_rosca: 5, ing_melhorador_farinha: 8,
    ing_manteiga: 14, ing_margarina: 7.5, ing_leite_condensado: 7, ing_creme_leite: 3.8, ing_leite_integral: 5.2,
    ing_leite_coco: 4.5, ing_ovo: 14, ing_chocolate_po_50: 8, ing_cacau_po: 12, ing_chocolate_ao_leite: 38,
    ing_chocolate_meio_amargo: 42, ing_chocolate_branco: 40, ing_cobertura_fracionada: 30, ing_cobertura_branca: 20,
    ing_biscoito_maizena: 5, ing_doce_leite: 12, ing_goiabada: 8, ing_coco_ralado: 4, ing_nozes: 40,
    ing_gelatina_sem_sabor: 3, ing_essencia_baunilha: 6, ing_mel: 14, ing_especiarias_pao_mel: 7, ing_canela: 5, ing_agua: 1.5,
    ing_sal: 3, ing_acucar_confeiteiro: 9, ing_achocolatado: 8, ing_gotas_chocolate: 45, ing_biscoito_calipso: 6,
    ing_limao: 0.5, ing_maracuja: 2, ing_suco_maracuja: 12, ing_suco_laranja: 9, ing_essencia_panetone: 6,
    ing_oleo: 8, ing_azeite: 30
  };
  var DEMO_RECIPE = RECIPE_BY_ID.rec_13 ? 'rec_13' : RECIPES[0].id;
  function buildDemo() {
    var d = defaultState(); // objetos novos: nada é compartilhado com os dados reais
    d.ingredients.forEach(function (g) { g.precoCompra = DEMO_PRICES[g.id] != null ? DEMO_PRICES[g.id] : 8; });
    d.settings.valorHora = 15;
    RECIPES.forEach(function (r) {
      var o = d.recipes[r.id];
      if (o.rendimento == null) o.rendimento = r.unidadeRendimento === 'potes' ? 8 : 10;
      o.emb = 1.5; o.embDesc = 'Embalagem fictícia do exemplo'; o.minutos = 90; o.perdas = 5; o.indiretos = 4; o.taxa = 3;
    });
    if (d.recipes[DEMO_RECIPE] && d.recipes[DEMO_RECIPE].preco == null) d.recipes[DEMO_RECIPE].preco = 12;
    return d;
  }
  function setDemo(on) {
    demo = on ? buildDemo() : null;
    document.body.classList.toggle('demo', !!on);
    ui.recipeId = null; ui.calcId = null; ui.editId = null; ui.draft = null;
    if (on && ui.tab === 'calc') ui.calcId = DEMO_RECIPE;
    closeDialog();
    render(true);
    toast(on ? 'Exemplo ligado. Nada disso é salvo nos seus dados.' : 'Exemplo desligado. Seus dados reais voltaram.');
  }

  /* ================= feedback ================= */
  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3200);
  }
  function openDialog(html) {
    var d = $('#dlg');
    d.innerHTML = '<div class="dlg">' + html + '</div>';
    if (!d.open) d.showModal();
    return d;
  }
  function closeDialog() { var d = $('#dlg'); if (d && d.open) d.close(); }
  /** Caixa de confirmação. items (opcional): lista de textos exibida abaixo da mensagem. */
  function confirmBox(msg, okLabel, danger, items, after) {
    return new Promise(function (resolve) {
      var d = openDialog('<h2>Confirmar</h2><p>' + esc(msg) + '</p>' +
        (items && items.length ? '<ul class="obs">' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
        (after ? '<p class="small muted">' + esc(after) + '</p>' : '') +
        '<div class="actions"><button type="button" class="btn" data-dlg="no">Cancelar</button>' +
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
    if (ui.recipeId && !meta(ui.recipeId)) ui.recipeId = null;
    if (ui.calcId && !meta(ui.calcId)) ui.calcId = null;
    if (ui.editId && ui.editId !== 'new' && !ownById(ui.editId)) { ui.editId = null; ui.draft = null; }
    $('#topnav').innerHTML = navHtml();
    $('#tabbar').innerHTML = navHtml();
    var v = ui.tab === 'receitas' ? (ui.editId ? viewEditor() : ui.recipeId ? viewDetail() : viewCatalog())
      : ui.tab === 'calc' ? viewCalc()
      : ui.tab === 'ingredientes' ? viewIngredients()
      : viewShopping();
    $('#app').innerHTML = v;
    if (ui.tab === 'calc') updateCalc();
    if (scrollTop) window.scrollTo(0, 0);
    if (ui.focus) {
      var el = document.getElementById(ui.focus); ui.focus = null;
      if (el) { el.focus(); if (el.scrollIntoView) el.scrollIntoView({ block: 'center' }); }
    }
  }
  function go(tab, extra) {
    ui.tab = tab;
    if (extra) Object.keys(extra).forEach(function (k) { ui[k] = extra[k]; });
    render(true);
  }
  /** Re-renderiza um trecho sem perder o campo em foco. */
  function keepFocus(fn) {
    var a = document.activeElement, id = a && a.id;
    fn();
    if (id) { var el = document.getElementById(id); if (el && el !== document.activeElement) el.focus(); }
  }

  /* ================= pendências (cálculo parcial) ================= */
  function issueText(is) {
    switch (is.type) {
      case 'empty': return 'A receita ainda não tem ingredientes.';
      case 'no-rend': return 'Rendimento do lote não informado.';
      case 'missing-ing': return 'Ingrediente excluído: “' + lineName(is.line) + '”. Remova ou substitua.';
      case 'bad-qty': return 'Quantidade de “' + lineName(is.line) + '” não informada ou inválida.';
      case 'bad-unit': return 'Unidade incompatível em “' + lineName(is.line) + '”: a receita usa ' + uLabel(is.line.unit) + ', mas o ingrediente é comprado em ' + uLabel(is.line.ing.unidade) + '.';
      case 'no-price': return '“' + lineName(is.line) + '” está sem preço ou com embalagem inválida.';
    }
    return 'Dado incompleto.';
  }
  function issueAction(is, rid, where) {
    var fix = function (label, focus) {
      return ' <button type="button" class="btn ghost small" data-action="fix" data-id="' + esc(rid) + '" data-focus="' + esc(focus) + '">' + label + '</button>';
    };
    switch (is.type) {
      case 'no-price': return ' <button type="button" class="btn ghost small" data-action="price" data-id="' + esc(is.ingredienteId) + '">Informar o preço</button>';
      case 'no-rend': return fix('Informar rendimento', where === 'calc' ? 'c-rend' : 'd-rend');
      case 'empty': return fix('Incluir ingredientes', 'd-add');
      case 'missing-ing': return fix('Remover ou substituir', 'sub' + is.idx);
      case 'bad-qty': return fix('Informar quantidade', 'q' + is.idx);
      case 'bad-unit': return fix('Corrigir unidade', 'u' + is.idx);
    }
    return '';
  }
  function partialBox(res, rid, where) {
    if (!res.partial) return '';
    return '<div class="notice warn partial-box"><p><span class="badge partial">Cálculo parcial</span> ' +
      '<b>Preço sugerido, resultado estimado e margem ficam bloqueados até você completar:</b></p><ul class="issues">' +
      res.issues.map(function (is) { return '<li>' + esc(issueText(is)) + issueAction(is, rid, where) + '</li>'; }).join('') + '</ul></div>';
  }
  function statusBadge(res) {
    return res.partial
      ? '<span class="badge partial">Cálculo parcial · ' + plural(res.issues.length, 'pendência', 'pendências') + '</span>'
      : '<span class="badge ok">✓ Dados completos</span>';
  }

  /* ================= 1. catálogo ================= */
  function viewCatalog() {
    return '<div class="page-head"><h1>Receitas</h1><p>Escolha uma receita para ver a ficha, informar o rendimento e calcular o preço. Você também pode cadastrar suas próprias receitas.</p></div>' +
      '<div class="stack">' +
      '<div class="row"><div class="search" style="flex:1;min-width:220px"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<label class="sr-only" for="rq">Buscar receita ou ingrediente</label>' +
      '<input id="rq" class="input" type="search" placeholder="Buscar por nome ou ingrediente" value="' + esc(ui.q) + '" autocomplete="off"></div>' +
      '<button type="button" class="btn primary" data-action="rec-new">+ Nova receita</button></div>' +
      '<div class="chips" role="group" aria-label="Filtrar por categoria">' +
      CATS.map(function (c) { return '<button type="button" class="chip" data-action="rcat" data-cat="' + esc(c) + '" aria-pressed="' + (ui.cat === c) + '">' + esc(c) + '</button>'; }).join('') +
      '</div><div id="rlist" class="grid recipes">' + catalogList() + '</div></div>';
  }
  function catalogList() {
    var q = norm(ui.q.trim()), map = ingMap();
    var list = allRecipes().filter(function (r) {
      if (ui.cat !== 'Todos' && r.categoriaApp !== ui.cat) return false;
      if (!q) return true;
      if (norm(r.nome).indexOf(q) >= 0) return true;
      return (rsOf(r.id).ingredientes || []).some(function (it) { var g = map[it.ingredienteId]; return g && norm(g.nome).indexOf(q) >= 0; });
    });
    if (!list.length) return '<div class="empty" style="grid-column:1/-1"><strong>Nenhuma receita encontrada</strong>Tente outro nome, toque em “Todos” ou cadastre uma “+ Nova receita”.</div>';
    return list.map(function (r) {
      var rs = rsOf(r.id), res = computeOf(r.id), own = isOwn(r.id);
      var rend = rs.rendimento != null && rs.rendimento > 0
        ? '<span class="badge ok">✓ Rendimento: ' + nf(rs.rendimento) + ' ' + esc(r.unidadeRendimento) + '</span>'
        : '<span class="badge todo">Rendimento a informar</span>';
      return '<button type="button" class="rcard" data-action="open-recipe" data-id="' + esc(r.id) + '" data-cat="' + esc(r.categoriaApp) + '">' + cardMedia(r) +
        '<div class="badges"><span class="badge cat">' + esc(r.categoriaApp) + '</span>' + originBadge(r.id) + '</div>' +
        '<h3>' + esc(r.nome) + '</h3><div class="meta">' + (own ? 'Receita própria · ' + plural((rs.ingredientes || []).length, 'ingrediente', 'ingredientes') : esc(r.formatoVenda)) + '</div>' +
        '<div class="badges">' + rend + statusBadge(res) + '</div></button>';
    }).join('');
  }

  /** Topo visual do card: foto ilustrativa (fichas-base) ou cabeçalho tipográfico (receitas próprias). */
  function cardMedia(r) {
    if (r.imagem) {
      return '<div class="rcard-media"><img src="' + esc(r.imagem) + '" alt="" loading="lazy" decoding="async" width="640" height="426">' +
        '<span class="photo-tag">Imagem ilustrativa</span></div>';
    }
    var ini = String(r.nome || '').trim().charAt(0).toUpperCase() || 'R';
    return '<div class="rcard-media ph" aria-hidden="true"><span class="ph-mark">' + esc(ini) + '</span><span class="ph-label">Receita própria</span></div>';
  }

  /* ================= 2. ficha da receita ================= */
  function viewDetail() {
    var id = ui.recipeId, r = meta(id), own = isOwn(id), rs = rsOf(id), res = computeOf(id);
    var info = own
      ? '<div class="card"><div class="kv"><div><b>Categoria</b>' + esc(r.categoriaApp) + '</div><div><b>Rendimento contado em</b>' + esc(r.unidadeRendimento) + '</div></div>' +
        (r.observacoes ? '<p class="small" style="margin-top:12px;white-space:pre-line"><b>Observações:</b> ' + esc(r.observacoes) + '</p>' : '') + '</div>'
      : '<p class="notice friendly"><b>Esta é uma ficha-base editável.</b> Ela traz medidas de referência para você começar. Faça um teste na sua cozinha, confira as quantidades e o rendimento e ajuste o que precisar: tudo aqui pode ser alterado.</p>' +
        '<div class="card"><div class="kv">' +
        '<div><b>Formato de venda</b>' + esc(r.formatoVenda) + '</div>' +
        '<div><b>Rendimento contado em</b>' + esc(r.unidadeRendimento) + '</div>' +
        '</div>' +
        (rs.revisaoV2 ? '<p class="notice warn" style="margin-top:12px">A ficha-base desta receita foi atualizada (ingredientes, quantidades e modo de preparo). Você tinha alterado a lista, então mantivemos a sua. Para usar a versão atualizada, toque em “Restaurar padrão”.</p>' : '') +
        '</div>' +
        (r.pendenciasValidacao && r.pendenciasValidacao.length ? '<div class="card pending"><h2>Pendente de validação prática</h2><p class="hint">O vídeo original não deixa estes pontos claros. Confira na sua cozinha (balança, forma, corte) e ajuste a ficha.</p><ul class="obs">' +
          r.pendenciasValidacao.map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ul></div>' : '');
    var steps = own ? r.modoPreparo : (r.modoPreparo || []);
    var prep = '<div class="card"><h2>Modo de preparo</h2>' + (steps && steps.length
      ? '<ol class="steps">' + steps.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ol>'
      : (own ? '<p class="muted">Nenhum passo cadastrado. Toque em “Editar receita” para escrever o modo de preparo.</p>'
        : '<p class="notice warn">Pendente de validação prática: o modo de preparo não está escrito na fonte desta receita. Assista ao vídeo de origem e anote o passo a passo.</p>')) +
      (own ? '' : '<p class="small muted" style="margin-top:10px">Passo a passo de referência. Temperaturas e tempos variam conforme o seu forno.</p>') + '</div>';
    var top = own
      ? '<button type="button" class="btn" data-action="rec-edit" data-id="' + esc(id) + '">Editar receita</button>' +
        '<button type="button" class="btn" data-action="rec-dup" data-id="' + esc(id) + '">Duplicar</button>' +
        '<button type="button" class="btn danger" data-action="rec-del" data-id="' + esc(id) + '">Excluir</button>'
      : '<button type="button" class="btn" data-action="rec-dup" data-id="' + esc(id) + '">Duplicar como receita própria</button>';
    return '<button type="button" class="btn ghost back" data-action="back-recipes">← Voltar às receitas</button>' +
      '<div class="stack">' + detailPhoto(r) +
      '<div class="detail-head"><div class="badges" id="d-badges">' + detailBadges(id, res) + '</div>' +
      '<h1>' + esc(r.nome) + '</h1></div>' +
      '<div class="row">' + top + '</div>' + info +
      '<div id="d-partial">' + partialBox(res, id, 'detail') + '</div>' +
      '<div class="card"><h2>Rendimento do lote</h2><p class="hint">' + esc(own ? 'Quantas unidades o seu lote rende. Sem rendimento, o custo por unidade e o preço ficam bloqueados.' : r.notaRendimento) + '</p>' +
      '<div class="field" style="max-width:320px"><label for="d-rend">Quantos(as) ' + esc(r.unidadeRendimento) + ' rende o lote?</label>' +
      '<input id="d-rend" class="input' + (rs.rendimento ? '' : ' miss') + '" inputmode="decimal" data-field="d-rend" placeholder="Informe o rendimento" value="' + fmtIn(rs.rendimento) + '"></div></div>' +
      '<div class="card"><h2>Ingredientes do lote</h2>' +
      '<p class="hint">' + (own ? 'Ajuste quantidades e unidades aqui ou em “Editar receita”.' : 'As quantidades vêm da ficha-base. Você pode ajustar, tirar ou incluir ingredientes.') + ' Unidades aceitas: g, kg, ml, L e un (precisam combinar com a unidade de compra do ingrediente).</p>' +
      '<div id="d-lines">' + detailLines(id, res) + '</div>' + addLineHtml(rs) +
      (own ? '' : '<div class="row" style="margin-top:8px"><button type="button" class="btn ghost" data-action="reset-recipe">Restaurar padrão</button></div>') + '</div>' +
      '<div class="card"><h2>Embalagem de produção</h2><p class="hint">O que vai em cada unidade vendida. Aparece na lista de compras.</p>' +
      '<div class="row" style="align-items:flex-start"><div class="field" style="flex:2;min-width:200px"><label for="d-embDesc">Descrição curta</label><input id="d-embDesc" class="input" data-field="d-embDesc" maxlength="80" placeholder="Ex.: Pote 200 ml + tampa" value="' + esc(rs.embDesc) + '"></div>' +
      '<div class="field" style="flex:1;min-width:150px"><label for="d-emb">Custo por unidade</label><div class="input-unit has-pre"><span class="pre">R$</span><input id="d-emb" class="input" inputmode="decimal" data-field="d-emb" data-fmt="money" placeholder="0,00" value="' + fmtMoney(rs.emb) + '"></div></div></div></div>' +
      prep +
      '<div class="row"><button type="button" class="btn primary" data-action="to-calc" data-id="' + esc(id) + '">Calcular preço desta receita</button>' +
      '<button type="button" class="btn sage" data-action="to-shop" data-id="' + esc(id) + '">Adicionar à lista de compras</button></div>' +
      (own ? '' : techDetails(r)) + '</div>';
  }
  function detailPhoto(r) {
    if (!r.imagem) return '';
    return '<figure class="detail-photo"><img src="' + esc(r.imagem) + '" alt="Foto ilustrativa de ' + esc(r.nome) + '" decoding="async" width="640" height="426">' +
      '<figcaption><span class="photo-tag">Imagem ilustrativa</span></figcaption></figure>';
  }
  /** Referências originais da ficha-base, guardadas numa seção recolhível no fim da ficha. */
  function techDetails(r) {
    var obs = Array.isArray(r.observacoesCuradoria) ? r.observacoesCuradoria : [];
    return '<details class="tech-details"><summary>Detalhes técnicos e referência</summary><div class="tech-body">' +
      '<div class="kv">' +
      (r.profId ? '<div><b>Código de referência</b>' + esc(r.profId) + '</div>' : '') +
      (r.categoriaProf ? '<div><b>Categoria de origem</b>' + esc(r.categoriaProf) + '</div>' : '') +
      (r.canalReferencia ? '<div><b>Canal de referência</b>' + esc(r.canalReferencia) + '</div>' : '') +
      (r.videoReferencia ? '<div><b>Vídeo original</b><a class="link" href="' + esc(r.videoReferencia) + '" target="_blank" rel="noopener noreferrer">Abrir no YouTube ↗</a></div>' : '') +
      '</div>' +
      (r.referenciaVisual ? '<p><b>Como aparece no vídeo:</b> ' + esc(r.referenciaVisual) + '</p>' : '') +
      (obs.length ? '<div><h3>Observações da ficha</h3><ul class="obs">' + obs.map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ul></div>' : '') +
      (r.imagem ? '<p class="small muted">A foto do card e do topo desta ficha é uma imagem ilustrativa gerada por IA. Ela não mostra o resultado exato desta receita.</p>' : '') +
      '</div></details>';
  }
  function detailBadges(id, res) {
    var r = meta(id);
    return '<span class="badge cat">' + esc(r.categoriaApp) + '</span>' + originBadge(id) + statusBadge(res);
  }
  function unitOptions(sel) {
    return C.UNIT_LIST.map(function (u) { return '<option value="' + u + '"' + (sel === u ? ' selected' : '') + '>' + uLabel(u) + '</option>'; }).join('');
  }
  function addLineHtml(rs) {
    var used = {}; rs.ingredientes.forEach(function (it) { used[it.ingredienteId] = 1; });
    var options = S().ingredients.filter(function (g) { return !used[g.id]; })
      .sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); })
      .map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.nome) + ' (' + g.unidade + ')</option>'; }).join('');
    return '<div class="row" style="margin-top:14px;align-items:flex-end"><div class="field" style="flex:1;min-width:200px"><label for="d-add">Incluir ingrediente</label>' +
      '<select id="d-add" class="input"' + (options ? '' : ' disabled') + '>' + (options || '<option>Todos já estão na receita</option>') + '</select></div>' +
      '<button type="button" class="btn" data-action="add-line"' + (options ? '' : ' disabled') + '>+ Incluir</button></div>';
  }
  function detailLines(id, res) {
    if (!res.lines.length) return '<div class="empty"><strong>Sem ingredientes</strong>Use “Incluir ingrediente” abaixo.</div>';
    var rs = rsOf(id);
    var used = {}; rs.ingredientes.forEach(function (it) { used[it.ingredienteId] = 1; });
    var html = res.lines.map(function (l, i) {
      var nota = isOwn(id) ? '' : originalNote(id, l.item.ingredienteId);
      if (l.status === 'missing-ing') {
        var subs = S().ingredients.filter(function (g) { return !used[g.id]; }).sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); })
          .map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.nome) + ' (' + g.unidade + ')</option>'; }).join('');
        return '<div class="ing-line gone"><div class="name"><span class="badge partial">Ingrediente excluído</span> ' + esc(lineName(l)) +
          '<div class="small muted">' + (l.qty != null ? nf(l.qty) + ' ' + uLabel(l.unit) : 'sem quantidade') + '</div></div>' +
          '<div class="qty"><button type="button" class="iconbtn xbtn" data-action="rm-line" data-idx="' + i + '" aria-label="Remover ' + esc(lineName(l)) + ' da receita">×</button></div>' +
          (nota ? '<div class="note">' + esc(nota) + '</div>' : '') +
          '<div class="sub-row"><label for="sub' + i + '">Substituir por</label><select id="sub' + i + '" class="input" data-field="line-sub" data-idx="' + i + '"><option value="">Escolha um ingrediente cadastrado…</option>' + subs + '</select></div></div>';
      }
      return '<div class="ing-line"><div class="name">' + esc(l.ing.nome) + '</div>' +
        '<div class="qty"><label class="sr-only" for="q' + i + '">Quantidade de ' + esc(l.ing.nome) + '</label>' +
        '<input id="q' + i + '" class="input qty-in' + (l.status === 'bad-qty' ? ' miss' : '') + '" inputmode="decimal" data-field="line-qty" data-idx="' + i + '" placeholder="Qtd." value="' + fmtIn(l.qty) + '">' +
        '<label class="sr-only" for="u' + i + '">Unidade de ' + esc(l.ing.nome) + '</label>' +
        '<select id="u' + i + '" class="input unit-sel' + (l.status === 'bad-unit' ? ' miss' : '') + '" data-field="line-unit" data-idx="' + i + '">' + unitOptions(l.unit) + '</select>' +
        '<button type="button" class="iconbtn xbtn" data-action="rm-line" data-idx="' + i + '" aria-label="Remover ' + esc(l.ing.nome) + ' da receita">×</button></div>' +
        (isOwn(id) ? '' : '<div class="note">' + esc(nota || 'Ingrediente incluído por você') + '</div>') +
        '<div class="cost' + (l.status === 'ok' ? '' : ' miss') + '" style="grid-column:1/-1;text-align:left">' + lineStatus(l) + '</div></div>';
    }).join('');
    return html + '<div class="total-line"><span>' + (res.partial ? 'Custo parcial dos ingredientes do lote' : 'Custo dos ingredientes do lote') + '</span><span class="num">' + brl(res.ingTotal) + '</span></div>' +
      (res.partial ? '<p class="small muted" style="margin-top:6px">Total parcial: não inclui os itens com pendência.</p>' : '');
  }
  function lineStatus(l) {
    switch (l.status) {
      case 'ok': return 'Custo proporcional: ' + brl(l.cost);
      case 'no-price': return 'Sem preço · <button type="button" class="btn ghost small" data-action="price" data-id="' + esc(l.ing.id) + '">Informar o preço</button>';
      case 'bad-qty': return '⚠ Informe a quantidade (maior que zero).';
      case 'bad-unit':
        var ok = C.UNIT_LIST.filter(function (u) { return C.compatible(u, l.ing.unidade); }).map(uLabel).join(' ou ');
        return '⚠ Unidade incompatível: este ingrediente é comprado em ' + uLabel(l.ing.unidade) + '. Use ' + ok + '.';
    }
    return '';
  }
  function originalNote(recId, ingId) {
    var r = RECIPE_BY_ID[recId]; if (!r) return '';
    var o = r.ingredientes.filter(function (x) { return x.ingredienteId === ingId; })[0];
    return o ? o.nota : '';
  }
  function refreshDetail() {
    if (!ui.recipeId || !$('#d-lines')) return;
    var id = ui.recipeId, res = computeOf(id);
    keepFocus(function () {
      $('#d-lines').innerHTML = detailLines(id, res);
      $('#d-partial').innerHTML = partialBox(res, id, 'detail');
      $('#d-badges').innerHTML = detailBadges(id, res);
    });
  }

  /* ================= 2b. cadastro / edição de receita própria ================= */
  function draftFrom(id) {
    if (!id) {
      return { id: null, nome: '', cat: 'Unidade/Caixa', rend: '', urend: 'unidades', rows: [{ ing: '', qty: '', un: 'g' }], embDesc: '', emb: '', passos: '', obs: '', minutos: '', perdas: '', indiretos: '', taxa: '', margem: '', preco: '' };
    }
    var m = ownById(id), rs = rsOf(id);
    return {
      id: id, nome: m.nome, cat: m.categoriaApp, rend: fmtIn(rs.rendimento), urend: m.unidadeRendimento,
      rows: rs.ingredientes.map(function (x) { return { ing: x.ingredienteId, qty: fmtIn(x.quantidade), un: x.unidade, nomeRef: x.nomeRef }; }),
      embDesc: rs.embDesc || '', emb: fmtMoney(rs.emb), passos: m.modoPreparo.join('\n'), obs: m.observacoes,
      minutos: fmtIn(rs.minutos), perdas: fmtIn(rs.perdas), indiretos: fmtMoney(rs.indiretos), taxa: fmtIn(rs.taxa), margem: fmtIn(rs.margem), preco: fmtMoney(rs.preco)
    };
  }
  function viewEditor() {
    var d = ui.draft || (ui.draft = draftFrom(ui.editId === 'new' ? null : ui.editId));
    var ings = S().ingredients.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); });
    var map = ingMap();
    var rows = d.rows.map(function (row, i) {
      var missing = row.ing && !map[row.ing];
      var opts = '<option value="">Escolha o ingrediente…</option>' +
        (missing ? '<option value="' + esc(row.ing) + '" selected>⚠ Ingrediente excluído: ' + esc(row.nomeRef || (BASE_ING_BY_ID[row.ing] || {}).nome || 'sem cadastro') + '</option>' : '') +
        ings.map(function (g) { return '<option value="' + esc(g.id) + '"' + (row.ing === g.id ? ' selected' : '') + '>' + esc(g.nome) + ' (' + g.unidade + ')</option>'; }).join('');
      return '<div class="ed-row" data-row="' + i + '">' +
        '<div class="field"><label for="er-ing' + i + '">Ingrediente ' + (i + 1) + '</label><select id="er-ing' + i + '" class="input" data-field="ed-ing" data-idx="' + i + '">' + opts + '</select></div>' +
        '<div class="field"><label for="er-qty' + i + '">Quantidade</label><input id="er-qty' + i + '" class="input" inputmode="decimal" placeholder="Ex.: 200" value="' + esc(row.qty) + '"></div>' +
        '<div class="field"><label for="er-un' + i + '">Unidade</label><select id="er-un' + i + '" class="input">' + unitOptions(row.un) + '</select></div>' +
        '<button type="button" class="iconbtn xbtn" data-action="ed-rm-row" data-idx="' + i + '" aria-label="Remover ingrediente ' + (i + 1) + '">×</button></div>';
    }).join('');
    var nfld = function (label, name, val, unit, pre, help) {
      return '<div class="field"><label for="ef-' + name + '">' + label + '</label><div class="input-unit' + (pre ? ' has-pre' : '') + '">' + (pre ? '<span class="pre">' + pre + '</span>' : '') +
        '<input id="ef-' + name + '" class="input" name="' + name + '" inputmode="decimal"' + (pre === 'R$' ? ' data-fmt="money"' : '') + ' value="' + esc(val) + '" placeholder="0">' + (unit ? '<span class="u">' + unit + '</span>' : '') + '</div>' + (help ? '<span class="help">' + help + '</span>' : '') + '</div>';
    };
    return '<button type="button" class="btn ghost back" data-action="ed-cancel">← Cancelar e voltar</button>' +
      '<div class="page-head"><h1>' + (d.id ? 'Editar receita própria' : 'Nova receita própria') + '</h1><p>Preencha o que você já sabe. O que faltar aparece como pendência, e o preço só é sugerido quando tudo estiver completo.</p></div>' +
      '<form id="recForm" class="stack" novalidate>' +
      '<div class="card"><h2>Dados da receita</h2><div class="stack">' +
      '<div class="field"><label for="ef-nome">Nome da receita</label><input id="ef-nome" class="input" name="nome" maxlength="120" required placeholder="Ex.: Brigadeiro de pote" value="' + esc(d.nome) + '"></div>' +
      '<div class="field"><label for="ef-cat">Categoria</label><select id="ef-cat" class="input" name="cat">' + CATS_APP.map(function (c) { return '<option' + (d.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div>' +
      '<div class="row" style="align-items:flex-start"><div class="field" style="flex:1;min-width:140px"><label for="ef-rend">Rendimento do lote</label><input id="ef-rend" class="input" name="rend" inputmode="decimal" placeholder="Ex.: 12" value="' + esc(d.rend) + '"></div>' +
      '<div class="field" style="flex:1;min-width:140px"><label for="ef-urend">Contado em</label><input id="ef-urend" class="input" name="urend" maxlength="40" placeholder="Ex.: potes, fatias, unidades" value="' + esc(d.urend) + '"></div></div>' +
      '</div></div>' +
      '<div class="card"><h2>Ingredientes</h2><p class="hint">Escolha entre os ingredientes cadastrados. Não achou? Cadastre antes na aba Ingredientes. A unidade precisa combinar com a de compra (g ↔ kg, ml ↔ L, un).</p>' +
      '<div id="ed-rows">' + (rows || '<p class="muted">Nenhum ingrediente ainda.</p>') + '</div>' +
      '<button type="button" class="btn" data-action="ed-add-row" style="margin-top:10px">+ Adicionar ingrediente</button></div>' +
      '<div class="card"><h2>Embalagem de produção</h2><div class="row" style="align-items:flex-start">' +
      '<div class="field" style="flex:2;min-width:200px"><label for="ef-embDesc">Descrição curta</label><input id="ef-embDesc" class="input" name="embDesc" maxlength="80" placeholder="Ex.: Pote 200 ml + tampa" value="' + esc(d.embDesc) + '"></div>' +
      '<div style="flex:1;min-width:150px">' + nfld('Custo por unidade', 'emb', d.emb, '', 'R$') + '</div></div></div>' +
      '<div class="card"><h2>Modo de preparo</h2><div class="field"><label for="ef-passos">Passos (um por linha)</label><textarea id="ef-passos" class="input" name="passos" rows="6" placeholder="Ex.: Misture o leite condensado e o chocolate…">' + esc(d.passos) + '</textarea></div></div>' +
      '<div class="card"><h2>Observações</h2><div class="field"><label for="ef-obs">Anotações (validade, dicas, fornecedor…)</label><textarea id="ef-obs" class="input" name="obs" rows="3">' + esc(d.obs) + '</textarea></div></div>' +
      '<div class="card"><h2>Precificação</h2><p class="hint">Opcional. Os mesmos campos da Calculadora. O valor da sua hora é definido na Calculadora e vale para todas as receitas.</p><div class="cost-blocks">' +
      '<div class="block"><div class="fields">' + nfld('Tempo de preparo do lote', 'minutos', d.minutos, 'min') + nfld('Perdas e quebras', 'perdas', d.perdas, '%', '', 'Entre 0% e 95%.') + '</div></div>' +
      '<div class="block"><div class="fields">' + nfld('Gás, energia e água do lote', 'indiretos', d.indiretos, 'R$/lote', 'R$') + nfld('Taxa de pagamento ou entrega', 'taxa', d.taxa, '%', '', 'Entre 0% e 95% do preço.') + '</div></div>' +
      '<div class="block"><div class="fields">' + nfld('Margem desejada', 'margem', d.margem, '%') + nfld('Preço de venda por unidade', 'preco', d.preco, '', 'R$') + '</div></div>' +
      '</div></div>' +
      '<p class="notice warn" id="ed-err" role="alert" hidden></p>' +
      '<div class="row"><button type="button" class="btn" data-action="ed-cancel">Cancelar</button><button type="submit" class="btn primary">Salvar receita</button></div>' +
      '</form>';
  }
  /** Lê o formulário de receita para o rascunho (para não perder o que foi digitado ao adicionar/remover linhas). */
  function readDraft() {
    var f = $('#recForm'); if (!f || !ui.draft) return;
    var el = f.elements, d = ui.draft;
    ['nome', 'cat', 'rend', 'urend', 'embDesc', 'emb', 'passos', 'obs', 'minutos', 'perdas', 'indiretos', 'taxa', 'margem', 'preco'].forEach(function (k) { if (el[k]) d[k] = el[k].value; });
    d.rows = Array.prototype.map.call(f.querySelectorAll('[data-row]'), function (row) {
      var i = row.dataset.row, old = d.rows[+i] || {};
      return { ing: $('#er-ing' + i).value, qty: $('#er-qty' + i).value, un: $('#er-un' + i).value, nomeRef: old.nomeRef };
    });
  }
  function saveDraft() {
    readDraft();
    var d = ui.draft, errs = [], map = ingMap();
    var nome = d.nome.trim();
    if (!nome) errs.push('Escreva o nome da receita.');
    var numOrNull = function (raw, label, opts) {
      raw = String(raw || '').trim(); if (!raw) return null;
      var n = parseNum(raw);
      if (n === null) { errs.push(label + ': digite só números (ex.: 12,50).'); return null; }
      if (opts && opts.pos && n <= 0) { errs.push(label + ': precisa ser maior que zero.'); return null; }
      if (opts && opts.max != null && n > opts.max) { errs.push(label + ': use no máximo ' + opts.max + '%.'); return null; }
      if (opts && opts.lt != null && n >= opts.lt) { errs.push(label + ': precisa ser menor que ' + opts.lt + '%.'); return null; }
      return n;
    };
    var rend = numOrNull(d.rend, 'Rendimento', { pos: true });
    var lines = [], seen = {};
    d.rows.forEach(function (row, i) {
      if (!row.ing && !String(row.qty).trim()) return;
      if (!row.ing) { errs.push('Ingrediente ' + (i + 1) + ': escolha qual é o ingrediente.'); return; }
      var nm = map[row.ing] ? map[row.ing].nome : (row.nomeRef || 'ingrediente excluído');
      if (seen[row.ing]) { errs.push('“' + nm + '” aparece mais de uma vez. Junte as quantidades em uma linha só.'); return; }
      seen[row.ing] = 1;
      var q = numOrNull(row.qty, 'Quantidade de “' + nm + '”', { pos: true });
      var line = { ingredienteId: row.ing, quantidade: q, unidade: C.normUnit(row.un) || (map[row.ing] ? map[row.ing].unidade : 'g') };
      if (!map[row.ing] && row.nomeRef) line.nomeRef = row.nomeRef;
      lines.push(line);
    });
    var vals = {
      emb: numOrNull(d.emb, 'Custo da embalagem'), minutos: numOrNull(d.minutos, 'Tempo de preparo'),
      perdas: numOrNull(d.perdas, 'Perdas', { max: C.PCT_MAX }), indiretos: numOrNull(d.indiretos, 'Gás, energia e água'),
      taxa: numOrNull(d.taxa, 'Taxa', { max: C.PCT_MAX }), margem: numOrNull(d.margem, 'Margem desejada', { lt: 100 }), preco: numOrNull(d.preco, 'Preço de venda', { pos: true })
    };
    var err = $('#ed-err');
    if (errs.length) { err.innerHTML = '<b>Corrija antes de salvar:</b><ul>' + errs.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>'; err.hidden = false; err.scrollIntoView({ block: 'center' }); return; }
    var s = S(), id = d.id || newId('own_');
    var m = ownById(id);
    var metaData = {
      id: id, nome: nome.slice(0, 120), categoriaApp: CATS_APP.indexOf(d.cat) >= 0 ? d.cat : 'Unidade/Caixa',
      unidadeRendimento: d.urend.trim().slice(0, 40) || 'unidades',
      modoPreparo: d.passos.split('\n').map(function (p) { return p.trim(); }).filter(Boolean),
      observacoes: d.obs.trim().slice(0, 2000), origem: m ? m.origem : ''
    };
    if (m) Object.assign(m, metaData); else s.own.unshift(metaData);
    var rs = rsOf(id) || blankRS();
    rs.rendimento = rend; rs.ingredientes = lines; rs.embDesc = d.embDesc.trim().slice(0, 80);
    Object.keys(vals).forEach(function (k) { rs[k] = vals[k]; });
    s.recipes[id] = rs;
    save();
    ui.editId = null; ui.draft = null; ui.recipeId = id;
    render(true);
    toast(m ? 'Receita atualizada.' : 'Receita própria salva.');
  }
  function duplicateRecipe(id) {
    var src = meta(id); if (!src) return;
    var s = S(), nid = newId('own_');
    var rs = clone(rsOf(id)); delete rs.revisaoV2;
    var obs = isOwn(id) ? src.observacoes
      : 'Cópia editável de “' + src.nome + '”.' +
        (src.pendenciasValidacao && src.pendenciasValidacao.length ? '\nPontos para conferir na cozinha: ' + src.pendenciasValidacao.join(' ') : '');
    s.own.unshift({
      id: nid, nome: (src.nome + ' (cópia)').slice(0, 120), categoriaApp: src.categoriaApp, unidadeRendimento: src.unidadeRendimento || 'unidades',
      modoPreparo: clone(src.modoPreparo || []), observacoes: obs.slice(0, 2000), origem: id
    });
    s.recipes[nid] = rs;
    save();
    go('receitas', { recipeId: nid, editId: nid, draft: null });
    toast('Cópia criada como receita própria. Ajuste o nome e salve.');
  }
  function deleteOwn(id) {
    var m = ownById(id); if (!m) return;
    confirmBox('Excluir a receita própria “' + m.nome + '”? Isso não pode ser desfeito.', 'Excluir receita', true).then(function (ok) {
      if (!ok) return;
      var s = S();
      s.own = s.own.filter(function (o) { return o.id !== id; });
      delete s.recipes[id]; delete s.shopping.lotes[id]; delete s.shopping.checkedEmb[id];
      if (ui.calcId === id) ui.calcId = null;
      ui.recipeId = null; ui.editId = null; ui.draft = null;
      save(); render(true); toast('Receita excluída.');
    });
  }

  /* ================= 3. ingredientes ================= */
  function ingCats() {
    var seen = {}, out = [];
    S().ingredients.forEach(function (g) { if (!seen[g.categoria]) { seen[g.categoria] = 1; out.push(g.categoria); } });
    return out;
  }
  function viewIngredients() {
    var list = S().ingredients, withPrice = list.filter(function (g) { return C.unitCost(g) !== null; }).length;
    if (ui.icat !== 'Todas' && ingCats().indexOf(ui.icat) < 0) ui.icat = 'Todas';
    return '<div class="page-head"><h1>Ingredientes e preços</h1><p>Informe quanto você paga em cada embalagem. O app calcula sozinho o custo por grama, mililitro ou unidade.</p></div>' +
      '<div class="stack">' +
      '<div class="notice' + (withPrice === list.length ? ' good' : '') + '" id="i-progress">' + progressText(withPrice, list.length) + '</div>' +
      '<div class="row"><div class="search" style="flex:1;min-width:220px"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<label class="sr-only" for="iq">Buscar ingrediente</label><input id="iq" class="input" type="search" placeholder="Buscar ingrediente" value="' + esc(ui.iq) + '" autocomplete="off"></div>' +
      '<button type="button" class="btn primary" data-action="ing-new">+ Novo ingrediente</button></div>' +
      '<div class="chips" role="group" aria-label="Filtrar por categoria">' +
      ['Todas'].concat(ingCats()).map(function (c) { return '<button type="button" class="chip" data-action="icat" data-cat="' + esc(c) + '" aria-pressed="' + (ui.icat === c) + '">' + esc(c) + '</button>'; }).join('') +
      '</div><div id="ilist" class="ing-list">' + ingList() + '</div>' +
      '<div class="card"><h2>Backup dos seus dados</h2><p class="hint">Seus preços e receitas próprias ficam salvos só neste aparelho. Exporte um arquivo para guardar uma cópia ou levar para outro aparelho.</p>' +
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
        '<div class="field"><label for="r-' + esc(g.id) + '">Preço pago</label><div class="input-unit has-pre"><span class="pre">R$</span><input id="r-' + esc(g.id) + '" class="input' + (g.precoCompra == null ? ' miss' : '') + '" inputmode="decimal" data-field="ing-price" data-id="' + esc(g.id) + '" data-fmt="money" placeholder="Informe o preço" value="' + fmtMoney(g.precoCompra) + '"></div></div></div>' +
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
      '<div class="field"><label for="f-nome">Nome</label><input id="f-nome" class="input" name="nome" required maxlength="120" value="' + esc(g.nome) + '" placeholder="Ex.: Leite em pó"></div>' +
      '<div class="field"><label for="f-cat">Categoria</label><input id="f-cat" class="input" name="categoria" list="cats" maxlength="60" value="' + esc(g.categoria) + '"><datalist id="cats">' + cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist></div>' +
      '<div class="row" style="align-items:flex-end"><div class="field" style="flex:1;min-width:120px"><label for="f-un">Unidade de compra</label><select id="f-un" class="input" name="unidade">' +
      ['g', 'ml', 'un'].map(function (u) { return '<option' + (g.unidade === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></div>' +
      '<div class="field" style="flex:1;min-width:120px"><label for="f-tam">Tamanho da embalagem</label><input id="f-tam" class="input" name="tam" inputmode="decimal" value="' + fmtIn(g.tamanhoEmbalagem) + '" placeholder="Ex.: 500"></div></div>' +
      '<div class="field"><label for="f-preco">Preço pago (R$)</label><input id="f-preco" class="input" name="preco" inputmode="decimal" data-fmt="money" value="' + fmtMoney(g.precoCompra) + '" placeholder="Informe o preço"><span class="help">Pode deixar em branco e preencher depois.</span></div>' +
      '<p class="notice warn" id="f-err" hidden></p>' +
      '<div class="actions">' + (edit ? '<button type="button" class="btn danger" data-dlg-action="ing-delete">Excluir</button>' : '') +
      '<button type="button" class="btn" data-dlg-action="cancel">Cancelar</button><button type="submit" class="btn primary">Salvar</button></div></form>');
  }
  function priceDialog(id) {
    var g = ingMap()[id]; if (!g) { toast('Este ingrediente foi excluído. Remova ou substitua na ficha da receita.'); return; }
    openDialog('<h2>Preço de ' + esc(g.nome) + '</h2><p class="muted">Veja na etiqueta ou na nota: quanto custou a embalagem e quanto ela traz.</p>' +
      '<form id="priceForm" data-id="' + esc(id) + '" class="stack" novalidate>' +
      '<div class="field"><label for="pf-tam">Tamanho da embalagem (' + g.unidade + ')</label><input id="pf-tam" class="input" inputmode="decimal" value="' + fmtIn(g.tamanhoEmbalagem) + '"></div>' +
      '<div class="field"><label for="pf-preco">Preço pago (R$)</label><input id="pf-preco" class="input" inputmode="decimal" data-fmt="money" placeholder="Informe o preço" value="' + fmtMoney(g.precoCompra) + '"></div>' +
      '<p class="notice warn" id="pf-err" hidden></p>' +
      '<div class="actions"><button type="button" class="btn" data-dlg-action="cancel">Cancelar</button><button type="submit" class="btn primary">Salvar preço</button></div></form>');
    setTimeout(function () { var el = $('#pf-preco'); if (el) el.focus(); }, 30);
  }
  /** Receitas (fichas-base e próprias) que usam um ingrediente. */
  function recipesUsing(ingId) {
    return allRecipes().filter(function (r) { var rs = rsOf(r.id); return rs && rs.ingredientes.some(function (x) { return x.ingredienteId === ingId; }); });
  }
  function deleteIngredient(id) {
    var g = ingMap()[id]; if (!g) return;
    var usedIn = recipesUsing(id);
    var msg = 'Excluir “' + g.nome + '”? ' + (usedIn.length
      ? 'Ele é usado em ' + plural(usedIn.length, 'receita', 'receitas') + ':'
      : 'Nenhuma receita usa este ingrediente.');
    var after = usedIn.length ? 'Nessas receitas a linha vai aparecer como “Ingrediente excluído”, com opção de remover ou substituir, e o cálculo fica parcial até você corrigir.' : '';
    confirmBox(msg, 'Excluir', true, usedIn.map(function (r) { return r.nome + (isOwn(r.id) ? ' (receita própria)' : ''); }), after).then(function (ok) {
      if (!ok) return;
      var s = S();
      s.ingredients = s.ingredients.filter(function (x) { return x.id !== id; });
      Object.keys(s.recipes).forEach(function (k) {
        s.recipes[k].ingredientes.forEach(function (x) { if (x.ingredienteId === id) x.nomeRef = g.nome; });
      });
      delete s.shopping.checked[id];
      save(); render(); toast('Ingrediente excluído.' + (usedIn.length ? ' Confira as receitas afetadas.' : ''));
    });
  }
  /** Restaurar padrão de uma ficha-base: recria ingredientes base excluídos (sem preço) e não mexe nos demais. */
  function restoreRecipe(id) {
    var r = RECIPE_BY_ID[id]; if (!r) return;
    var map = ingMap();
    var gone = r.ingredientes.filter(function (i) { return !map[i.ingredienteId]; }).map(function (i) { return BASE_ING_BY_ID[i.ingredienteId]; }).filter(Boolean);
    confirmBox('Restaurar a ficha-base original de “' + r.nome + '”? Os ingredientes e as quantidades voltam ao padrão da ficha-base. Rendimento, embalagem e preços que você cadastrou não mudam.', 'Restaurar padrão', false,
      gone.map(function (g) { return 'Será recriado (sem preço): ' + g.nome; })).then(function (ok) {
      if (!ok) return;
      var s = S();
      gone.forEach(function (g) { var n = clone(g); n.precoCompra = null; s.ingredients.push(n); });
      var rs = rsOf(id);
      rs.ingredientes = defaultLines(r);
      delete rs.revisaoV2;
      if (rs.rendimento == null && isNum(r.rendimentoVerificado)) rs.rendimento = r.rendimentoVerificado;
      // linhas de outras receitas que apontavam para o ingrediente recriado voltam a funcionar
      Object.keys(s.recipes).forEach(function (k) { s.recipes[k].ingredientes.forEach(function (x) { if (gone.some(function (g) { return g.id === x.ingredienteId; })) delete x.nomeRef; }); });
      save(); render(); toast(gone.length ? 'Padrão restaurado. ' + plural(gone.length, 'ingrediente foi recriado', 'ingredientes foram recriados') + ' sem preço.' : 'Padrão restaurado.');
    });
  }

  /* ================= 4 + 5 + 6. calculadora ================= */
  function recipeOptions(selId) {
    var opt = function (r) { return '<option value="' + esc(r.id) + '"' + (selId === r.id ? ' selected' : '') + '>' + esc(r.nome) + '</option>'; };
    var own = S().own;
    return (own.length ? '<optgroup label="Receitas próprias">' + own.map(opt).join('') + '</optgroup>' : '') +
      '<optgroup label="Fichas-base do catálogo">' + RECIPES.map(opt).join('') + '</optgroup>';
  }
  function viewCalc() {
    var head = '<div class="page-head"><h1>Calculadora de preço</h1><p>Escolha a receita, confira os custos e teste preços de venda. Tudo é calculado na hora, passo a passo.</p></div>' +
      '<div class="card"><div class="field"><label for="c-sel">Qual receita você quer calcular?</label><select id="c-sel" class="input" data-field="calc-sel"><option value="">Escolha uma receita…</option>' + recipeOptions(ui.calcId) + '</select></div></div>';
    if (!ui.calcId) return head + '<div class="empty"><strong>Comece escolhendo uma receita</strong>Depois é só informar o rendimento e os preços.</div>';
    var id = ui.calcId, r = meta(id), rs = rsOf(id), st = S().settings;
    var fld = function (label, field, val, unit, pre, help, ph) {
      return '<div class="field"><label for="c-' + field + '">' + label + '</label><div class="input-unit' + (pre ? ' has-pre' : '') + '">' + (pre ? '<span class="pre">' + pre + '</span>' : '') +
        '<input id="c-' + field + '" class="input" inputmode="decimal" data-field="' + field + '"' + (pre === 'R$' ? ' data-fmt="money" value="' + fmtMoney(val) : ' value="' + fmtIn(val)) + '" placeholder="' + (ph || '0') + '">' + (unit ? '<span class="u">' + unit + '</span>' : '') + '</div>' +
        (help ? '<span class="help">' + help + '</span>' : '') + '<span class="field-err" id="err-' + field + '" role="alert" hidden></span></div>';
    };
    return head + '<div class="calc-grid" style="margin-top:16px"><div class="stack">' +
      '<div class="card"><h2>Rendimento do lote</h2><p class="hint">' + esc(isOwn(id) ? 'Quantas unidades o seu lote rende.' : r.notaRendimento) + '</p>' +
      '<div class="field"><label for="c-rend">Quantos(as) ' + esc(r.unidadeRendimento) + ' o lote rende?</label><input id="c-rend" class="input' + (rs.rendimento ? '' : ' miss') + '" inputmode="decimal" data-field="rend" placeholder="Informe o rendimento" value="' + fmtIn(rs.rendimento) + '"><span class="field-err" id="err-rend" role="alert" hidden></span></div>' +
      '<p class="small muted" style="margin-top:8px">' + originBadge(id) + ' · <button type="button" class="btn ghost small" data-action="open-recipe" data-id="' + esc(id) + '">Ver ficha da receita</button></p></div>' +
      '<div class="card"><h2>Ingredientes do lote</h2><p class="hint">Custo proporcional ao que a receita usa.</p><div id="c-ings"></div></div>' +
      '<div class="card"><h2>Embalagem, mão de obra e outros custos</h2><p class="hint">Preencha o que se aplica. O que ficar em branco conta como zero.</p><div class="cost-blocks">' +
      '<div class="block"><h3><span class="ico">1</span>Embalagem por unidade</h3><div class="fields">' +
      '<div class="field"><label for="c-embDesc">Descrição curta</label><input id="c-embDesc" class="input" data-field="embDesc" maxlength="80" placeholder="Ex.: Pote 200 ml + tampa" value="' + esc(rs.embDesc) + '"></div>' +
      fld('Pote, caixa, etiqueta, colher…', 'emb', rs.emb, 'R$/un', 'R$', 'Some tudo que vai em cada unidade vendida.') + '</div></div>' +
      '<div class="block"><h3><span class="ico">2</span>Mão de obra</h3><div class="fields">' + fld('Tempo de preparo do lote', 'minutos', rs.minutos, 'min', '', 'Do início ao fim, contando o preparo.') +
      fld('Valor da sua hora', 'hora', st.valorHora, 'R$/h', 'R$', 'Vale para todas as receitas.') + '</div></div>' +
      '<div class="block"><h3><span class="ico">3</span>Perdas e quebras</h3><div class="fields">' + fld('Perda sobre ingredientes e embalagem', 'perdas', rs.perdas, '%', '', 'Entre 0% e 95%. Massa que sobra, item que quebra ou estraga.') + '</div></div>' +
      '<div class="block"><h3><span class="ico">4</span>Custos do lote e taxas</h3><div class="fields">' + fld('Gás, energia e água do lote', 'indiretos', rs.indiretos, 'R$/lote', 'R$', 'Estimativa do que o preparo gasta.') +
      fld('Taxa de pagamento ou entrega', 'taxa', rs.taxa, '% venda', '', 'Entre 0% e 95%, cobrada sobre o preço de venda (cartão, app, etc.).') + '</div></div>' +
      '</div></div></div>' +
      '<div class="stack sticky"><div id="c-partial"></div><div class="card"><h2>Resumo do custo</h2><div id="c-sum"></div></div>' +
      '<div class="card"><h2>Simulador de preço de venda</h2><p class="hint">Mexa no controle ou digite o preço. Veja o resultado estimado, a margem e o markup mudarem.</p>' +
      '<div class="sim-controls" id="c-simctl"><div class="field"><label for="c-preco">Preço de venda por unidade</label><div class="input-unit has-pre"><span class="pre">R$</span><input id="c-preco" class="input" inputmode="decimal" data-field="preco" data-fmt="money" placeholder="Digite o preço" value="' + fmtMoney(rs.preco) + '"></div><span class="field-err" id="err-preco" role="alert" hidden></span></div>' +
      '<div><label class="sr-only" for="c-slider">Ajustar preço de venda</label><input id="c-slider" type="range" min="0" max="50" step="0.05" value="' + (rs.preco || 0) + '" data-field="slider"></div>' +
      '<div class="row" style="align-items:flex-end"><div class="field" style="flex:1;min-width:150px"><label for="c-margem">Quero uma margem de</label><div class="input-unit"><input id="c-margem" class="input" inputmode="decimal" data-field="margem" placeholder="Ex.: 40" value="' + fmtIn(rs.margem) + '"><span class="u">%</span></div><span class="field-err" id="err-margem" role="alert" hidden></span></div>' +
      '<button type="button" class="btn" data-action="suggest">Sugerir preço</button></div><div id="c-sugmsg"></div></div>' +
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
    $('#c-partial').innerHTML = partialBox(res, ui.calcId, 'calc');
    $('#c-sum').innerHTML = calcSummary(res);
    $('#c-simout').innerHTML = simOut(res, rs);
    $('#c-didactic').innerHTML = didactic(res);
    var ctl = $('#c-simctl'); if (ctl) ctl.hidden = res.partial;
    if (res.partial) $('#c-sugmsg').innerHTML = '';
    var sl = $('#c-slider');
    if (sl) {
      var base = res.baseUn || 5;
      var mx = Math.max(20, Math.ceil(Math.max(base * 5, (rs.preco || 0) * 1.3) / 5) * 5);
      sl.max = mx; sl.value = rs.preco || 0;
    }
  }
  function calcIngs(res) {
    var html = res.lines.map(function (l) {
      var right;
      if (l.status === 'ok') right = '<div class="cost num">' + brl(l.cost) + '</div>';
      else if (l.status === 'no-price') right = '<div class="cost miss"><button type="button" class="btn small" data-action="price" data-id="' + esc(l.ing.id) + '">Informar o preço</button></div>';
      else right = '<div class="cost miss small">' + (l.status === 'missing-ing' ? 'Ingrediente excluído' : l.status === 'bad-qty' ? 'Sem quantidade' : 'Unidade incompatível') + '</div>';
      return '<div class="ing-line"><div class="name">' + esc(lineName(l)) + '<div class="small muted">' + (l.qty != null ? nf(l.qty) + ' ' + uLabel(l.unit) : 'quantidade não informada') + '</div></div>' + right + '</div>';
    }).join('');
    return (html || '<div class="empty">Esta receita está sem ingredientes.</div>') +
      '<div class="total-line"><span>' + (res.partial ? 'Custo parcial de ingredientes do lote' : 'Custo de ingredientes do lote') + '</span><span class="num">' + brl(res.ingTotal) + '</span></div>' +
      '<div class="total-line" style="border-top:1px solid var(--line);font-weight:600"><span>Por unidade' + (res.partial ? ' (parcial)' : '') + '</span><span class="num">' + (res.ingUn == null ? 'informe o rendimento' : brl(res.ingUn)) + '</span></div>';
  }
  function calcSummary(res) {
    if (!res.rend) return '<p class="notice warn">Informe o <b>rendimento do lote</b> para ver o custo por unidade. Enquanto isso, o <b>custo parcial do lote</b> é ' + brl(res.baseLote) + '.</p>';
    var rows = [['Ingredientes', res.ingTotal], ['Embalagem', res.embLote], ['Perdas e quebras', res.perdaVal], ['Mão de obra', res.mao], ['Gás, energia e água', res.ind]];
    return (res.partial ? '<p style="margin-bottom:10px"><span class="badge partial">Cálculo parcial</span> <span class="small">Os valores abaixo não incluem os itens pendentes.</span></p>' : '') +
      '<table class="sum-table"><thead><tr><th>Componente</th><th>Lote</th><th>Por unidade</th></tr></thead><tbody>' +
      rows.map(function (x) { return '<tr><th>' + x[0] + '</th><td class="num">' + brl(x[1]) + '</td><td class="num">' + brl(x[1] / res.rend) + '</td></tr>'; }).join('') +
      '</tbody><tfoot><tr><th>' + (res.partial ? 'Custo parcial' : 'Custo total') + '</th><td class="num">' + brl(res.baseLote) + '</td><td class="num">' + brl(res.baseUn) + '</td></tr></tfoot></table>' +
      '<p class="small muted" style="margin-top:8px">' + (res.taxaPct ? 'A taxa de ' + pct(res.taxaPct) + ' incide sobre o preço de venda e entra no simulador abaixo.' : 'Sem taxa de pagamento ou entrega informada.') + '</p>';
  }
  var RESULT_NOTE = '<p class="small muted" style="margin-top:10px">Resultado estimado = preço de venda menos os custos informados aqui. Despesas fixas (aluguel, MEI, internet…) e impostos que você não informou não entram nesta conta.</p>';
  function simOut(res, rs) {
    if (res.partial) {
      return '<p class="notice warn"><span class="badge partial">Cálculo parcial</span> Sugestão de preço, resultado estimado e margem estão bloqueados porque faltam dados (veja a lista de pendências acima). ' +
        'Custo parcial acumulado: <b>' + brl(res.baseLote) + '</b> no lote' + (res.baseUn != null ? ' · <b>' + brl(res.baseUn) + '</b> por unidade' : '') + ' — o custo real será maior.</p>';
    }
    if (res.preco === null) return '<p class="notice">Digite um preço, mova o controle ou peça uma sugestão pela margem desejada. O custo total por unidade hoje é <b>' + brl(res.baseUn) + '</b>.</p>' + RESULT_NOTE;
    var neg = res.resultadoUn < 0;
    void rs;
    return '<div class="compare">' +
      '<div class="stat"><span class="l">Custo total por unidade' + (res.taxaPct ? ' (com taxa)' : '') + '</span><strong class="num">' + brl(res.totalUn) + '</strong><small>' + (res.taxaPct ? brl(res.baseUn) + ' + taxa ' + brl(res.taxaUn) : 'ingredientes, embalagem, mão de obra…') + '</small></div>' +
      '<div class="stat price"><span class="l">Preço de venda por unidade</span><strong class="num">' + brl(res.preco) + '</strong><small>o que o cliente paga</small></div>' +
      '<div class="stat ' + (neg ? 'neg' : 'profit') + '"><span class="l">' + (neg ? 'Prejuízo estimado por unidade' : 'Resultado estimado por unidade') + '</span><strong class="num">' + brl(res.resultadoUn) + '</strong><small>' + (neg ? 'Prejuízo estimado no lote: ' : 'Resultado estimado no lote: ') + brl(res.resultadoLote) + '</small></div>' +
      '<div class="stat ' + (neg ? 'neg' : 'profit') + '"><span class="l">Margem de lucro (estimada)</span><strong class="num">' + pct(res.margem) + '</strong><small>parte do preço que sobra como resultado</small></div>' +
      '<div class="stat" style="grid-column:1/-1"><span class="l">Markup (quanto você colocou em cima do custo)</span><strong class="num">' + pct(res.markup) + ' <span style="font-size:1rem;color:var(--ink-3)">· ' + (res.mult == null ? '—' : numFmt.format(Math.round(res.mult * 100) / 100) + 'x') + '</span></strong><small>sobre o custo de ' + brl(res.baseUn) + ' (sem a taxa)</small></div></div>' + RESULT_NOTE;
  }
  function didactic(res) {
    var mine = !res.partial && res.preco !== null && res.markup !== null
      ? '<p class="notice good" style="margin-top:10px"><b>No seu cálculo:</b> markup de ' + pct(res.markup) + ' e margem de lucro de ' + pct(res.margem) + '.</p>' : '';
    return '<h3>Margem e markup: qual a diferença?</h3>' +
      '<p>São duas formas de olhar o mesmo preço. Elas parecem iguais, mas não são.</p>' +
      '<div class="bars" aria-hidden="true"><div class="bar-row"><div class="lab"><span>Exemplo: custo R$ 10,00 e venda por R$ 20,00</span></div>' +
      '<div class="bar"><i class="cost" style="width:50%">custo 50%</i><i class="gain" style="width:50%">resultado 50%</i></div></div></div>' +
      '<ul class="obs"><li><b>Markup</b> = quanto você somou ao custo. Dobrou o custo? É <b>100%</b> (ou 2,0x).</li>' +
      '<li><b>Margem de lucro</b> = quanto do preço de venda sobra como resultado. No mesmo exemplo, metade do preço sobra: <b>50%</b>, e não 100%.</li></ul>' +
      '<p class="small muted" style="margin-top:8px">Esses números do quadro são só para explicar. Na sua receita, valem os valores acima.</p>' + mine;
  }
  function showSug(html) { var el = $('#c-sugmsg'); if (el) el.innerHTML = html ? '<p class="notice warn" style="margin-top:10px">' + html + '</p>' : ''; }
  function fieldErr(field, msg) { var el = $('#err-' + field); if (el) { el.textContent = msg || ''; el.hidden = !msg; } }

  /* ================= 7. lista de compras ================= */
  function viewShopping() {
    var lotes = S().shopping.lotes;
    var picks = allRecipes().map(function (r) {
      var n = lotes[r.id] || 0;
      return '<div class="pick"><div><div class="nm">' + esc(r.nome) + '</div><div class="small muted">' + esc(r.categoriaApp) + (isOwn(r.id) ? ' · Receita própria' : '') + '</div></div>' +
        '<div class="stepper"><button type="button" class="iconbtn" data-action="lote-" data-id="' + esc(r.id) + '" aria-label="Menos um lote de ' + esc(r.nome) + '"' + (n ? '' : ' disabled') + '>−</button>' +
        '<output aria-label="Lotes de ' + esc(r.nome) + '">' + n + '</output>' +
        '<button type="button" class="iconbtn" data-action="lote+" data-id="' + esc(r.id) + '" aria-label="Mais um lote de ' + esc(r.nome) + '">+</button></div></div>';
    }).join('');
    return '<div class="page-head"><h1>Lista de compras</h1><p>Marque as receitas que vai fazer e quantos lotes de cada. A lista soma os ingredientes, diz quantas embalagens comprar e inclui as embalagens de produção.</p></div>' +
      '<div class="shop-grid stack"><div class="card"><h2>O que vai produzir?</h2><p class="hint">Use + e − para escolher os lotes.</p>' + picks + '</div>' +
      '<div class="card" id="shop-out">' + shopOut() + '</div></div>';
  }
  function shopData() {
    return C.shopping(S().shopping.lotes, function (id) { return meta(id) ? rsOf(id) : null; }, ingMap());
  }
  function packLabel(i) {
    return i.packs === null ? 'embalagem inválida' : plural(i.packs, 'embalagem', 'embalagens') + ' de ' + nf(i.ing.tamanhoEmbalagem) + ' ' + i.ing.unidade;
  }
  function problemText(p) {
    var r = meta(p.recId), nm = r ? r.nome : '';
    if (p.type === 'empty') return nm + ': receita sem ingredientes.';
    var n = lineName(p.line);
    if (p.type === 'missing-ing') return nm + ': ingrediente excluído (' + n + ').';
    if (p.type === 'bad-qty') return nm + ': quantidade de ' + n + ' não informada.';
    return nm + ': unidade incompatível em ' + n + '.';
  }
  function shopOut() {
    var sd = shopData(), sh = S().shopping;
    if (!sd.selling.length) return '<div class="empty"><strong>Sua lista está vazia</strong>Escolha pelo menos uma receita ao lado.</div>';
    var checked = sh.checked, checkedEmb = sh.checkedEmb;
    var items = sd.items.slice().sort(function (a, b) { return a.ing.categoria.localeCompare(b.ing.categoria, 'pt-BR') || a.ing.nome.localeCompare(b.ing.nome, 'pt-BR'); });
    var totalChecks = items.length + sd.embs.length;
    var done = items.filter(function (i) { return checked[i.ing.id]; }).length + sd.embs.filter(function (e) { return checkedEmb[e.recId]; }).length;
    var incomplete = sd.noPrice || sd.embNoCost || sd.problems.length;
    return '<div class="row between"><h2>Itens para comprar</h2><button type="button" class="btn small" data-action="clear-shop">Limpar lista</button></div>' +
      '<p id="shop-prog" class="small" style="margin:6px 0"><b>' + done + ' de ' + totalChecks + '</b> comprados</p><div class="progress" aria-hidden="true"><i id="shop-bar" style="width:' + (totalChecks ? done / totalChecks * 100 : 0) + '%"></i></div>' +
      '<h3 class="shop-sec">Ingredientes</h3>' +
      (items.length ? '<div>' + items.map(function (i) {
        var id = 'sc-' + i.ing.id;
        return '<div class="shop-item' + (checked[i.ing.id] ? ' done' : '') + '"><input type="checkbox" id="' + esc(id) + '" data-field="check" data-id="' + esc(i.ing.id) + '"' + (checked[i.ing.id] ? ' checked' : '') + '>' +
          '<label for="' + esc(id) + '"><span class="t">' + esc(i.ing.nome) + '</span><span class="s">Precisa de ' + nf(i.total) + ' ' + i.ing.unidade + ' → comprar ' + packLabel(i) + '</span></label>' +
          '<span class="c num">' + (i.cost === null ? '<span class="badge todo">sem preço</span>' : brl(i.cost)) + '</span></div>';
      }).join('') + '</div>' : '<p class="muted small">Nenhum ingrediente válido nas receitas escolhidas.</p>') +
      '<div class="total-line sub"><span>Total estimado de ingredientes</span><span class="num">' + brl(sd.spend) + '</span></div>' +
      (sd.noPrice ? '<p class="notice warn" style="margin-top:10px">' + (sd.noPrice > 1 ? sd.noPrice + ' itens estão sem preço' : '1 item está sem preço') + ', então o gasto é maior que o mostrado. <button type="button" class="btn ghost small" data-action="tab" data-tab="ingredientes">Informar preços</button></p>' : '') +
      (sd.problems.length ? '<div class="notice warn" style="margin-top:10px"><b>Estes itens ficaram fora da lista porque estão incompletos:</b><ul>' +
        sd.problems.map(function (p) { return '<li>' + esc(problemText(p)) + ' <button type="button" class="btn ghost small" data-action="open-recipe" data-id="' + esc(p.recId) + '">Corrigir</button></li>'; }).join('') + '</ul></div>' : '') +
      '<h3 class="shop-sec">Embalagens de produção</h3><div>' + sd.embs.map(function (e) {
        var r = meta(e.recId), id = 'se-' + e.recId;
        var qty = e.unidades !== null
          ? 'Quantidade: ' + nf(e.unidades) + ' (' + nf(e.unidades / e.lotes) + ' × ' + plural(e.lotes, 'lote', 'lotes') + ')' + (e.embUn !== null ? ' · ' + brl(e.embUn) + ' cada' : '')
          : '⚠ Rendimento não informado: não dá para saber quantas embalagens comprar.';
        var cost = e.cost !== null ? brl(e.cost) : '<span class="badge todo">' + (e.unidades === null ? 'sem rendimento' : 'sem custo') + '</span>';
        return '<div class="shop-item' + (checkedEmb[e.recId] ? ' done' : '') + '"><input type="checkbox" id="' + esc(id) + '" data-field="check-emb" data-id="' + esc(e.recId) + '"' + (checkedEmb[e.recId] ? ' checked' : '') + '>' +
          '<label for="' + esc(id) + '"><span class="t">' + esc(r.nome) + '</span><span class="s">' + esc(e.desc || 'Embalagem por unidade') + '</span><span class="s">' + qty + '</span></label>' +
          '<span class="c num">' + cost + '</span></div>' +
          (e.cost === null ? '<p class="small" style="margin:-6px 0 8px 40px"><button type="button" class="btn ghost small" data-action="to-calc" data-id="' + esc(e.recId) + '">' + (e.unidades === null ? 'Informar rendimento' : 'Informar custo da embalagem') + '</button></p>' : '');
      }).join('') + '</div>' +
      '<div class="total-line sub"><span>Total estimado de embalagens</span><span class="num">' + brl(sd.embSpend) + '</span></div>' +
      '<div class="total-line"><span>Total geral estimado' + (incomplete ? ' (incompleto)' : '') + '</span><span class="num">' + brl(sd.total) + '</span></div>' +
      (incomplete ? '<p class="small muted" style="margin-top:6px">O total real será maior: há itens sem preço, sem custo de embalagem, sem rendimento ou fora da lista.</p>' : '') +
      '<div class="row" style="margin-top:14px"><button type="button" class="btn primary" data-action="copy-shop" id="copyBtn">Copiar lista para WhatsApp</button></div>';
  }
  function shopText() {
    var sd = shopData(), sh = S().shopping, checked = sh.checked, checkedEmb = sh.checkedEmb;
    var lines = ['*Lista de compras — Doce Negócio*', '', '*Receitas:*'];
    sd.selling.forEach(function (s) { lines.push('• ' + meta(s.recId).nome + ' × ' + plural(s.lotes, 'lote', 'lotes') + (s.unidades !== null ? ' (≈ ' + nf(s.unidades) + ' ' + meta(s.recId).unidadeRendimento + ')' : '')); });
    lines.push('', '*Ingredientes:*');
    if (!sd.items.length) lines.push('(nenhum ingrediente válido)');
    sd.items.slice().sort(function (a, b) { return a.ing.nome.localeCompare(b.ing.nome, 'pt-BR'); }).forEach(function (i) {
      lines.push((checked[i.ing.id] ? '✅ ' : '⬜ ') + i.ing.nome + ' — ' + packLabel(i) + ' (precisa de ' + nf(i.total) + ' ' + i.ing.unidade + ')' + (i.cost === null ? ' — sem preço' : ' ≈ ' + brl(i.cost)));
    });
    lines.push('Subtotal ingredientes: ' + brl(sd.spend) + (sd.noPrice ? ' (+ ' + sd.noPrice + ' sem preço)' : ''));
    lines.push('', '*Embalagens de produção:*');
    sd.embs.forEach(function (e) {
      var r = meta(e.recId);
      var q = e.unidades !== null ? nf(e.unidades) + ' un' : 'quantidade a definir (rendimento não informado)';
      lines.push((checkedEmb[e.recId] ? '✅ ' : '⬜ ') + r.nome + ' — ' + (e.desc || 'Embalagem por unidade') + ': ' + q +
        (e.cost !== null ? ' × ' + brl(e.embUn) + ' ≈ ' + brl(e.cost) : (e.unidades !== null ? ' — sem custo informado' : '')));
    });
    lines.push('Subtotal embalagens: ' + brl(sd.embSpend) + (sd.embNoCost ? ' (+ ' + sd.embNoCost + ' sem custo ou sem rendimento)' : ''));
    lines.push('', '*Total geral estimado: ' + brl(sd.total) + '*' + (sd.noPrice || sd.embNoCost || sd.problems.length ? ' (incompleto)' : ''));
    if (sd.problems.length) {
      lines.push('', '⚠ Fora da lista (dados incompletos):');
      sd.problems.forEach(function (p) { lines.push('• ' + problemText(p)); });
    }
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
  function refreshShopProgress() {
    var out = $('#shop-out'); if (!out) return;
    var all = out.querySelectorAll('[data-field="check"],[data-field="check-emb"]');
    var dn = out.querySelectorAll('[data-field="check"]:checked,[data-field="check-emb"]:checked').length;
    $('#shop-prog').innerHTML = '<b>' + dn + ' de ' + all.length + '</b> comprados';
    $('#shop-bar').style.width = (all.length ? dn / all.length * 100 : 0) + '%';
  }

  /* ================= backup ================= */
  function exportBackup() {
    if (demo) return;
    var blob = new Blob([JSON.stringify({ app: 'doce-negocio', version: STATE_V, exportedAt: new Date().toISOString(), state: real }, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'doce-negocio-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('Backup salvo no seu aparelho.');
  }
  function importBackup(file) {
    if (demo) return;
    var fr = new FileReader();
    fr.onload = function () {
      var s = null;
      try { var j = JSON.parse(fr.result); s = sanitize(j && j.state ? j.state : j); } catch (e) { s = null; }
      if (!s) { toast('Esse arquivo não parece um backup do Doce Negócio.'); return; }
      confirmBox('Importar este backup vai substituir os preços, receitas próprias e listas que estão salvos agora. Continuar?', 'Importar').then(function (ok) {
        if (!ok) return;
        real = s; save(); ui.recipeId = null; ui.calcId = null; ui.editId = null; ui.draft = null;
        render(); toast('Backup importado com sucesso.');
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
      ui.recipeId = null; ui.editId = null; ui.draft = null;
      if (demo && b.dataset.tab === 'calc' && !ui.calcId) ui.calcId = DEMO_RECIPE;
      go(b.dataset.tab);
    },
    'demo-on': function () { setDemo(true); },
    'demo-off': function () { setDemo(false); },
    rcat: function (b) { ui.cat = b.dataset.cat; render(); },
    icat: function (b) { ui.icat = b.dataset.cat; render(); },
    'open-recipe': function (b) { go('receitas', { recipeId: b.dataset.id, editId: null, draft: null }); },
    'back-recipes': function () { ui.recipeId = null; render(true); },
    'to-calc': function (b) { go('calc', { calcId: b.dataset.id, recipeId: null, editId: null, draft: null }); },
    'to-shop': function (b) { addToShop(b.dataset.id); },
    fix: function (b) {
      var el = document.getElementById(b.dataset.focus);
      var inView = el && (b.dataset.focus === 'c-rend' ? ui.calcId === b.dataset.id : ui.recipeId === b.dataset.id && !ui.editId);
      if (inView) { el.focus(); if (el.scrollIntoView) el.scrollIntoView({ block: 'center' }); return; }
      go('receitas', { recipeId: b.dataset.id, editId: null, draft: null, focus: b.dataset.focus });
    },
    'rec-new': function () { go('receitas', { editId: 'new', draft: null, recipeId: null }); },
    'rec-edit': function (b) { go('receitas', { editId: b.dataset.id, draft: null }); },
    'rec-dup': function (b) { duplicateRecipe(b.dataset.id); },
    'rec-del': function (b) { deleteOwn(b.dataset.id); },
    'ed-cancel': function () { ui.editId = null; ui.draft = null; render(true); },
    'ed-add-row': function () {
      readDraft(); ui.draft.rows.push({ ing: '', qty: '', un: 'g' });
      ui.focus = 'er-ing' + (ui.draft.rows.length - 1); render();
    },
    'ed-rm-row': function (b) { readDraft(); ui.draft.rows.splice(+b.dataset.idx, 1); render(); },
    'add-line': function () {
      var id = $('#d-add').value, rs = rsOf(ui.recipeId), g = ingMap()[id];
      if (!g || rs.ingredientes.some(function (x) { return x.ingredienteId === id; })) return;
      rs.ingredientes.push({ ingredienteId: id, quantidade: null, unidade: g.unidade }); save();
      ui.focus = 'q' + (rs.ingredientes.length - 1); render();
      toast('Incluído. Agora informe a quantidade.');
    },
    'rm-line': function (b) { rsOf(ui.recipeId).ingredientes.splice(+b.dataset.idx, 1); save(); render(); },
    'reset-recipe': function () { restoreRecipe(ui.recipeId); },
    price: function (b) { priceDialog(b.dataset.id); },
    'ing-new': function () { ingForm(null); },
    'ing-edit': function (b) { ingForm(ingMap()[b.dataset.id]); },
    export: exportBackup,
    import: function () { if (!demo) $('#importFile').click(); },
    restore: function () {
      if (demo) return;
      confirmBox('Restaurar os dados padrão apaga seus preços, ingredientes novos, receitas próprias, rendimentos e listas salvos. Isso não pode ser desfeito. Dica: exporte um backup antes.', 'Restaurar', true).then(function (ok) {
        if (!ok) return; real = defaultState(); save(); ui.recipeId = null; ui.calcId = null; render(); toast('Dados padrão restaurados.');
      });
    },
    suggest: function () {
      var d = calcData();
      if (d.res.partial) { showSug('Complete as pendências acima para liberar a sugestão de preço.'); return; }
      var chk = C.suggestCheck(d.res.baseUn, d.rs.margem, d.res.taxaPct);
      if (chk.reason === 'no-margin') { showSug('Digite a margem que você quer, por exemplo 40.'); $('#c-margem').focus(); return; }
      if (chk.reason === 'no-cost') { showSug('O custo por unidade está zerado. Informe os preços e custos da receita antes de pedir uma sugestão.'); return; }
      if (chk.reason === 'too-high') {
        showSug('Não dá para sugerir um preço com margem de <b>' + pct(d.rs.margem) + '</b> e taxa de <b>' + pct(d.res.taxaPct) + '</b>: juntas somam ' + pct(d.rs.margem + d.res.taxaPct) +
          '. Como a margem e a taxa saem do próprio preço de venda, a soma precisa ficar abaixo de 100%. Diminua a margem ou a taxa.');
        return;
      }
      showSug('');
      d.rs.preco = Math.ceil(chk.price * 100 - 1e-9) / 100; save();
      $('#c-preco').value = fmtMoney(d.rs.preco); updateCalc();
    },
    'lote+': function (b) { var l = S().shopping.lotes; l[b.dataset.id] = Math.min(99, (l[b.dataset.id] || 0) + 1); save(); render(); },
    'lote-': function (b) { var l = S().shopping.lotes; l[b.dataset.id] = (l[b.dataset.id] || 0) - 1; if (l[b.dataset.id] <= 0) delete l[b.dataset.id]; save(); render(); },
    'clear-shop': function () { var sh = S().shopping; sh.lotes = {}; sh.checked = {}; sh.checkedEmb = {}; save(); render(); },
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
    if (d.dataset.dlgAction === 'ing-delete') deleteIngredient($('#ingForm').dataset.id);
  });

  /* ---------- campos ---------- */
  var CALC_FIELDS = { rend: 'rendimento', emb: 'emb', minutos: 'minutos', perdas: 'perdas', indiretos: 'indiretos', taxa: 'taxa', preco: 'preco', margem: 'margem' };
  document.addEventListener('input', function (e) {
    var t = e.target, f = t.dataset && t.dataset.field;
    if (t.id === 'rq') { ui.q = t.value; $('#rlist').innerHTML = catalogList(); return; }
    if (t.id === 'iq') { ui.iq = t.value; $('#ilist').innerHTML = ingList(); return; }
    if (!f) return;
    if (f === 'slider') {
      var p = round2(parseFloat(t.value) || 0);
      rsOf(ui.calcId).preco = p > 0 ? p : null; save();
      $('#c-preco').value = p > 0 ? fmtMoney(p) : ''; showSug(''); updateCalc(); return;
    }
    if (f === 'embDesc') { rsOf(ui.calcId).embDesc = t.value.slice(0, 80); save(); return; }
    if (f === 'hora' || CALC_FIELDS[f]) {
      var raw = t.value.trim(), v = parseNum(raw), msg = '';
      if (raw && v === null) msg = 'Digite só números, por exemplo 12,50. Valores negativos não valem.';
      if ((f === 'perdas' || f === 'taxa') && v !== null && v > C.PCT_MAX) { msg = 'O limite é ' + C.PCT_MAX + '%. Vamos considerar ' + C.PCT_MAX + '%.'; v = C.PCT_MAX; }
      if (f === 'margem' && v !== null && v >= 100) msg = 'A margem precisa ser menor que 100%.';
      if ((f === 'rend' || f === 'preco') && v === 0) { msg = f === 'rend' ? 'O rendimento precisa ser maior que zero.' : 'O preço precisa ser maior que zero.'; v = null; }
      fieldErr(f, msg);
      if (f === 'hora') S().settings.valorHora = v;
      else rsOf(ui.calcId)[CALC_FIELDS[f]] = v;
      save();
      if (f === 'rend') t.classList.toggle('miss', !v);
      if (f === 'margem' || f === 'taxa') showSug('');
      updateCalc();
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target, f = t.dataset && t.dataset.field;
    if (t.id === 'importFile') { if (t.files[0]) importBackup(t.files[0]); t.value = ''; return; }
    if (!f) return;
    if (f === 'calc-sel') { ui.calcId = t.value || null; render(); return; }
    if (f === 'ed-ing') {
      var gi = ingMap()[t.value], us = $('#er-un' + t.dataset.idx);
      if (gi && us && !C.compatible(us.value, gi.unidade)) us.value = gi.unidade;
      return;
    }
    var rs = ui.recipeId ? rsOf(ui.recipeId) : null;
    if (f === 'd-rend' && rs) {
      var v = parseNum(t.value);
      if (t.value.trim() && !(v > 0)) toast('O rendimento precisa ser um número maior que zero.');
      rs.rendimento = v && v > 0 ? v : null; save();
      t.classList.toggle('miss', !rs.rendimento); refreshDetail(); return;
    }
    if (f === 'd-embDesc' && rs) { rs.embDesc = t.value.trim().slice(0, 80); save(); return; }
    if (f === 'd-emb' && rs) {
      var ev = parseNum(t.value);
      if (t.value.trim() && ev === null) { toast('Custo da embalagem: digite só números, por exemplo 1,50.'); t.value = fmtMoney(rs.emb); return; }
      rs.emb = ev; save(); return;
    }
    if (f === 'line-qty' && rs) {
      var q = parseNum(t.value), line = rs.ingredientes[+t.dataset.idx];
      if (!line) return;
      if (t.value.trim() && !(q > 0)) toast('A quantidade precisa ser um número maior que zero.');
      line.quantidade = q > 0 ? q : null; save(); refreshDetail(); return;
    }
    if (f === 'line-unit' && rs) {
      var ln = rs.ingredientes[+t.dataset.idx]; if (!ln) return;
      ln.unidade = C.normUnit(t.value) || ln.unidade; save(); refreshDetail(); return;
    }
    if (f === 'line-sub' && rs) {
      var l2 = rs.ingredientes[+t.dataset.idx], ng = ingMap()[t.value];
      if (!l2 || !ng) return;
      if (rs.ingredientes.some(function (x) { return x.ingredienteId === ng.id; })) { toast('Esse ingrediente já está na receita.'); return; }
      l2.ingredienteId = ng.id; delete l2.nomeRef;
      save(); render();
      toast(C.compatible(l2.unidade, ng.unidade) ? 'Ingrediente substituído. Confira a quantidade.' : 'Substituído. Ajuste a unidade: ' + ng.nome + ' é comprado em ' + ng.unidade + '.');
      return;
    }
    if (f === 'ing-size' || f === 'ing-price') {
      var g = ingMap()[t.dataset.id], n = parseNum(t.value);
      if (!g) return;
      if (f === 'ing-size') {
        if (!n || n <= 0) { t.value = fmtIn(g.tamanhoEmbalagem); toast('O tamanho da embalagem precisa ser um número maior que zero.'); return; }
        g.tamanhoEmbalagem = n;
      } else {
        if (t.value.trim() && n === null) { t.value = fmtMoney(g.precoCompra); toast('O preço precisa ser um número, por exemplo 12,90.'); return; }
        g.precoCompra = n; t.classList.toggle('miss', n == null);
      }
      save();
      var uc = $('[data-uc="' + t.dataset.id + '"]'); if (uc) uc.innerHTML = ucText(g);
      var pr = $('#i-progress');
      if (pr) { var all = S().ingredients, k = all.filter(function (x) { return C.unitCost(x) !== null; }).length; pr.innerHTML = progressText(k, all.length); pr.classList.toggle('good', k === all.length); }
      return;
    }
    if (f === 'check' || f === 'check-emb') {
      var ck = f === 'check' ? S().shopping.checked : S().shopping.checkedEmb;
      if (t.checked) ck[t.dataset.id] = true; else delete ck[t.dataset.id];
      save(); t.closest('.shop-item').classList.toggle('done', t.checked);
      refreshShopProgress();
    }
  });
  /* formata o texto do campo em pt-BR ao sair (só a exibição; o estado guarda o número exato):
     dinheiro "1234.5" → "1.234,50"; quantidade "1234" → "1.234"; decimal "12.5" → "12,5" */
  document.addEventListener('focusout', function (e) {
    var t = e.target;
    if (!t.matches || !t.matches('input[inputmode="decimal"]')) return;
    var n = parseNum(t.value);
    if (t.value.trim() !== '' && n != null) t.value = t.dataset.fmt === 'money' ? fmtMoney(n) : fmtIn(n);
  });

  /* ---------- formulários ---------- */
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (form.id === 'recForm') { e.preventDefault(); saveDraft(); return; }
    if (form.id === 'ingForm') {
      e.preventDefault();
      var el = form.elements, nome = el.nome.value.trim(), tam = parseNum(el.tam.value), preco = parseNum(el.preco.value);
      var err = $('#f-err'), bad = !nome ? 'Escreva o nome do ingrediente.' : (!tam || tam <= 0) ? 'Informe o tamanho da embalagem (maior que zero).' : (el.preco.value.trim() && preco == null) ? 'O preço precisa ser um número, por exemplo 12,90.' : '';
      if (bad) { err.textContent = bad; err.hidden = false; return; }
      var id = form.dataset.id, s = S();
      var data = { nome: nome.slice(0, 120), categoria: el.categoria.value.trim().slice(0, 60) || 'Outros', unidade: el.unidade.value, tamanhoEmbalagem: tam, precoCompra: preco };
      var cur = id ? ingMap()[id] : null;
      if (cur) {
        var unitChanged = cur.unidade !== data.unidade;
        Object.assign(cur, data);
        if (unitChanged && recipesUsing(id).length) toast('Unidade alterada. Confira as receitas que usam este ingrediente.');
        else toast('Ingrediente atualizado.');
      } else {
        s.ingredients.push(Object.assign({ id: newId('ing_u_') }, data));
        toast('Ingrediente cadastrado.');
      }
      save(); closeDialog(); render();
    }
    if (form.id === 'priceForm') {
      e.preventDefault();
      var tam2 = parseNum($('#pf-tam').value), pr2 = parseNum($('#pf-preco').value), er = $('#pf-err');
      if (!tam2 || tam2 <= 0) { er.textContent = 'Informe o tamanho da embalagem (maior que zero).'; er.hidden = false; return; }
      if (pr2 == null) { er.textContent = 'Informe o preço, por exemplo 12,90.'; er.hidden = false; return; }
      var g2 = ingMap()[form.dataset.id]; if (!g2) { closeDialog(); return; }
      g2.tamanhoEmbalagem = tam2; g2.precoCompra = pr2;
      save(); closeDialog();
      if (ui.tab === 'calc') updateCalc(); else if (ui.tab === 'receitas' && ui.recipeId) refreshDetail(); else render();
      toast('Preço salvo.');
    }
  });

  /* ================= tutorial de primeiro acesso ================= */
  var TUT_KEY = 'dn_tutorial_v3_seen'; // chave própria: fora do estado, do backup e do modo exemplo
  var TUT_STEPS = [
    { t: '1. Cadastre seus ingredientes', p: 'Informe o preço pago e o tamanho da embalagem uma única vez. O app calcula o custo de cada grama ou unidade.', icon: TABS[2].icon },
    { t: '2. Escolha ou crie suas receitas', p: 'Use as 14 fichas-base editáveis do catálogo ou cadastre suas próprias receitas.', icon: TABS[0].icon },
    { t: '3. Informe rendimento e custos extras', p: 'Coloque quantas unidades a receita rende, embalagens, seu tempo de preparo, perdas e taxas.', icon: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>' },
    { t: '4. Simule seu preço e monte as compras', p: 'Descubra o preço de venda (entendendo a diferença entre Margem e Markup) e gere sua lista de compras para o WhatsApp.', icon: TABS[3].icon }
  ];
  var tutStep = 0;
  function tutSeen() { try { return localStorage.getItem(TUT_KEY) === '1'; } catch (e) { return false; } }
  function tutMarkSeen() { try { localStorage.setItem(TUT_KEY, '1'); } catch (e) { /* sem armazenamento: só não lembra */ } }
  function tutRender() {
    var d = $('#tutorial'); if (!d) return;
    var st = TUT_STEPS[tutStep], last = tutStep === TUT_STEPS.length - 1;
    d.innerHTML = '<div class="tut">' +
      '<div class="tut-top"><span class="tut-count" aria-live="polite">' + (tutStep + 1) + ' de ' + TUT_STEPS.length + '</span>' +
      '<button type="button" class="tut-skip" data-action="tut-close">Pular tutorial</button></div>' +
      '<div class="tut-ico" aria-hidden="true"><svg viewBox="0 0 24 24">' + st.icon + '</svg></div>' +
      '<h2 id="tut-title">' + esc(st.t) + '</h2><p>' + esc(st.p) + '</p>' +
      '<div class="tut-dots" aria-hidden="true">' + TUT_STEPS.map(function (_, i) { return '<i' + (i === tutStep ? ' class="on"' : '') + '></i>'; }).join('') + '</div>' +
      '<div class="tut-nav">' +
      (tutStep > 0 ? '<button type="button" class="btn" data-action="tut-prev">Anterior</button>' : '') +
      (last ? '<button type="button" class="btn primary" data-action="tut-close" id="tut-main">Começar a usar</button>'
        : '<button type="button" class="btn primary" data-action="tut-next" id="tut-main">Próximo</button>') +
      '</div></div>';
    var m = $('#tut-main'); if (m) m.focus();
  }
  function tutOpen() {
    var d = $('#tutorial'); if (!d) return;
    tutStep = 0; tutRender();
    if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
    var m = $('#tut-main'); if (m) m.focus();
  }
  function tutClose() { var d = $('#tutorial'); tutMarkSeen(); if (d && d.open) d.close(); }
  actions['tut-open'] = tutOpen;
  actions['tut-close'] = tutClose;
  actions['tut-next'] = function () { if (tutStep < TUT_STEPS.length - 1) { tutStep++; tutRender(); } };
  actions['tut-prev'] = function () { if (tutStep > 0) { tutStep--; tutRender(); } };
  (function () {
    var d = $('#tutorial'); if (!d) return;
    d.addEventListener('close', tutMarkSeen); // Esc também conta como "visto"
    d.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') actions['tut-next']();
      if (e.key === 'ArrowLeft') actions['tut-prev']();
    });
  })();

  /* ================= início ================= */
  render();
  if (!tutSeen()) tutOpen();
})();
