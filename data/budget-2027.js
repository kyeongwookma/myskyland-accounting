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
  // 정교사 처우는 동결이다(2026-12-18 결정): 기본급만 2027년 최저임금에 맞추고, 근로지원금(대표교사·정교사A 4만원)은 없애고 근속수당 수정표(2026-12-18)에 흡수한다.
  // 근로지원금은 이제 흑자가 날 때만 주는 돈이다(정교사와 보조교사, 근무시간 비례).
  // 직원은 실명 대신 역할로만 적는다. 기존 누리보조(5시간)는 2027-01부터 육아휴직이라 급여·보험·퇴직적립을 0으로 두어 행에서 뺐고, 현 보조교사가 5시간 누리보조 역할을 맡는다(직원 6명).
  // 단가는 2026년 고시·실적 기준이며 2027년 단가가 나오면 바꾼다.
  const UPDATED = "2026-12-18(근로지원금 명칭 정리)";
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
      // 근속수당 수정표(2026-12-18 `근속수당 수정.png`): 0~8년은 1년마다 1만원(2만 → 10만), 9년부터 1년마다 5천원(10.5만 → 14년 13만), 18년 이상 15만원(상한, 2026-12-18 추가 결정).
      // 2027년 근속 연수: 대표교사 11년(11.5만), 정교사A 12년(12만), 정교사B 1년(3만). 근로지원금은 아래 incentive(흑자가 날 때만)로 계산한다.
      staff: [
        teacher({ id: "director", role: "대표교사(원장 겸임)", kind: "director", seniorityPay: 115000, positionPay: 200000, outingAllowance: 300000 }),
        teacher({ id: "teacher-a", role: "정교사A", seniorityPay: 120000 }),
        teacher({ id: "teacher-b", role: "정교사B(2026년 입사)", seniorityPay: 30000 }),
        partTime({ id: "assistant-2", role: "누리보조(현 보조교사 전환, 5시간)", kind: "assistant", monthlyHours: 131, baseSalary: 1421350 }),
        partTime({ id: "extended", role: "연장교사(4시간)", kind: "extended", monthlyHours: 105, baseSalary: 1139000 }),
        partTime({ id: "cook", role: "조리사(6.5시간)", kind: "cook", monthlyHours: 170, baseSalary: 1849300 })
      ],
      staffCost: { employerInsurancePerHead: 160000, directorTreatment: 620000, sabbaticalMonths: [6, 12] },
      // 3월부터 반별 교사 대 아동 비율로 필요한 담임이 정교사 수보다 많으면 모자란 만큼 정교사를 더한다(신규 입사 근속 0년 기준).
      hiring: { enabled: true, fromMonth: 3, ratios: { nuri: 15, infant2: 7, infant1: 5, infant0: 3 }, staff: teacher({ role: "충원 정교사" }), extraCost: 0, extraCostLabel: "업무추진비 증액(충원 시)" },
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
      bonus: { enabled: false, label: "원아 연동 인상", fromMonth: 3, baseChildren: 14, perChild: 70000, maxSteps: 3, recipients: 3, employerRate: 0.19 },
      // 근로지원금(흑자가 날 때만, 연 1회 정산): 2027년 3~12월 손익에서 대출원금을 뺀 흑자의 일정 비율을 정교사(대표교사 포함)와 보조교사에게 근무시간 비례로 나눈다.
      // 12월에 금액을 확정해 비용으로 잡고 2028년 3월 급여로 준다고 본다. 금액은 회사 4대보험·퇴직금 부담(19%)을 포함한 총비용이다.
      incentive: { enabled: true, label: "근로지원금", fromMonth: 3, settleMonths: [12], share: 0.3, capPerFteMonthly: 100000, kinds: ["director", "teacher", "assistant"], weightByHours: true, employerRate: 0.19 },
      cash: {
        startingCash: 32996064,
        loanPrincipal: 420000,
        capitalRefunds: only(6, 21000000),
        // 신입은 2월에 먼저 오는 2024년생 2가구(1가구 600만원)뿐이다.
        newCapital: only(2, 12000000)
      }
    };
  }

  // 3월(또는 fromMonth)부터 반별로 원아를 더한다. 신입 1가구 출자금 600만원은 들어오는 달에 넣는다.
  function withChildren(additions, fromMonth = 3) {
    const plan = basePlan();
    let newChildren = 0;
    for (const [key, extra] of Object.entries(additions)) {
      plan.enrollment[key] = plan.enrollment[key].map((count, index) => (index >= fromMonth - 1 ? count + extra : count));
      newChildren += extra;
    }
    plan.cash.newCapital[fromMonth - 1] += newChildren * 6000000;
    return plan;
  }

  // 탈퇴 의사를 밝힌 2021년생 1가구가 남으면 3월 11명(유아 6·영아 5).
  function stayPlan() {
    const plan = basePlan();
    plan.enrollment.nuri5 = fill(6, 3);
    return plan;
  }

  // 기본 시나리오에서 빠진 id. '기본안 다시 불러오기'를 누르면 브라우저에 남은 같은 id 시나리오도 지운다.
  // 2026-12-18: 협상안은 동결로 정해져 비교용 협상 시나리오를 뺐다.
  const RETIRED_IDS = ["infant-mix-2027", "freeze-2027", "incentive-2027", "board-2027", "teacher-2027", "tenure-2027", "recruit-2027", "recruit-hire-2027"];

  return {
    updated: UPDATED,
    retiredIds: RETIRED_IDS,
    basePlan,
    scenarios: () => [
      { id: "base-2027", name: "동결 + 근로지원금(2027년 3월 10명)", plan: basePlan() },
      { id: "stay-2027", name: "탈퇴 예정 1가구가 남으면(2027년 3월 11명)", plan: stayPlan() },
      { id: "infant2-2027", name: "영아 만2 +2(2027년 3월부터 12명, 만2반 7명)", plan: withChildren({ infant2: 2 }) },
      { id: "infant1-2027", name: "영아 만1반 3명 신설(2027년 3월부터 13명)", plan: withChildren({ infant1: 3 }) },
      { id: "infant5-2027", name: "영아 +5: 만2 +2·만1 3(2027년 3월부터 15명)", plan: withChildren({ infant2: 2, infant1: 3 }) },
      { id: "infant5-june-2027", name: "영아 +5: 만2 +2·만1 3(2027년 6월부터 15명)", plan: withChildren({ infant2: 2, infant1: 3 }, 6) },
      { id: "infant7-2027", name: "영아 +7: 만2 +2·만1 5(2027년 3월부터 17명)", plan: withChildren({ infant2: 2, infant1: 5 }) },
      { id: "mixed-2027", name: "유아 +3·영아 만2 +2(2027년 3월부터 15명)", plan: withChildren({ nuri3: 3, infant2: 2 }) }
    ]
  };
});
