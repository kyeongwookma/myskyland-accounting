(function (root, factory) {
  const data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.BUDGET_2027 = data;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // 2027년 예산 v3(`작업자료/2027 사업계획/(하늘땅어린이집) 2027년 사업계획(예산)_v3.xlsx`)의 기본 가정.
  // 3월부터 유아 5명·영아 5명(2026-12-15 확인). 영아는 2024년생 2명(만2)과 신입 2025년생 3명(만1)으로 가정한다.
  // 직원은 실명 대신 역할로만 적는다. 단가는 2026년 고시·실적 기준이며 2027년 단가가 나오면 바꾼다.
  const fill = (janFeb, marDec) => [janFeb, janFeb, ...Array(10).fill(marDec)];
  const every = (amount) => Array(12).fill(amount);
  const only = (month, amount) => Array.from({ length: 12 }, (_, index) => (index === month - 1 ? amount : 0));
  const months = (amounts) => Array.from({ length: 12 }, (_, index) => amounts[index + 1] || 0);

  function basePlan() {
    return {
      year: 2027,
      minimumWage: 10700,
      enrollment: {
        nuri5: fill(6, 3),
        nuri4: fill(3, 0),
        nuri3: fill(0, 2),
        infant2: fill(4, 2),
        infant1: fill(2, 3)
      },
      rates: {
        iSarangNuri: [411000, 411000],
        iSarangInfant2: [414000, 414000],
        iSarangInfant1: [500000, 515000],
        institutionInfant2: [256200, 256200],
        institutionInfant1: [376950, 376950],
        infant2Capacity: 7,
        infant2MinCount: 4,
        infant1Capacity: 5,
        infant1MinCount: 3,
        seondoPerNuri: 53550,
        nuriOperationPerNuri: 49760,
        nuriExtraPerNuri: 50000,
        requiredCostPerAge45: 70000,
        operationPerChild: 14600,
        mealSubsidyPerChild: 9100,
        infantOperationPerInfant: 10000,
        infantClassFixed: 100000,
        memberFee: 410000,
        cleaningFee: 30000,
        churchFee: 20000,
        deficitSharePerChild: 0
      },
      fixedSubsidies: [
        { name: "연장보육전담교사 인건비", months: every(1202830) },
        { name: "조리원 인건비", months: every(700000) },
        { name: "아침돌봄·연장보육료", months: every(450000) },
        { name: "냉난방비", months: only(6, 550000) },
        { name: "보조교사 인건비 지원(확인 필요)", months: every(1202830) }
      ],
      staff: [
        { id: "director", role: "대표교사(원장 겸임)", kind: "director", monthlyHours: 209, baseSalary: 2240000, seniorityPay: 75000, positionPay: 200000, workSupportPay: 0, overtimeHours: 5, holidayAllowance: 0, outingAllowance: 300000, birthdayAllowance: 0, retirement: true, startMonth: 1, endMonth: 12 },
        { id: "teacher-a", role: "정교사A", kind: "teacher", monthlyHours: 209, baseSalary: 2240000, seniorityPay: 75000, positionPay: 0, workSupportPay: 0, overtimeHours: 5, holidayAllowance: 0, outingAllowance: 200000, birthdayAllowance: 0, retirement: true, startMonth: 1, endMonth: 12 },
        { id: "teacher-b", role: "정교사B", kind: "teacher", monthlyHours: 209, baseSalary: 2240000, seniorityPay: 20000, positionPay: 0, workSupportPay: 0, overtimeHours: 5, holidayAllowance: 0, outingAllowance: 200000, birthdayAllowance: 0, retirement: true, startMonth: 1, endMonth: 12 },
        { id: "assistant", role: "누리보조(5시간)", kind: "assistant", monthlyHours: 131, baseSalary: 1421350, seniorityPay: 0, positionPay: 0, workSupportPay: 0, overtimeHours: 0, holidayAllowance: 200000, outingAllowance: 0, birthdayAllowance: 50000, retirement: true, startMonth: 1, endMonth: 12 },
        { id: "assistant-2", role: "보조교사(4시간)", kind: "assistant", monthlyHours: 105, baseSalary: 1139000, seniorityPay: 0, positionPay: 0, workSupportPay: 0, overtimeHours: 0, holidayAllowance: 200000, outingAllowance: 0, birthdayAllowance: 50000, retirement: true, startMonth: 1, endMonth: 12 },
        { id: "extended", role: "연장교사(4시간)", kind: "extended", monthlyHours: 105, baseSalary: 1139000, seniorityPay: 0, positionPay: 0, workSupportPay: 0, overtimeHours: 0, holidayAllowance: 200000, outingAllowance: 0, birthdayAllowance: 50000, retirement: true, startMonth: 1, endMonth: 12 },
        { id: "cook", role: "조리사(6.5시간)", kind: "cook", monthlyHours: 170, baseSalary: 1849300, seniorityPay: 0, positionPay: 0, workSupportPay: 0, overtimeHours: 0, holidayAllowance: 200000, outingAllowance: 0, birthdayAllowance: 50000, retirement: true, startMonth: 1, endMonth: 12 }
      ],
      staffCost: { employerInsurancePerHead: 160000, directorTreatment: 620000, sabbaticalMonths: [6, 12] },
      meal: { costPerMeal: 3200, days: 20 },
      specialActivityFollowsSubsidy: true,
      expenses: [
        { name: "업무추진비", group: "personnel", months: every(250000) },
        { name: "복리후생비", group: "personnel", months: every(50000) },
        { name: "교육훈련비", group: "personnel", months: every(100000) },
        { name: "졸업잔치", group: "event", months: only(2, 800000) },
        { name: "개원잔치", group: "event", months: only(4, 480000) },
        { name: "아빠들살이 지원", group: "event", months: only(6, 200000) },
        { name: "엄마들살이 지원", group: "event", months: only(6, 200000) },
        { name: "전체들살이 지원", group: "event", months: only(10, 400000) },
        { name: "김장", group: "event", months: only(11, 2000000) },
        { name: "송년잔치", group: "event", months: only(12, 800000) },
        { name: "운영비(교육소위)", group: "committee", months: months({ 1: 300000, 5: 300000, 11: 300000 }) },
        { name: "운영비(홍보소위)", group: "committee", months: months({ 10: 100000, 11: 100000, 12: 100000 }) },
        { name: "운영비(사협소위)", group: "committee", months: only(2, 200000) },
        { name: "청소비", group: "operation", months: every(500000) },
        { name: "아파트관리비", group: "operation", months: every(580000) },
        { name: "이자비용", group: "operation", months: every(84000) },
        { name: "지급수수료(공통)", group: "operation", months: fill(250000, 290000) },
        { name: "소모품비", group: "operation", months: every(100000) },
        { name: "교재·교구 구입비", group: "operation", months: every(100000) },
        { name: "모락산아이들 기부금", group: "operation", months: every(30000) },
        { name: "예비비", group: "operation", months: every(0) }
      ],
      bonus: { enabled: true, fromMonth: 3, baseChildren: 14, perChild: 70000, maxSteps: 3, recipients: 3, employerRate: 0.19 },
      cash: {
        startingCash: 32996064,
        loanPrincipal: 420000,
        capitalRefunds: only(6, 21000000),
        newCapital: only(3, 18000000)
      }
    };
  }

  // 6월부터 유아 4명을 더 모집해 14명(손익분기)이 되는 경우. 신입 4가구 출자금은 6월에 들어온다고 가정한다.
  function recruitmentPlan() {
    const plan = basePlan();
    plan.enrollment.nuri3 = [0, 0, 2, 2, 2, 6, 6, 6, 6, 6, 6, 6];
    plan.cash.newCapital = months({ 3: 18000000, 6: 24000000 });
    return plan;
  }

  // 영아 5명이 만2 3명·만1 2명이면 두 반 모두 영아반 인센티브 기준에 못 미친다(비교용).
  function infantMixPlan() {
    const plan = basePlan();
    plan.enrollment.infant2 = fill(4, 3);
    plan.enrollment.infant1 = fill(2, 2);
    return plan;
  }

  return {
    basePlan,
    scenarios: () => [
      { id: "base-2027", name: "2027 기본(유아 5·영아 5)", plan: basePlan() },
      { id: "recruit-2027", name: "모집(6월부터 유아 +4, 14명)", plan: recruitmentPlan() },
      { id: "infant-mix-2027", name: "비교: 영아 만2 3·만1 2", plan: infantMixPlan() }
    ]
  };
});
