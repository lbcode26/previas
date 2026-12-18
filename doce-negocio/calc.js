/* Doce Negócio — funções puras de cálculo (sem acesso ao DOM). */
(function (root) {
  'use strict';

  var has = function (v) { return typeof v === 'number' && isFinite(v); };
  var num = function (v) { return has(v) ? v : 0; };

  /* ---------------- números ---------------- */
  /**
   * Lê número digitado no formato brasileiro ou com ponto.
   * Aceita "12", "12,5", "12.5", "1.234,50", "1.234.567", ",5" e prefixo "R$" / sufixo "%".
   * Vazio, texto, NaN, Infinity ou negativo → null.
   */
  function parseNum(v) {
    if (typeof v === 'number') return has(v) && v >= 0 ? v : null;
    var s = String(v == null ? '' : v).replace(/R\$|%|\s/gi, '');
    if (!s || /^-/.test(s)) return null;
    if (s.indexOf(',') >= 0) {
      if (!/^(\d{1,3}(\.\d{3})+|\d*)(,\d*)?$/.test(s) || !/\d/.test(s)) return null;
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) {
      s = s.replace(/\./g, '');
    } else if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) {
      return null;
    }
    var n = Number(s);
    return has(n) && n >= 0 ? n : null;
  }

  var PCT_MAX = 95;
  /** Percentual seguro entre 0 e 95. Valor inválido → 0. */
  function clampPct(v) { return has(v) ? Math.min(PCT_MAX, Math.max(0, v)) : 0; }

  /* ---------------- unidades ---------------- */
  var UNITS = {
    g: { dim: 'massa', f: 1 }, kg: { dim: 'massa', f: 1000 },
    ml: { dim: 'volume', f: 1 }, l: { dim: 'volume', f: 1000 },
    un: { dim: 'contagem', f: 1 }
  };
  var UNIT_LIST = ['g', 'kg', 'ml', 'l', 'un'];
  function normUnit(u) { u = String(u == null ? '' : u).trim().toLowerCase(); return UNITS[u] ? u : null; }
  /** Converte qty de "from" para "to". Unidades incompatíveis (ex.: g → un, ml → g) → null. */
  function convert(qty, from, to) {
    var a = UNITS[normUnit(from)], b = UNITS[normUnit(to)];
    if (!a || !b || a.dim !== b.dim || !has(qty)) return null;
    return qty * a.f / b.f;
  }
  function compatible(from, to) {
    var a = UNITS[normUnit(from)], b = UNITS[normUnit(to)];
    return !!(a && b && a.dim === b.dim);
  }

  /** Custo por g/ml/un do ingrediente, ou null se faltar preço/embalagem válida. */
  function unitCost(ing) {
    if (!ing || !has(ing.precoCompra) || ing.precoCompra < 0 || !has(ing.tamanhoEmbalagem) || ing.tamanhoEmbalagem <= 0) return null;
    return ing.precoCompra / ing.tamanhoEmbalagem;
  }

  /**
   * Analisa uma linha de ingrediente da receita.
   * status: 'ok' | 'missing-ing' | 'bad-qty' | 'bad-unit' | 'no-price'
   */
  function analyzeLine(it, ingMap) {
    var ing = ingMap[it.ingredienteId] || null;
    var unit = normUnit(it.unidade) || (ing ? ing.unidade : null);
    var qtyOk = has(it.quantidade) && it.quantidade > 0;
    var r = { item: it, ing: ing, unit: unit, qty: qtyOk ? it.quantidade : null, baseQty: null, cost: null, status: 'ok' };
    if (!ing) { r.status = 'missing-ing'; return r; }
    if (!qtyOk) { r.status = 'bad-qty'; return r; }
    var bq = convert(it.quantidade, unit, ing.unidade);
    if (bq === null) { r.status = 'bad-unit'; return r; }
    r.baseQty = bq;
    var uc = unitCost(ing);
    if (uc === null) { r.status = 'no-price'; return r; }
    r.cost = uc * bq;
    return r;
  }

  /**
   * Calcula todos os custos de uma receita.
   * rs: { rendimento, ingredientes:[{ingredienteId,quantidade,unidade}], emb, minutos, perdas, indiretos, taxa }
   * ingMap: { id: ingrediente }   settings: { valorHora }   preco: preço de venda por unidade (ou null)
   * Se houver qualquer pendência (issues), o cálculo é PARCIAL: resultado, margem e markup ficam null.
   */
  function compute(rs, ingMap, settings, preco) {
    rs = rs || {};
    var lines = (rs.ingredientes || []).map(function (it) { return analyzeLine(it, ingMap || {}); });
    var issues = [];
    var ingTotal = 0;
    if (!lines.length) issues.push({ type: 'empty' });
    lines.forEach(function (l, i) {
      if (l.status === 'ok') ingTotal += l.cost;
      else issues.push({ type: l.status, idx: i, ingredienteId: l.item.ingredienteId, line: l });
    });
    var rend = has(rs.rendimento) && rs.rendimento > 0 ? rs.rendimento : null;
    if (!rend) issues.push({ type: 'no-rend' });

    var embUn = has(rs.emb) && rs.emb >= 0 ? rs.emb : 0;
    var embLote = rend ? embUn * rend : 0;
    var perdasPct = clampPct(rs.perdas), taxaPct = clampPct(rs.taxa);
    var perdaVal = (ingTotal + embLote) * perdasPct / 100;
    var mao = (has(rs.minutos) && rs.minutos > 0 ? rs.minutos : 0) / 60 * (has((settings || {}).valorHora) && settings.valorHora > 0 ? settings.valorHora : 0);
    var ind = has(rs.indiretos) && rs.indiretos > 0 ? rs.indiretos : 0;
    var baseLote = ingTotal + embLote + perdaVal + mao + ind;
    var baseUn = rend ? baseLote / rend : null;
    var partial = issues.length > 0;

    var r = {
      lines: lines, issues: issues, partial: partial,
      missing: issues.filter(function (x) { return x.type === 'no-price'; }).length,
      ingTotal: ingTotal, rend: rend, ingUn: rend ? ingTotal / rend : null,
      embUn: embUn, embLote: embLote, perdasPct: perdasPct, perdaVal: perdaVal, mao: mao, ind: ind,
      baseLote: baseLote, baseUn: baseUn, taxaPct: taxaPct,
      preco: has(preco) && preco > 0 ? preco : null,
      taxaUn: null, totalUn: null, resultadoUn: null, resultadoLote: null, margem: null, markup: null, mult: null
    };
    if (!partial && r.preco !== null && baseUn !== null) {
      r.taxaUn = r.preco * taxaPct / 100;
      r.totalUn = baseUn + r.taxaUn;
      r.resultadoUn = r.preco - r.totalUn;
      r.resultadoLote = r.resultadoUn * rend;
      r.margem = r.resultadoUn / r.preco * 100;
      r.markup = baseUn > 0 ? (r.preco - baseUn) / baseUn * 100 : null;
      r.mult = baseUn > 0 ? r.preco / baseUn : null;
    }
    return r;
  }

  /**
   * Verifica se dá para sugerir preço. Retorna { price, reason }.
   * reason: 'ok' | 'no-cost' | 'no-margin' | 'too-high'
   */
  function suggestCheck(baseUn, margemPct, taxaPct) {
    if (!has(baseUn) || baseUn <= 0) return { price: null, reason: 'no-cost' };
    if (!has(margemPct) || margemPct < 0) return { price: null, reason: 'no-margin' };
    var t = has(taxaPct) && taxaPct > 0 ? taxaPct : 0;
    if (t > PCT_MAX) return { price: null, reason: 'too-high' };
    var d = 1 - (margemPct + t) / 100;
    if (!(d > 0)) return { price: null, reason: 'too-high' };
    var p = baseUn / d;
    return has(p) && p > 0 ? { price: p, reason: 'ok' } : { price: null, reason: 'too-high' };
  }
  /** Preço de venda que entrega a margem desejada (já descontando a taxa). null se impossível (ex.: margem + taxa >= 100%). */
  function suggestPrice(baseUn, margemPct, taxaPct) { return suggestCheck(baseUn, margemPct, taxaPct).price; }

  /**
   * Monta a lista de compras.
   * lotes: { recId: n }; getRS(recId) -> rs (ou null); ingMap
   * Retorna ingredientes agregados, embalagens de produção, problemas e totais.
   */
  function shopping(lotes, getRS, ingMap) {
    var acc = {}, selling = [], problems = [], embs = [];
    Object.keys(lotes || {}).forEach(function (rid) {
      var n = lotes[rid];
      if (!has(n) || n < 1) return;
      var rs = getRS(rid);
      if (!rs) return;
      (rs.ingredientes || []).forEach(function (it) {
        var l = analyzeLine(it, ingMap);
        if (l.status === 'missing-ing' || l.status === 'bad-qty' || l.status === 'bad-unit') {
          problems.push({ recId: rid, type: l.status, ingredienteId: it.ingredienteId, line: l });
          return;
        }
        acc[it.ingredienteId] = (acc[it.ingredienteId] || 0) + l.baseQty * n;
      });
      if (!(rs.ingredientes || []).length) problems.push({ recId: rid, type: 'empty' });
      var rend = has(rs.rendimento) && rs.rendimento > 0 ? rs.rendimento : null;
      var unidades = rend ? rend * n : null;
      var embUn = has(rs.emb) && rs.emb >= 0 ? rs.emb : null;
      selling.push({ recId: rid, lotes: n, unidades: unidades });
      embs.push({
        recId: rid, lotes: n, unidades: unidades, desc: typeof rs.embDesc === 'string' ? rs.embDesc.trim() : '',
        embUn: embUn, cost: (unidades !== null && embUn !== null) ? unidades * embUn : null
      });
    });
    var items = Object.keys(acc).map(function (id) {
      var ing = ingMap[id];
      if (!ing) return null;
      var total = Math.round(acc[id] * 1e6) / 1e6;
      var packs = has(ing.tamanhoEmbalagem) && ing.tamanhoEmbalagem > 0 ? Math.ceil(total / ing.tamanhoEmbalagem - 1e-9) : null;
      var cost = (packs !== null && has(ing.precoCompra)) ? packs * ing.precoCompra : null;
      return { ing: ing, total: total, packs: packs, cost: cost };
    }).filter(Boolean);
    var spend = 0, noPrice = 0, embSpend = 0, embNoCost = 0;
    items.forEach(function (i) { if (i.cost === null) noPrice++; else spend += i.cost; });
    embs.forEach(function (e) { if (e.cost === null) embNoCost++; else embSpend += e.cost; });
    return {
      items: items, spend: spend, noPrice: noPrice, selling: selling, problems: problems,
      embs: embs, embSpend: embSpend, embNoCost: embNoCost, total: spend + embSpend
    };
  }

  var api = {
    parseNum: parseNum, clampPct: clampPct, PCT_MAX: PCT_MAX,
    UNIT_LIST: UNIT_LIST, normUnit: normUnit, convert: convert, compatible: compatible,
    unitCost: unitCost, analyzeLine: analyzeLine, compute: compute,
    suggestCheck: suggestCheck, suggestPrice: suggestPrice, shopping: shopping
  };
  root.Calc = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
