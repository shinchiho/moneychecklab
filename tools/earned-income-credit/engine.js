/* 머니체크 랩 — 근로장려금·자녀장려금 진단 엔진
   근거: 조세특례제한법 제100조의2~제100조의7, 같은 법 시행령 별표 11, 국세청 2026년 근로·자녀장려금 안내
   대상: 2025년 귀속분(2026년 신청·지급). 2027년 귀속분 확대는 개정안이라 계산에 넣지 않습니다. */
var MCL = (function () {
  var HOUSE = {
    single: { name: '단독가구', max: 1650000, flatStart: 4000000, flatEnd: 9000000, limit: 22000000 },
    singleEarner: { name: '홑벌이가구', max: 2850000, flatStart: 7000000, flatEnd: 14000000, limit: 32000000 },
    dual: { name: '맞벌이가구', max: 3300000, flatStart: 8000000, flatEnd: 17000000, limit: 44000000 }
  };
  var ASSET_LIMIT = 240000000;   // 재산 2억 4천만원 미만
  var ASSET_HALF = 170000000;    // 1억 7천만원 이상이면 50%
  var CHILD_INCOME_LIMIT = 70000000;
  var CHILD_MAX = 1000000;
  var CHILD_MIN = 500000;
  var CHILD_FLAT_END = { singleEarner: 21000000, dual: 25000000 };

  function num(n) {
    n = Number(n);
    return isFinite(n) && n >= 0 ? n : 0;
  }

  function floor10(n) { return Math.floor(n / 10) * 10; }

  /* 산식: 점증 = 최대액 × 소득 ÷ 점증구간 끝, 평탄 = 최대액, 점감 = 최대액 − (소득 − 평탄끝) × 최대액 ÷ 점감구간 길이 */
  function eitcRaw(type, income) {
    var h = HOUSE[type];
    if (!h) return 0;
    if (income >= h.limit) return 0;
    if (income < h.flatStart) return floor10(h.max * income / h.flatStart);
    if (income <= h.flatEnd) return h.max;
    return floor10(h.max - (income - h.flatEnd) * h.max / (h.limit - h.flatEnd));
  }

  function eitcPhase(type, income) {
    var h = HOUSE[type];
    if (!h) return 'none';
    if (income >= h.limit) return 'none';
    if (income < h.flatStart) return 'rise';
    if (income <= h.flatEnd) return 'flat';
    return 'fall';
  }

  /* 산정액이 작을 때의 결정 규칙(조특법 제100조의7 제3항) */
  function eitcDecided(type, income) {
    var phase = eitcPhase(type, income);
    var v = eitcRaw(type, income);
    if (phase === 'none') return 0;
    if (v < 15000) return 0;
    if (phase === 'rise' && v < 100000) return 100000;
    if (phase === 'fall' && v < 30000) return 30000;
    return v;
  }

  function childPerChild(type, income) {
    if (type === 'single') return 0;
    if (income >= CHILD_INCOME_LIMIT) return 0;
    var flatEnd = CHILD_FLAT_END[type];
    if (income <= flatEnd) return CHILD_MAX;
    return floor10(CHILD_MAX - (income - flatEnd) * (CHILD_MAX - CHILD_MIN) / (CHILD_INCOME_LIMIT - flatEnd));
  }

  function calc(input) {
    var type = input.type || 'single';
    var income = num(input.income);
    var asset = num(input.asset);
    var children = Math.min(10, Math.floor(num(input.children)));
    var h = HOUSE[type];

    var overIncome = income >= h.limit;
    var overAsset = asset >= ASSET_LIMIT;
    var half = !overAsset && asset >= ASSET_HALF;
    var factor = overAsset ? 0 : (half ? 0.5 : 1);

    var eitcBase = overIncome ? 0 : eitcDecided(type, income);
    var childBase = 0;
    if (!overIncome && type !== 'single' && children > 0) {
      childBase = childPerChild(type, income) * children;
    }
    var eitc = floor10(eitcBase * factor);
    var child = floor10(childBase * factor);

    return {
      type: type, houseName: h.name, income: income, asset: asset, children: children,
      limit: h.limit, max: h.max, flatStart: h.flatStart, flatEnd: h.flatEnd,
      phase: eitcPhase(type, income), overIncome: overIncome,
      overAsset: overAsset, half: half, factor: factor,
      eitcBase: eitcBase, childBase: childBase, eitc: eitc, child: child,
      total: eitc + child,
      childPer: type === 'single' ? 0 : childPerChild(type, income),
      eligible: !overIncome && !overAsset,
      dualBelowMin: type === 'dual' && income < 6000000
    };
  }

  return { calc: calc, eitcRaw: eitcRaw, eitcPhase: eitcPhase, HOUSES: HOUSE };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MCL;
