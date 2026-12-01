/* 머니체크 랩 — 최저임금·주휴수당 계산 엔진
   근거: 최저임금법 제6조·제10조, 근로기준법 제55조, 같은 법 시행령 제18조
   2026년 10,320원(고시 제2025-47호) / 2027년 10,700원(고시 제2026-60호) */
var MCL = (function () {
  var MIN_WAGE = { 2026: 10320, 2027: 10700 };
  var WEEKS_PER_MONTH = 4.345;
  var HOURS_209 = 209;

  function num(n) {
    n = Number(n);
    return isFinite(n) && n > 0 ? n : 0;
  }

  /* 주 소정근로시간과 시급으로 주급·주휴수당·월 환산액을 계산합니다. */
  function calc(input) {
    var wage = num(input.wage);
    var hours = Math.min(52, num(input.weeklyHours));
    var days = Math.min(7, num(input.workDays));
    var meets = hours >= 15;
    var holidayHours = meets ? Math.min(8, hours / 40 * 8) : 0;
    var weeklyPay = wage * hours;
    var holidayPay = wage * holidayHours;
    var weeklyTotal = weeklyPay + holidayPay;
    var effective = hours > 0 ? weeklyTotal / hours : 0;
    var monthlyHours = (hours + holidayHours) * WEEKS_PER_MONTH;
    var monthly = weeklyTotal * WEEKS_PER_MONTH;
    return {
      wage: wage, hours: hours, days: days,
      holidayHours: holidayHours, weeklyPay: weeklyPay, holidayPay: holidayPay,
      weeklyTotal: weeklyTotal, effective: effective,
      monthlyHours: monthlyHours, monthly: monthly, yearly: monthly * 12,
      meetsThreshold: meets,
      perDayHours: days > 0 ? hours / days : 0,
      officialMonthly: hours === 40 ? MIN_WAGE[2026] * HOURS_209 : null
    };
  }

  /* 같은 근무시간으로 연도별 최저임금을 적용했을 때를 비교합니다. */
  function compareYears(hoursInput) {
    var hours = Math.min(52, num(hoursInput));
    return [2026, 2027].map(function (y) {
      var c = calc({ wage: MIN_WAGE[y], weeklyHours: hours });
      return {
        year: y, minWage: MIN_WAGE[y],
        monthly: c.monthly, yearly: c.yearly, effective: c.effective,
        holidayPay: c.holidayPay, weeklyTotal: c.weeklyTotal
      };
    });
  }

  /* 고시 월 환산액 — 주 40시간·주휴 8시간 포함 209시간 기준 */
  function officialMonthly(year) {
    return MIN_WAGE[year] * HOURS_209;
  }

  function raiseRate() {
    return MIN_WAGE[2027] / MIN_WAGE[2026] - 1;
  }

  return {
    calc: calc, compareYears: compareYears, officialMonthly: officialMonthly,
    raiseRate: raiseRate, MIN_WAGE: MIN_WAGE
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MCL;
