/* 머니체크 랩 — 신용카드 등 사용금액 소득공제 계산 엔진
   근거: 조세특례제한법 제126조의2(시행 2026. 9. 18.), 국세청 연말정산 안내
   2026년 사용분 기준. 국세청 안내의 공제대상금액 산식을 그대로 옮겼습니다. */
var MCL = (function () {
  var CULTURE_LIMIT_GROSS = 70000000; // 문화체육 30% 공제는 총급여 7천만원 이하
  var THRESHOLD_RATE = 0.25;

  function clampMoney(n) {
    n = Number(n);
    if (!isFinite(n) || n < 0) return 0;
    return Math.round(n);
  }

  function baseLimit(gross, children) {
    var c = Math.max(0, Math.min(2, Math.floor(Number(children) || 0)));
    if (gross <= CULTURE_LIMIT_GROSS) {
      return c === 0 ? 3000000 : (c === 1 ? 3500000 : 4000000);
    }
    return c === 0 ? 2500000 : (c === 1 ? 2750000 : 3000000);
  }

  function extraLimit(gross) {
    return gross <= CULTURE_LIMIT_GROSS ? 3000000 : 2000000;
  }

  function calc(input) {
    var gross = clampMoney(input.gross);
    var card = clampMoney(input.card);
    var debit = clampMoney(input.debit);
    var market = clampMoney(input.market);
    var transit = clampMoney(input.transit);
    var cultureIn = clampMoney(input.culture);
    var children = Math.max(0, Math.floor(Number(input.children) || 0));
    var taxRate = Number(input.taxRate);
    if (!isFinite(taxRate) || taxRate < 0) taxRate = 0.15;

    // 총급여 7천만원 초과자는 문화체육 우대(30%)가 없어 일반 사용분으로 합산합니다.
    var culture = gross <= CULTURE_LIMIT_GROSS ? cultureIn : 0;
    if (gross > CULTURE_LIMIT_GROSS) card += cultureIn;

    var threshold = Math.round(gross * THRESHOLD_RATE);
    var totalUse = card + debit + culture + market + transit;

    // 최저사용금액(총급여 25%)은 공제율이 낮은 순서로 채웁니다: 신용 → 체크·현금·문화체육 → 전통시장·대중교통
    var remaining = threshold;
    var usedCard = Math.min(card, remaining);
    remaining -= usedCard;

    var debitGroup = debit + culture;
    var usedDebitGroup = Math.min(debitGroup, remaining);
    remaining -= usedDebitGroup;
    var debitRatio = debitGroup > 0 ? (debitGroup - usedDebitGroup) / debitGroup : 0;
    var debitTaxable = debit * debitRatio;
    var cultureTaxable = culture * debitRatio;

    var specialGroup = market + transit;
    var usedSpecialGroup = Math.min(specialGroup, remaining);
    var specialRatio = specialGroup > 0 ? (specialGroup - usedSpecialGroup) / specialGroup : 0;
    var marketTaxable = market * specialRatio;
    var transitTaxable = transit * specialRatio;

    var cardTaxable = card - usedCard;

    var partCard = cardTaxable * 0.15;
    var partDebit = debitTaxable * 0.30;
    var partCulture = cultureTaxable * 0.30;
    var partMarket = marketTaxable * 0.40;
    var partTransit = transitTaxable * 0.40;
    var raw = partCard + partDebit + partCulture + partMarket + partTransit;

    var limitBase = baseLimit(gross, children);
    var base = Math.min(raw, limitBase);
    var overflow = Math.max(0, raw - limitBase);
    var extraEligible = partMarket + partTransit + partCulture;
    var limitExtra = extraLimit(gross);
    var extra = Math.min(overflow, extraEligible, limitExtra);
    var total = base + extra;
    var saving = total * taxRate * 1.1; // 소득세 + 지방소득세 10%

    return {
      gross: gross, children: children, taxRate: taxRate,
      threshold: threshold, totalUse: totalUse, overThreshold: Math.max(0, totalUse - threshold),
      card: card, debit: debit, culture: culture, market: market, transit: transit,
      cardTaxable: cardTaxable, debitTaxable: debitTaxable, cultureTaxable: cultureTaxable,
      marketTaxable: marketTaxable, transitTaxable: transitTaxable,
      partCard: partCard, partDebit: partDebit, partCulture: partCulture,
      partMarket: partMarket, partTransit: partTransit,
      raw: raw, limitBase: limitBase, base: base, overflow: overflow,
      extraEligible: extraEligible, limitExtra: limitExtra, extra: extra,
      total: total, saving: saving,
      capped: raw >= limitBase, limitFilled: base >= limitBase && overflow > 0
    };
  }

  /* 12월 남은 지출을 어떤 수단으로 쓸지 비교합니다. */
  function project(input, spend) {
    spend = clampMoney(spend);
    var now = calc(input);
    var asDebit = calc(Object.assign({}, input, { debit: clampMoney(input.debit) + spend }));
    var asCard = calc(Object.assign({}, input, { card: clampMoney(input.card) + spend }));
    var asMarket = calc(Object.assign({}, input, { market: clampMoney(input.market) + spend }));
    var best = Math.max(asDebit.total, asCard.total, asMarket.total);
    return {
      spend: spend, now: now,
      asDebit: asDebit, asCard: asCard, asMarket: asMarket,
      addDebit: asDebit.total - now.total,
      addCard: asCard.total - now.total,
      addMarket: asMarket.total - now.total,
      best: best, bestGain: best - now.total
    };
  }

  return { calc: calc, project: project, baseLimit: baseLimit, extraLimit: extraLimit };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MCL;
