(function () {
  "use strict";

  // 2027 협상안 비교. 예산 화면과 같은 계산(Budget.calculate)으로 각 안의 손익을 원아 수별로 보여 준다.
  // 기준은 프로그램 기본값(data/budget-2027.js)이다. 예산 화면에서 고친 값은 쓰지 않는다.
  const $ = (selector) => document.querySelector(selector);
  const fmt = (value) => Math.round(Number(value) || 0).toLocaleString("ko-KR");
  const signed = (value) => (value > 0 ? "+" : value < 0 ? "-" : "") + fmt(Math.abs(value));
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const cls = (value) => (value < 0 ? "neg" : value > 0 ? "pos" : "");

  const PROPOSALS = [
    { id: "base-2027", short: "현행 유지", note: "기본급 224만원(2027 최저임금), 근속수당 대표교사·정교사A 7.5만·정교사B 2만, 근로지원금 4만·4만·0원, 명절 30만·생일 5만원(연) 그대로. 2026년 8월 급여대장과 2026 예산 급여표 기준." },
    { id: "incentive-2027", short: "재정 제안(성과금)", note: "고정급 인상 없음. 2월 일시금 1인 10만원. 반기 흑자(대출원금 상환 후)의 배분율만큼 정교사 3명 성과금, 1인 월 상한. 적자면 0원." },
    { id: "board-2027", short: "이사회 검토안", note: "2026-12-16 이사회 대화: 2월 설 위로금 1인 10만원, 근로지원금 +2만원은 15명 이상인 달부터(2026 합의의 17명을 15명으로), 영아반 담임 처우 차액 월 10만원 수용(국가 처우개선비 유아반 38만·영아반 28만원 차이)." },
    { id: "teacher-2027", short: "교사회 요구", note: "교사회 정리 문서(2026-12-16): 2월(17명)부터 근로지원금 +2만원 계속, 영아방 교사 처우를 유아방에 맞춤(월 10만원으로 계산, 문서 표기는 \"1~2만원\"), 교사 1인 충원 시 업무추진비 180만 → 200만원." },
    { id: "tenure-2027", short: "근속수당 조정", note: "이사회 대화의 대안: 연 1만원씩, 10년 이상 10만원, 0년 1만원. 경력 정리표상 대표교사 약 10.1년·정교사A 약 11.1년(2026-03)이라 둘 다 7.5만 → 10만원. 정교사B 경력은 미확인이라 0~1년(1만원)으로 가정." }
  ];

  const addNuri = (plan, extra) => {
    plan.enrollment.nuri3 = plan.enrollment.nuri3.map((count, month) => (month >= 2 ? count + extra : count));
    return plan;
  };
  const CASES = [
    { label: "3월부터 10명(기본)", apply: (plan) => plan },
    { label: "3월부터 14명", apply: (plan) => addNuri(plan, 4) },
    { label: "15명, 충원 없이", apply: (plan) => { plan.hiring.enabled = false; return addNuri(plan, 5); } },
    { label: "15명 + 정교사 충원", apply: (plan) => addNuri(plan, 5) },
    { label: "17명 + 정교사 충원", apply: (plan) => addNuri(plan, 7) }
  ];

  const scenarios = Object.fromEntries(BUDGET_2027.scenarios().map((item) => [item.id, item]));
  const LUMP_SUM_PREFIXES = ["2월 위로금", "2월 일시금"];

  function settings() {
    return {
      share: Math.max(0, Number($("#incentive-share").value) || 0) / 100,
      cap: Math.max(0, Math.round(Number($("#incentive-cap").value) || 0))
    };
  }

  function planFor(id) {
    const plan = Budget.clone(scenarios[id].plan);
    if (plan.incentive && plan.incentive.enabled) {
      const { share, cap } = settings();
      plan.incentive.share = share;
      plan.incentive.capPerPersonMonthly = cap;
    }
    return plan;
  }

  const lineTotal = (result, key) => result.months.reduce((total, month) => total + (month.cost.find((line) => line.key === key) || { amount: 0 }).amount, 0);

  // 정교사 1인 연 보수: 고정급·수당 + (원아 연동 인상 + 흑자 성과금)의 1인 몫(사업주 부담 제외) + 2월 일시금 1인 몫.
  function teacherPay(plan, result) {
    const teachers = plan.staff.filter((staff) => staff.kind === "director" || staff.kind === "teacher");
    const perHead = (total, rule) => (rule && rule.enabled ? total / (1 + (Number(rule.employerRate) || 0)) / Math.max(1, Budget.won(rule.recipients)) : 0);
    const lump = plan.expenses.filter((item) => LUMP_SUM_PREFIXES.some((prefix) => (item.name || "").startsWith(prefix)))
      .reduce((total, item) => total + item.months.reduce((sum, value) => sum + Budget.won(value), 0), 0) / Math.max(1, teachers.length);
    const extra = perHead(lineTotal(result, "bonus"), plan.bonus) + perHead(lineTotal(result, "incentive"), plan.incentive) + lump;
    return teachers.map((staff) => ({ role: staff.role, pay: Math.round(Budget.monthlyPay(staff) * 12 + Budget.won(staff.holidayAllowance) + Budget.won(staff.outingAllowance) + Budget.won(staff.birthdayAllowance) + extra) }));
  }

  function renderProfit() {
    const baseByCase = CASES.map((item) => Budget.calculate(item.apply(planFor("base-2027"))).profit);
    const head = `<tr><th>안</th>${CASES.map((item) => `<th>${item.label}</th>`).join("")}</tr>`;
    const rows = PROPOSALS.map((proposal) => {
      const cells = CASES.map((item, index) => {
        const profit = Budget.calculate(item.apply(planFor(proposal.id))).profit;
        const diff = profit - baseByCase[index];
        return `<td class="money ${cls(profit)}">${signed(profit)}${proposal.id === "base-2027" ? "" : `<br><small class="${cls(diff)}">(${signed(diff)})</small>`}</td>`;
      }).join("");
      return `<tr><th scope="row">${escapeHtml(proposal.short)}</th>${cells}</tr>`;
    }).join("");
    $("#profit-table").innerHTML = head + rows;
  }

  function renderBase() {
    const head = "<tr><th>안</th><th>연 손익</th><th>3~12월 월평균</th><th>12월 말 현금</th><th>현금 마이너스 시작</th><th>손익분기(충원 없이 / 충원 포함)</th></tr>";
    const rows = PROPOSALS.map((proposal) => {
      const plan = planFor(proposal.id);
      const result = Budget.calculate(plan);
      const noHire = Budget.clone(plan);
      noHire.hiring.enabled = false;
      const beNoHire = Budget.breakEven(noHire);
      const beHire = Budget.breakEven(plan, "nuri3", 2, 40, Budget.won(plan.hiring.minChildren));
      return `<tr><th scope="row">${escapeHtml(proposal.short)}</th><td class="money ${cls(result.profit)}">${signed(result.profit)}</td><td class="money ${cls(result.marchToDecemberAverage)}">${signed(result.marchToDecemberAverage)}</td><td class="money ${cls(result.endingCash)}">${signed(result.endingCash)}</td><td>${result.firstNegativeMonth ? `${result.firstNegativeMonth}월` : "없음"}</td><td>${beNoHire ? beNoHire.children : "-"}명 / ${beHire ? beHire.children : "-"}명</td></tr>`;
    }).join("");
    $("#base-table").innerHTML = head + rows;
  }

  function renderPay() {
    const cases = [CASES[0], CASES[2]];
    const basePays = cases.map((item) => { const plan = item.apply(planFor("base-2027")); return teacherPay(plan, Budget.calculate(plan)); });
    const roles = basePays[0].map((item) => item.role);
    const head = `<tr><th rowspan="2">안</th>${cases.map((item) => `<th colspan="${roles.length}">${item.label}</th>`).join("")}</tr><tr>${cases.map(() => roles.map((role) => `<th>${escapeHtml(role)}</th>`).join("")).join("")}</tr>`;
    const rows = PROPOSALS.map((proposal) => {
      const cells = cases.map((item, caseIndex) => {
        const plan = item.apply(planFor(proposal.id));
        return teacherPay(plan, Budget.calculate(plan)).map((entry, index) => {
          const diff = entry.pay - basePays[caseIndex][index].pay;
          return `<td class="money">${fmt(entry.pay)}${proposal.id === "base-2027" ? "" : `<br><small class="${cls(diff)}">(${signed(diff)})</small>`}</td>`;
        }).join("");
      }).join("");
      return `<tr><th scope="row">${escapeHtml(proposal.short)}</th>${cells}</tr>`;
    }).join("");
    $("#pay-table").innerHTML = head + rows;
  }

  function renderRaise() {
    const base = Budget.calculate(planFor("base-2027")).profit;
    const rows = [1, 3, 5].map((percent) => {
      const plan = planFor("base-2027");
      for (const staff of plan.staff) {
        if (staff.kind === "director" || staff.kind === "teacher") staff.baseSalary = Math.round((Budget.won(staff.baseSalary) * (1 + percent / 100)) / 10) * 10;
      }
      const profit = Budget.calculate(plan).profit;
      return `<tr><th scope="row">기본급 +${percent}%</th><td class="money ${cls(profit)}">${signed(profit)}</td><td class="money neg">${signed(profit - base)}</td></tr>`;
    }).join("");
    $("#raise-table").innerHTML = `<tr><th>인상</th><th>연 손익</th><th>현행 대비</th></tr>${rows}`;
  }

  function renderNotes() {
    $("#proposal-notes").innerHTML = PROPOSALS.map((proposal) => `<li><strong>${escapeHtml(proposal.short)}</strong>: ${escapeHtml(proposal.note)}</li>`).join("")
      + "<li><strong>공통 전제</strong>: 원아는 실제 반 인원(1월 15명, 2월 17명, 3월부터 10명), 직원 6명(정교사 3·누리보조·연장·조리). 보조교사 인건비 지원 월 1,202,830원은 받는다고 가정했다(확인 필요, 못 받으면 연 -14,433,960원).</li>";
  }

  function renderAll() {
    renderProfit();
    renderBase();
    renderPay();
  }

  $("#incentive-share").addEventListener("input", renderAll);
  $("#incentive-cap").addEventListener("input", renderAll);
  renderAll();
  renderRaise();
  renderNotes();
})();
