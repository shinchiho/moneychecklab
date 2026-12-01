/* 머니체크 랩 — 퇴직금·미사용 연차수당 계산 엔진
   근거: 근로자퇴직급여 보장법 제4조·제8조, 근로기준법 제2조·제60조, 같은 법 시행령 제6조
   평균임금 = 퇴직 전 3개월 임금총액 ÷ 그 기간의 총일수, 통상임금보다 적으면 통상임금을 씁니다. */
var MCL = (function () {
  var DAY = 86400000;

  function toDate(s) {
    if (!s) return null;
    var p = String(s).split('-');
    if (p.length !== 3) return null;
    var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
    return isNaN(d.getTime()) ? null : d;
  }

  function addMonthsClamped(d, months) {
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + months;
    var targetY = y + Math.floor(m / 12);
    var targetM = ((m % 12) + 12) % 12;
    var lastDay = new Date(Date.UTC(targetY, targetM + 1, 0)).getUTCDate();
    var day = Math.min(d.getUTCDate(), lastDay);
    return new Date(Date.UTC(targetY, targetM, day));
  }

  function num(n) {
    n = Number(n);
    return isFinite(n) && n > 0 ? n : 0;
  }

  /* 올해(최근 1년) 법정 연차 발생일수 — 참고용. 회계연도 기준 사업장은 다릅니다. */
  function accrualDays(startStr, endStr) {
    var start = toDate(startStr), end = toDate(endStr);
    if (!start || !end || end < start) return 0;
    var days = Math.floor((end - start) / DAY) + 1;
    if (days < 30) return 0;
    if (days < 365) {
      // 1년 미만: 1개월 개근에 1일 (최대 11일)
      var months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + (end.getUTCMonth() - start.getUTCMonth());
      if (end.getUTCDate() < start.getUTCDate()) months -= 1;
      return Math.max(0, Math.min(11, months));
    }
    var years = Math.floor(days / 365);
    var extra = years >= 3 ? Math.floor((years - 1) / 2) : 0;
    return Math.min(25, 15 + extra);
  }

  function calc(input) {
    var start = toDate(input.start);
    var end = toDate(input.end);
    var monthly = num(input.monthlyWage);
    var bonus = num(input.annualBonus);
    var hourly = num(input.hourlyWage);
    var dailyHours = num(input.dailyHours) || 8;
    var unusedDays = num(input.unusedDays);
    var shortWeek = !!input.under15;

    var res = {
      tenureDays: 0, tenureYears: 0, periodDays: 0, avgDaily: 0, ordinaryDaily: 0,
      avgUsed: 0, severance: 0, accrual: 0, unused: 0, leavePay: 0, total: 0,
      eligible: false, reason: '', periodStart: '', periodEnd: '',
      wageTotal3m: 0, ordinaryApplied: false
    };
    if (!start || !end || end < start) {
      res.reason = 'date';
      return res;
    }

    res.tenureDays = Math.floor((end - start) / DAY) + 1;
    res.tenureYears = res.tenureDays / 365;
    res.accrual = accrualDays(input.start, input.end);
    res.unused = Math.min(unusedDays, 999);
    if (!hourly && monthly > 0) hourly = monthly / 209;
    res.ordinaryDaily = hourly * dailyHours;

    // 평균임금 산정기간: 퇴직일(마지막 근무일 다음 날) 3개월 전 같은 날 ~ 마지막 근무일
    var retire = new Date(end.getTime() + DAY);
    var from = addMonthsClamped(retire, -3);
    res.periodStart = from.toISOString().slice(0, 10);
    res.periodEnd = end.toISOString().slice(0, 10);
    res.periodDays = Math.round((retire - from) / DAY);

    // 3개월 임금총액 = 월급 × 3 + 연간 상여금 × 3/12
    res.wageTotal3m = monthly * 3 + bonus * 3 / 12;
    res.avgDaily = res.periodDays > 0 ? res.wageTotal3m / res.periodDays : 0;

    // 평균임금이 통상임금보다 적으면 통상임금을 평균임금으로 봅니다(근로기준법 제2조 제2항).
    res.avgUsed = Math.max(res.avgDaily, res.ordinaryDaily);
    res.ordinaryApplied = res.ordinaryDaily > res.avgDaily + 0.5;

    if (shortWeek) {
      res.reason = 'shortWeek';
    } else if (res.tenureDays < 365) {
      res.reason = 'under1y';
    } else if (monthly <= 0) {
      res.reason = 'noWage';
    } else {
      res.eligible = true;
    }

    res.severance = res.eligible ? Math.round(res.avgUsed * 30 * res.tenureDays / 365) : 0;
    res.leavePay = hourly * dailyHours * res.unused;
    res.total = res.severance + res.leavePay;
    return res;
  }

  return { calc: calc, accrualDays: accrualDays };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MCL;
