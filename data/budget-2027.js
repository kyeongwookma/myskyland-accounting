(function (root, factory) {
  const data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.BUDGET_2027 = data;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // 2027년 예산 v5(`작업자료/2027 사업계획/(하늘땅어린이집) 2027년 사업계획(예산)_v5.xlsx`)의 기본 가정.
  // 원아는 실제 반 인원(2026-12-16 확인): 2020년생 6, 2021년생 3, 2023년생 3, 2024년생 3.
  // 2024년생 신입 2명이 2월에 한 달 먼저 등원해 2월 17명. 2020년생은 2월 졸업, 2021년생 1가구는 탈퇴 예정으로 3월 10명.
  // 3월부터 유아 5명(2021년생 2·2023년생 3), 영아 5명(2024년생 5, 모두 만2세). 반 연령은 출생연도·학년도(3월~2월) 기준이다.
  // 정교사 처우는 2026년 현행(근로지원금·명절·생일수당)을 유지하고, 기본급만 2027년 최저임금에 맞춘다.
  // 직원은 실명 대신 역할로만 적는다. 기존 누리보조(5시간)는 2027-01부터 육아휴직이라 급여·보험·퇴직적립을 0으로 두어 행에서 뺐고, 현 보조교사가 5시간 누리보조 역할을 맡는다(직원 6명).
  // 단가는 2026년 고시·실적 기준이며 2027년 단가가 나오면 바꾼다.
  const UPDATED = "2026-12-17(협상안)";
  const fill = (janFeb, marDec) => [janFeb, janFeb, ...Array(10).fill(marDec)];
  const every = (amount) => Array(12).fill(amount);
  const only = (month, amount) => Array.from({ length: 12 }, (_, index) => (index === month - 1 ? amount : 0));
  const months = (amounts) => Array.from({ length: 12 }, (_, index) => amounts[index + 1] || 0);

  const teacher = (fields) => ({ kind: "teacher", monthlyHours: 209, baseSalary: 2240000, seniorityPay: 20000, positionPay: 0, workSupportPay: 0, extraPay: 0, overtimeHours: 5, holidayAllowance: 300000, outingAllowance: 200000, birthdayAllowance: 50000, retirement: true, startMonth: 1, endMonth: 12, ...fields });
  const partTime = (fields) => ({ seniorityPay: 0, positionPay: 0, workSupportPay: 0, extraPay: 0, overtimeHours: 0, holidayAllowance: 200000, outingAllowance: 0, birthdayAllowance: 50000, retirement: true, startMonth: 1, endMonth: 12, ...fields });

  function basePlan() {
    return {
      year: 2027,
      minimumWage: 10700,
      enrollment: {
        nuri5: fill(6, 2),
        nuri4: fill(3, 0),
        nuri3: fill(0, 3),
        // 1~2월은 2026학년도 반: 만2세 = 2023년생, 만1세 = 2024년생(2월에 신입 2명). 3월부터 2024년생 5명이 만2세.
        infant2: fill(3, 5),
        infant1: [3, 5, ...Array(10).fill(0)],
        infant0: Array(12).fill(0)
      },
      rates: {
        iSarangNuri: [411000, 411000],
        iSarangInfant2: [414000, 414000],
        iSarangInfant1: [500000, 515000],
        // 2026년 0세반 보육료 지원단가(부모보육료 584,000원, 기관보육료 693,000원). 3월부터는 만0세반이 없다.
        iSarangInfant0: [584000, 584000],
        institutionInfant2: [256200, 256200],
        institutionInfant1: [376950, 376950],
        institutionInfant0: [693000, 693000],
        infant2Capacity: 7,
        infant2MinCount: 4,
        infant1Capacity: 5,
        infant1MinCount: 3,
        seondoPerNuri: 53550,
        nuriOperationPerNuri: 49760,
        nuriExtraPerNuri: 50000,
        requiredCostPerAge45: 70000,
        operationPerChild: 14600,
        // 2026 보조금 표(어린이집 운영지원 급식비 인당 7,400원).
        mealSubsidyPerChild: 7400,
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
        // 보조금 표에는 연장보육전담교사 인건비 1건만 있다. 영아반 보조교사가 없어도 받는지 확인 필요.
        { name: "보조교사 인건비 지원(확인 필요)", months: every(1202830) }
      ],
      staff: [
        teacher({ id: "director", role: "대표교사(원장 겸임)", kind: "director", seniorityPay: 75000, positionPay: 200000, workSupportPay: 40000, outingAllowance: 300000 }),
        teacher({ id: "teacher-a", role: "정교사A", seniorityPay: 75000, workSupportPay: 40000 }),
        teacher({ id: "teacher-b", role: "정교사B(2026년 입사)" }),
        partTime({ id: "assistant-2", role: "누리보조(현 보조교사 전환, 5시간)", kind: "assistant", monthlyHours: 131, baseSalary: 1421350 }),
        partTime({ id: "extended", role: "연장교사(4시간)", kind: "extended", monthlyHours: 105, baseSalary: 1139000 }),
        partTime({ id: "cook", role: "조리사(6.5시간)", kind: "cook", monthlyHours: 170, baseSalary: 1849300 })
      ],
      staffCost: { employerInsurancePerHead: 160000, directorTreatment: 620000, sabbaticalMonths: [6, 12] },
      // 3월부터 원아가 15명 이상인 달에는 정교사 1명을 더 둔다고 본다(신규 입사 근속 0년 기준).
      hiring: { enabled: true, minChildren: 15, fromMonth: 3, staff: teacher({ role: "충원 정교사" }), extraCost: 0, extraCostLabel: "업무추진비 증액(충원 시)" },
      meal: { costPerMeal: 3200, days: 20 },
      specialActivityFollowsSubsidy: true,
      expenses: [
        // 2025년 실적: 업무추진비 2,895,050원 중 교사 모꼬지 1,051,450원(5월)을 빼면 약 184만원. 2026년 1~10월 어린이집 1,441,050원.
        { name: "업무추진비(교사 식대·회식)", group: "personnel", months: every(150000) },
        { name: "교사 모꼬지 지원", group: "personnel", months: only(5, 1000000) },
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
      bonus: { enabled: false, label: "원아 연동 성과금", fromMonth: 3, baseChildren: 14, perChild: 70000, maxSteps: 3, recipients: 3, employerRate: 0.19 },
      // 흑자 연동 성과금(반기 정산). 기본안에서는 쓰지 않는다.
      incentive: { enabled: false, label: "흑자 연동 성과금(반기 정산)", fromMonth: 3, settleMonths: [8, 12], share: 0.3, capPerPersonMonthly: 100000, recipients: 3, employerRate: 0.19 },
      cash: {
        startingCash: 32996064,
        loanPrincipal: 420000,
        capitalRefunds: only(6, 21000000),
        // 신입은 2월에 먼저 오는 2024년생 2가구(1가구 600만원)뿐이다.
        newCapital: only(2, 12000000)
      }
    };
  }

  const teacherB = (plan) => plan.staff.find((staff) => staff.id === "teacher-b");
  const addExpense = (plan, name, values) => plan.expenses.splice(2, 0, { name, group: "personnel", months: values });

  // 재정 제안(인센티브형): 고정급은 법정 최저임금 반영 외에 올리지 않는다(근로지원금·명절·생일수당은 현행 유지, 깎지 않음).
  // 2026 합의("원아 17명 이상이면 근로지원금 +2만원")를 채우는 2월은 일시금 1인 10만원으로 정리한다.
  // 3~8월, 9~12월 반기마다 손익에서 대출원금 상환액을 뺀 흑자의 30%를 정교사 3명에게 나눈다(1인 월 10만원 상한, 적자면 0).
  function incentivePlan() {
    const plan = basePlan();
    addExpense(plan, "2월 일시금(정교사 3명 × 10만원)", only(2, 300000));
    plan.incentive.enabled = true;
    return plan;
  }

  // 근속수당 표 조정안(이사회 대화): 연 1만원씩 올려 10년 이상 10만원, 0년은 1만원.
  // 경력 정리표 기준 대표교사 약 10.1년·정교사A 약 11.1년(2026-03)이라 둘 다 10만원, 정교사B는 경력 미확인으로 0~1년(1만원) 가정.
  function tenurePlan() {
    const plan = basePlan();
    for (const id of ["director", "teacher-a"]) plan.staff.find((staff) => staff.id === id).seniorityPay = 100000;
    teacherB(plan).seniorityPay = 10000;
    return plan;
  }

  // 이사회 검토안(2026-12-16 대화): 2월 위로금 10만원, 원아 15명 이상인 달부터 근로지원금 +2만원, 영아반 담임 처우 차액 월 10만원.
  // 영아반 차액은 정교사B 칸에 넣었다. 실제 영아반 담임 칸으로 옮겨도 합계는 같다.
  function boardPlan() {
    const plan = basePlan();
    teacherB(plan).extraPay = 100000;
    addExpense(plan, "2월 위로금(정교사 3명 × 10만원)", only(2, 300000));
    Object.assign(plan.bonus, { enabled: true, label: "근로지원금 +2만원(15명 이상인 달, 정교사 3명)", fromMonth: 3, baseChildren: 14, perChild: 20000, maxSteps: 1, recipients: 3 });
    return plan;
  }

  // 교사회 요구(`2026년 … 연석회의 합의서를 바탕으로 내용을 정리하였다.hwpx`, 2026-12-16):
  // 2월부터(17명) 근로지원금 +2만원, 영아방 교사 처우를 유아방에 맞춤(국가 처우 차이 월 10만원: 유아반 38만·영아반 28만원, 문서에는 "1~2만원 차이"),
  // 아이들이 충원되어 교사 1인이 더 근무하면 업무추진비 180만원 → 200만원.
  function teacherRequestPlan() {
    const plan = basePlan();
    teacherB(plan).extraPay = 100000;
    plan.hiring.extraCost = 20000;
    Object.assign(plan.bonus, { enabled: true, label: "근로지원금 +2만원(2월부터, 정교사 3명)", fromMonth: 2, baseChildren: 0, perChild: 20000, maxSteps: 1, recipients: 3 });
    return plan;
  }

  // 6월부터 유아 4명을 더 모집해 14명이 되는 경우. 신입 4가구 출자금은 6월에 들어온다고 가정한다.
  function recruitmentPlan() {
    const plan = basePlan();
    plan.enrollment.nuri3 = [0, 0, 3, 3, 3, 7, 7, 7, 7, 7, 7, 7];
    plan.cash.newCapital = months({ 2: 12000000, 6: 24000000 });
    return plan;
  }

  // 3월부터 유아 5명을 더 받아 15명이 되면 충원 규칙에 따라 정교사 1명을 더 둔다.
  function recruitWithHirePlan() {
    const plan = basePlan();
    plan.enrollment.nuri3 = fill(0, 8);
    plan.cash.newCapital = months({ 2: 12000000, 3: 30000000 });
    return plan;
  }

  // 탈퇴 의사를 밝힌 2021년생 1가구가 남으면 3월 11명(유아 6·영아 5).
  function stayPlan() {
    const plan = basePlan();
    plan.enrollment.nuri5 = fill(6, 3);
    return plan;
  }

  // 기본 시나리오에서 빠진 id. '기본안 다시 불러오기'를 누르면 브라우저에 남은 같은 id 시나리오도 지운다.
  // freeze-2027: 근로지원금을 흡수하는 AI 초안. 기존 근로지원금은 낮추지 않는다는 설명과 맞지 않아 뺐다.
  const RETIRED_IDS = ["infant-mix-2027", "freeze-2027"];

  return {
    updated: UPDATED,
    retiredIds: RETIRED_IDS,
    basePlan,
    scenarios: () => [
      { id: "base-2027", name: "2027 기본(현행 처우 유지, 3월 10명)", plan: basePlan() },
      { id: "incentive-2027", name: "재정 제안: 고정급 동결 + 2월 일시금 + 흑자 연동 성과금", plan: incentivePlan() },
      { id: "board-2027", name: "이사회 검토안: 2월 위로금 + 15명부터 +2만 + 영아반 차액", plan: boardPlan() },
      { id: "teacher-2027", name: "교사회 요구: 2월부터 +2만 + 영아반 차액 + 충원 시 업무추진비", plan: teacherRequestPlan() },
      { id: "tenure-2027", name: "근속수당 조정: 연 1만원씩, 10년 이상 10만원", plan: tenurePlan() },
      { id: "recruit-2027", name: "모집(6월부터 유아 +4, 14명)", plan: recruitmentPlan() },
      { id: "recruit-hire-2027", name: "모집(3월부터 유아 +5, 15명) + 정교사 충원", plan: recruitWithHirePlan() },
      { id: "stay-2027", name: "비교: 탈퇴 예정 1가구가 남으면(3월 11명)", plan: stayPlan() }
    ]
  };
});
