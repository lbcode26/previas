/* Doce Negócio — funções puras de cálculo (sem acesso ao DOM). */
(function (root) {
  'use strict';

  var num = function (v) { return (typeof v === 'number' && isFinite(v)) ? v : 0; };
  var has = function (v) { return typeof v === 'number' && isFinite(v); };

  /** Custo por g/ml/un do ingrediente, ou null se faltar preço/embalagem. */
  function unitCost(ing) {
    if (!ing || !has(ing.precoCompra) || !has(ing.tamanhoEmbalagem) || ing.tamanhoEmbalagem <= 0) return null;
    return ing.precoCompra / ing.tamanhoEmbalagem;
  }

  /**
   * Calcula todos os custos de uma receita.
   * rs: { rendimento, ingredientes:[{ingredienteId,quantidade}], emb, minutos, perdas, indiretos, taxa }
   * ingMap: { id: ingrediente }   settings: { valorHora }   preco: preço de venda por unidade (ou null)
   */
  function compute(rs, ingMap, settings, preco) {
    var lines = (rs.ingredientes || []).map(function (it) {
      var ing = ingMap[it.ingredienteId];
      var uc = unitCost(ing);
      var qty = num(it.quantidade);
      return { item: it, ing: ing, qty: qty, cost: uc === null ? null : uc * qty };
    });
    var ingTotal = 0, missing = 0;
    lines.forEach(function (l) { if (l.cost === null) missing++; else ingTotal += l.cost; });

    var rend = has(rs.rendimento) && rs.rendimento > 0 ? rs.rendimento : null;
    var embLote = rend ? num(rs.emb) * rend : null;
    var perdaVal = (ingTotal + num(embLote)) * num(rs.perdas) / 100;
    var mao = num(rs.minutos) / 60 * num((settings || {}).valorHora);
    var ind = num(rs.indiretos);
    var baseLote = ingTotal + num(embLote) + perdaVal + mao + ind;
    var baseUn = rend ? baseLote / rend : null;

    var r = {
      lines: lines, ingTotal: ingTotal, missing: missing, partial: missing > 0,
      rend: rend, ingUn: rend ? ingTotal / rend : null,
      embUn: num(rs.emb), embLote: embLote, perdaVal: perdaVal, mao: mao, ind: ind,
      baseLote: baseLote, baseUn: baseUn, taxaPct: num(rs.taxa),
      preco: has(preco) && preco > 0 ? preco : null,
      taxaUn: null, totalUn: null, lucroUn: null, lucroLote: null, margem: null, markup: null, mult: null
    };
    if (r.preco !== null && baseUn !== null) {
      r.taxaUn = r.preco * r.taxaPct / 100;
      r.totalUn = baseUn + r.taxaUn;
      r.lucroUn = r.preco - r.totalUn;
      r.lucroLote = r.lucroUn * rend;
      r.margem = r.lucroUn / r.preco * 100;
      r.markup = baseUn > 0 ? (r.preco - baseUn) / baseUn * 100 : null;
      r.mult = baseUn > 0 ? r.preco / baseUn : null;
    }
    return r;
  }

  /** Preço de venda que entrega a margem desejada (já descontando a taxa). null se impossível. */
  function suggestPrice(baseUn, margemPct, taxaPct) {
    if (!has(baseUn) || baseUn <= 0 || !has(margemPct)) return null;
    var d = 1 - (margemPct + num(taxaPct)) / 100;
    return d > 0 ? baseUn / d : null;
  }

  /**
   * Agrega ingredientes da lista de compras.
   * lotes: { recId: n }; getRS(recId) -> rs; ingMap
   */
  function shopping(lotes, getRS, ingMap) {
    var acc = {}, selling = [];
    Object.keys(lotes).forEach(function (rid) {
      var n = lotes[rid];
      if (!n || n < 1) return;
      var rs = getRS(rid);
      if (!rs) return;
      rs.ingredientes.forEach(function (it) {
        acc[it.ingredienteId] = (acc[it.ingredienteId] || 0) + num(it.quantidade) * n;
      });
      selling.push({ recId: rid, lotes: n, unidades: has(rs.rendimento) && rs.rendimento > 0 ? rs.rendimento * n : null });
    });
    var items = Object.keys(acc).map(function (id) {
      var ing = ingMap[id];
      if (!ing) return null;
      var packs = ing.tamanhoEmbalagem > 0 ? Math.ceil(Math.round(acc[id] * 1e6) / 1e6 / ing.tamanhoEmbalagem) : null;
      var cost = (packs !== null && has(ing.precoCompra)) ? packs * ing.precoCompra : null;
      return { ing: ing, total: acc[id], packs: packs, cost: cost };
    }).filter(Boolean);
    var spend = 0, noPrice = 0;
    items.forEach(function (i) { if (i.cost === null) noPrice++; else spend += i.cost; });
    return { items: items, spend: spend, noPrice: noPrice, selling: selling };
  }

  var api = { unitCost: unitCost, compute: compute, suggestPrice: suggestPrice, shopping: shopping };
  root.Calc = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
