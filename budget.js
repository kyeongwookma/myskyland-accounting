(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Budget = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // 예산 모형은 `(하늘땅어린이집) 2027년 사업계획(예산)_vN.xlsx`의 `27년 조합` 시트 계산식을 옮긴 것이다.
  // 월 인덱스는 0(1월)~11(12월). 단가 중 [1~2월, 3~12월] 두 값을 갖는 것은 학년도(3월 시작)에 따라 바뀐다.
  const MONTHS = 12;
  const MONTH_LABELS = Array.from({ length: MONTHS }, (_, index) => `${index + 1}월`);
  // 문장에 쓰는 달 이름은 연도를 붙인다(예: "2027년 11월").
  const monthName = (plan, index) => `${plan.year ? `${plan.year}년 ` : ""}${index + 1}월`;
  const CLASSES = [
    { key: "nuri5", label: "누리 만5세", group: "nuri" },
    { key: "nuri4", label: "누리 만4세", group: "nuri" },
    { key: "nuri3", label: "누리 만3세", group: "nuri" },
    { key: "infant2", label: "영아 만2세", group: "infant" },
    { key: "infant1", label: "영아 만1세", group: "infant" },
    { key: "infant0", label: "영아 만0세", group: "infant" }
  ];

  const won = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.round(number) : 0;
  };
  const ceil10 = (value) => Math.ceil(Number(value || 0) / 10) * 10;
  const termRate = (pair, month) => won(Array.isArray(pair) ? pair[month < 2 ? 0 : 1] : pair);
  const monthValue = (values, month) => won(Array.isArray(values) ? values[month] : values);
  const sum = (values) => values.reduce((total, value) => total + value, 0);
  const clone = (value) => JSON.parse(JSON.stringify(value));

  // 급여 규칙과 같다: 시간외수당 = (기본급 + 근속수당) / 월 기준시간 × 1.5 × 시간, 10원 단위 올림.
  function overtimePay(staff) {
    const hours = Number(staff.monthlyHours) || 0;
    if (hours <= 0) return 0;
    return ceil10(((won(staff.baseSalary) + won(staff.seniorityPay)) / hours) * 1.5 * (Number(staff.overtimeHours) || 0));
  }

  function monthlyPay(staff) {
    return won(staff.baseSalary) + won(staff.seniorityPay) + won(staff.positionPay) + won(staff.workSupportPay) + won(staff.extraPay) + overtimePay(staff);
  }

  const annualAllowance = (staff) => won(staff.holidayAllowance) + won(staff.outingAllowance) + won(staff.birthdayAllowance);
  const isActive = (staff, month) => month + 1 >= (Number(staff.startMonth) || 1) && month + 1 <= (Number(staff.endMonth) || 12);

  // 교사 충원 규칙: 반별 교사 대 아동 비율(기본 누리 1:15, 만2 1:7, 만1 1:5, 만0 1:3)로 필요한 담임 수를 세고,
  // 정교사(대표교사 포함)보다 많으면 모자란 만큼 정교사를 더한다. 1~2월은 지난 학년도 반 구성이라 기본값은 3월부터 적용한다.
  function requiredTeachers(plan, counts) {
    const ratios = (plan.hiring && plan.hiring.ratios) || {};
    const need = (count, ratio) => (count > 0 && Number(ratio) > 0 ? Math.ceil(count / Number(ratio)) : 0);
    return need(counts.nuri, ratios.nuri) + need(counts.infant2, ratios.infant2) + need(counts.infant1, ratios.infant1) + need(counts.infant0, ratios.infant0);
  }

  function hiredStaff(plan, month, counts, ownStaff) {
    const hiring = plan.hiring;
    if (!hiring || !hiring.enabled || !hiring.staff || month + 1 < (Number(hiring.fromMonth) || 1)) return [];
    const teachers = ownStaff.filter((staff) => staff.kind === "director" || staff.kind === "teacher").length;
    const missing = Math.max(0, requiredTeachers(plan, counts) - teachers);
    return Array.from({ length: missing }, (_, index) => ({ ...hiring.staff, id: index ? `hired-teacher-${index + 1}` : "hired-teacher", startMonth: 1, endMonth: 12 }));
  }

  // 영아반 인센티브(결원 보전): 현원이 기준 인원 이상이고 정원 이하일 때 결원 1명당 단가를 준다.
  // 원본 식 `IF(정원-현원<4, (정원-현원)*단가, 0)`과 같다(만2반 정원 7·기준 4, 만1반 정원 5·기준 3).
  function infantIncentive(count, capacity, minCount, rate) {
    if (count < minCount || count > capacity) return 0;
    return (capacity - count) * rate;
  }

  function childCounts(plan, month) {
    const counts = {};
    for (const item of CLASSES) counts[item.key] = Math.max(0, won((plan.enrollment[item.key] || [])[month]));
    counts.nuri = counts.nuri5 + counts.nuri4 + counts.nuri3;
    counts.infant = counts.infant2 + counts.infant1 + counts.infant0;
    counts.age45 = counts.nuri5 + counts.nuri4;
    counts.total = counts.nuri + counts.infant;
    return counts;
  }

  function calculateMonth(plan, month) {
    const rates = plan.rates;
    const counts = childCounts(plan, month);
    const ownStaff = plan.staff.filter((staff) => isActive(staff, month));
    const hired = hiredStaff(plan, month, counts, ownStaff);
    const activeStaff = ownStaff.concat(hired);
    const requiredCostSubsidy = counts.age45 * won(rates.requiredCostPerAge45);
    const revenue = [];
    const addRevenue = (key, label, group, amount) => revenue.push({ key, label, group, amount: won(amount) });

    addRevenue("iSarang", "아이사랑(부모보육료 정부지원)", "government",
      counts.nuri * termRate(rates.iSarangNuri, month) + counts.infant2 * termRate(rates.iSarangInfant2, month) + counts.infant1 * termRate(rates.iSarangInfant1, month) + counts.infant0 * termRate(rates.iSarangInfant0, month));
    // 만0세반 인센티브(결원 보전)는 기준을 확인하지 못해 넣지 않는다.
    addRevenue("institution", "영아 기관보육료", "government",
      counts.infant2 * termRate(rates.institutionInfant2, month) + counts.infant1 * termRate(rates.institutionInfant1, month) + counts.infant0 * termRate(rates.institutionInfant0, month));
    addRevenue("infantIncentive", "영아반 인센티브", "government",
      infantIncentive(counts.infant2, won(rates.infant2Capacity), won(rates.infant2MinCount), termRate(rates.institutionInfant2, month))
      + infantIncentive(counts.infant1, won(rates.infant1Capacity), won(rates.infant1MinCount), termRate(rates.institutionInfant1, month)));
    addRevenue("seondo", "유아 급식비(선도교육청)", "government", counts.nuri * won(rates.seondoPerNuri));
    addRevenue("nuriOperation", "누리과정운영비", "government", counts.nuri * won(rates.nuriOperationPerNuri));
    addRevenue("nuriExtra", "누리추가지원금", "government", counts.nuri * won(rates.nuriExtraPerNuri));
    addRevenue("requiredCost", "필요경비 보조금(만4·5세)", "government", requiredCostSubsidy);
    addRevenue("operation", "운영비지원금", "government", counts.total * won(rates.operationPerChild));
    addRevenue("mealSubsidy", "급식비지원금", "government", counts.total * won(rates.mealSubsidyPerChild));
    addRevenue("infantOperation", "영아 운영비·표준보육", "government",
      counts.infant * won(rates.infantOperationPerInfant) + (counts.infant > 0 ? won(rates.infantClassFixed) : 0));
    plan.fixedSubsidies.forEach((item, index) => addRevenue(`subsidy-${index}`, item.name || "보조금", "government", monthValue(item.months, month)));
    addRevenue("memberFee", "조합비", "parent", counts.total * won(rates.memberFee));
    addRevenue("cleaningFee", "청소비", "parent", counts.total * won(rates.cleaningFee));
    addRevenue("churchFee", "공공교회비", "parent", counts.total * won(rates.churchFee));
    addRevenue("deficitShare", "적자분담금", "parent", counts.total * won(rates.deficitSharePerChild));

    const cost = [];
    const addCost = (key, label, group, amount) => cost.push({ key, label, group, amount: won(amount) });
    const pays = activeStaff.map((staff) => ({ staff, pay: monthlyPay(staff) }));
    pays.forEach(({ staff, pay }) => addCost(`staff-${staff.id}`, `급여: ${staff.role || "직원"}`, "personnel", pay));
    addCost("insurance", "4대보험 회사부담", "personnel", activeStaff.length * won(plan.staffCost.employerInsurancePerHead));
    addCost("allowance", "명절·들살이·생일수당", "personnel", sum(activeStaff.map(annualAllowance)) / 12);
    addCost("retirement", "퇴직급여 적립", "personnel", sum(pays.filter(({ staff }) => staff.retirement !== false).map(({ pay }) => pay)) / 12);
    addCost("directorTreatment", "원장 처우개선비(사협)", "personnel", won(plan.staffCost.directorTreatment));
    // 충원한 달에만 붙는 비용(예: 교사 1인 증원 시 업무추진비 증액).
    addCost("hiringExtra", (plan.hiring && plan.hiring.extraCostLabel) || "충원 시 추가비용", "personnel", hired.length * won(plan.hiring && plan.hiring.extraCost));
    const teacherPays = pays.filter(({ staff }) => staff.kind === "teacher").map(({ pay }) => pay);
    const sabbatical = (plan.staffCost.sabbaticalMonths || []).includes(month + 1) && teacherPays.length ? sum(teacherPays) / teacherPays.length : 0;
    addCost("sabbatical", "안식월 대체", "personnel", sabbatical);
    const bonus = plan.bonus || {};
    const bonusStarted = month + 1 >= (Number(bonus.fromMonth) || 1);
    const bonusSteps = bonus.enabled && bonusStarted ? Math.min(won(bonus.maxSteps), Math.max(0, counts.total - won(bonus.baseChildren))) : 0;
    addCost("bonus", bonus.label || "원아 연동 인상", "personnel", bonusSteps * won(bonus.perChild) * won(bonus.recipients) * (1 + (Number(bonus.employerRate) || 0)));
    // 근로지원금은 정산월에 calculate()가 채운다(정산 구간 손익을 알아야 하므로).
    addCost("incentive", (plan.incentive && plan.incentive.label) || "근로지원금", "personnel", 0);
    addCost("meals", "급간식비", "operation", won(plan.meal.costPerMeal) * (Number(plan.meal.days) || 0) * (counts.total + activeStaff.length));
    addCost("specialActivity", "특별활동비(필요경비 지출)", "operation", plan.specialActivityFollowsSubsidy ? requiredCostSubsidy : 0);
    addCost("churchCost", "공공교회비 납부", "operation", counts.total * won(rates.churchFee));
    plan.expenses.forEach((item, index) => addCost(`expense-${index}`, item.name || "비용", item.group || "operation", monthValue(item.months, month)));

    const revenueTotal = sum(revenue.map((line) => line.amount));
    const costTotal = sum(cost.map((line) => line.amount));
    return { month, counts, staff: activeStaff, staffCount: activeStaff.length, revenue, cost, revenueTotal, costTotal, profit: revenueTotal - costTotal };
  }

  // 근로지원금 배분 가중치: 대상 직무(kinds)이면 월 기준시간 ÷ 209(8시간 근무 = 1), 아니면 0.
  const FULL_TIME_HOURS = 209;
  function incentiveWeight(rule, staff) {
    if (!(rule.kinds || []).includes(staff.kind)) return 0;
    return rule.weightByHours === false ? 1 : (Number(staff.monthlyHours) || 0) / FULL_TIME_HOURS;
  }

  // 근로지원금(흑자가 날 때만): 정산 구간(적용 시작월~정산월) 손익에서 대출원금 상환액을 뺀 흑자에 배분율을 곱한다.
  // 회사 4대보험·퇴직금 부담을 포함한 총비용이며, 8시간 환산 1인 월 상한 × 환산 인원 × 구간 개월 수 × (1 + 회사 부담률)을 넘지 않는다. 적자 구간은 0.
  // 정산월에 일하는 대상 직원에게 근무시간 비례로 나눈다(회사 부담 제외 금액).
  function applyIncentive(plan, months) {
    const payouts = [];
    const rule = plan.incentive;
    if (!rule || !rule.enabled) return payouts;
    const start = Math.max(0, (Number(rule.fromMonth) || 1) - 1);
    const loan = won(plan.cash.loanPrincipal);
    const employer = 1 + (Number(rule.employerRate) || 0);
    const settles = [...new Set((rule.settleMonths || [12]).map((value) => Number(value) - 1))].filter((month) => month >= start && month < MONTHS).sort((a, b) => a - b);
    let from = start;
    for (const settle of settles) {
      const span = months.slice(from, settle + 1);
      const target = months[settle];
      const payees = target.staff.map((staff) => ({ id: staff.id, role: staff.role, kind: staff.kind, weight: incentiveWeight(rule, staff) })).filter((item) => item.weight > 0);
      const fte = sum(payees.map((item) => item.weight));
      const surplus = sum(span.map((item) => item.profit)) - loan * span.length;
      const cap = won(rule.capPerFteMonthly) * fte * span.length * employer;
      const pool = surplus > 0 ? Math.round(Math.min(surplus * (Number(rule.share) || 0), cap)) : 0;
      target.cost.find((line) => line.key === "incentive").amount = pool;
      target.costTotal += pool;
      target.profit -= pool;
      for (const item of payees) item.amount = fte ? Math.round((pool / employer) * (item.weight / fte)) : 0;
      payouts.push({ fromMonth: from + 1, settleMonth: settle + 1, surplus, pool, fte, payees });
      from = settle + 1;
    }
    return payouts;
  }

  function calculate(plan) {
    const months = Array.from({ length: MONTHS }, (_, month) => calculateMonth(plan, month));
    const incentivePayouts = applyIncentive(plan, months);
    const cash = [];
    let balance = won(plan.cash.startingCash);
    let firstNegativeMonth = null;
    months.forEach((result, month) => {
      balance += result.profit - won(plan.cash.loanPrincipal) - monthValue(plan.cash.capitalRefunds, month) + monthValue(plan.cash.newCapital, month);
      cash.push(balance);
      if (balance < 0 && firstNegativeMonth === null) firstNegativeMonth = month + 1;
    });
    const regularMonths = months.slice(2);
    return {
      months,
      cash,
      revenueTotal: sum(months.map((item) => item.revenueTotal)),
      costTotal: sum(months.map((item) => item.costTotal)),
      profit: sum(months.map((item) => item.profit)),
      marchToDecemberAverage: Math.round(sum(regularMonths.map((item) => item.profit)) / regularMonths.length),
      endingCash: cash[MONTHS - 1],
      minimumCash: Math.min(...cash),
      firstNegativeMonth,
      incentivePayouts
    };
  }

  function withExtraChildren(plan, classKey, extra, fromMonth) {
    const next = clone(plan);
    next.enrollment[classKey] = next.enrollment[classKey].map((count, month) => (month >= fromMonth ? won(count) + extra : won(count)));
    return next;
  }

  // 지정 반에 원아 1명을 fromMonth(기본 3월)부터 더했을 때 월평균 손익 개선액.
  function marginalChild(plan, classKey, fromMonth = 2) {
    const before = calculate(plan).profit;
    const after = calculate(withExtraChildren(plan, classKey, 1, fromMonth)).profit;
    return Math.round((after - before) / (MONTHS - fromMonth));
  }

  // 지정 반에 원아를 몇 명 더해야 연 손익이 0 이상이 되는지. 반환값의 children은 추가 후 fromMonth의 전체 원아 수.
  // minChildren을 주면 그 인원 이상에서만 찾는다(예: 교사 충원 기준 인원 이상일 때의 손익분기).
  function breakEven(plan, classKey = "nuri3", fromMonth = 2, limit = 40, minChildren = 0) {
    for (let extra = 0; extra <= limit; extra += 1) {
      const candidate = extra ? withExtraChildren(plan, classKey, extra, fromMonth) : plan;
      const children = childCounts(candidate, fromMonth).total;
      if (children >= minChildren && calculate(candidate).profit >= 0) return { extra, children };
    }
    return null;
  }

  function validatePlan(plan, result) {
    const issues = [];
    for (const item of CLASSES) {
      (plan.enrollment[item.key] || []).forEach((count, month) => {
        if (!Number.isInteger(Number(count)) || Number(count) < 0) issues.push({ level: "error", message: `${monthName(plan, month)} ${item.label} 원아 수는 0 이상의 정수여야 합니다.` });
      });
    }
    result.months.forEach((monthResult, month) => {
      if (monthResult.counts.infant2 > won(plan.rates.infant2Capacity)) issues.push({ level: "warning", message: `${monthName(plan, month)} 영아 만2세 ${monthResult.counts.infant2}명이 정원 ${won(plan.rates.infant2Capacity)}명을 넘습니다.` });
      if (monthResult.counts.infant1 > won(plan.rates.infant1Capacity)) issues.push({ level: "warning", message: `${monthName(plan, month)} 영아 만1세 ${monthResult.counts.infant1}명이 정원 ${won(plan.rates.infant1Capacity)}명을 넘습니다.` });
    });
    const minimumWage = won(plan.minimumWage);
    const hiring = plan.hiring && plan.hiring.enabled && plan.hiring.staff ? [plan.hiring.staff] : [];
    plan.staff.concat(hiring).forEach((staff) => {
      const hours = Number(staff.monthlyHours) || 0;
      const label = staff.role || "직원";
      if (hours <= 0) { issues.push({ level: "error", message: `${label}: 월 기준시간이 0 이하입니다.` }); return; }
      const fixedHourly = (won(staff.baseSalary) + won(staff.seniorityPay) + won(staff.positionPay) + won(staff.workSupportPay) + won(staff.extraPay)) / hours;
      if (minimumWage && fixedHourly < minimumWage) issues.push({ level: "error", message: `${label}: 고정급 시급 ${Math.floor(fixedHourly).toLocaleString("ko-KR")}원이 최저시급 ${minimumWage.toLocaleString("ko-KR")}원보다 낮습니다.` });
    });
    if (result.firstNegativeMonth) issues.push({ level: "warning", message: `${monthName(plan, result.firstNegativeMonth - 1)} 말 현금이 마이너스가 됩니다(최저 ${result.minimumCash.toLocaleString("ko-KR")}원).` });
    return issues;
  }

  return { MONTHS, MONTH_LABELS, monthName, CLASSES, won, ceil10, overtimePay, monthlyPay, infantIncentive, childCounts, requiredTeachers, calculateMonth, calculate, marginalChild, breakEven, validatePlan, clone };
});
