(function () {
  "use strict";

  // 2027 처우·근로지원금 예시. 예산 화면과 같은 계산(Budget.calculate)으로 원아 시나리오별 흑자와 근로지원금(성과금) 배분을 보여 준다.
  // 기준은 프로그램 기본값(data/budget-2027.js)이다. 예산 화면에서 고친 값은 쓰지 않는다.
  const $ = (selector) => document.querySelector(selector);
  const fmt = (value) => Math.round(Number(value) || 0).toLocaleString("ko-KR");
  const signed = (value) => (value > 0 ? "+" : value < 0 ? "-" : "") + fmt(Math.abs(value));
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const cls = (value) => (value < 0 ? "neg" : value > 0 ? "pos" : "");
  const man = (won) => `${(won / 10000).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}만`;

  const scenarios = BUDGET_2027.scenarios();

  function applySettings(plan) {
    const share = Math.max(0, Number($("#incentive-share").value) || 0) / 100;
    const cap = Math.max(0, Math.round(Number($("#incentive-cap").value) || 0));
    const kinds = ["director", "teacher", "assistant"];
    if ($("#include-extended").checked) kinds.push("extended");
    if ($("#include-cook").checked) kinds.push("cook");
    Object.assign(plan.incentive, { enabled: true, share, capPerFteMonthly: cap, kinds });
    return plan;
  }

  const marchMix = (plan) => {
    const counts = Budget.childCounts(plan, 11);
    const parts = [`유아 ${counts.nuri}`, `만2 ${counts.infant2}`];
    if (counts.infant1) parts.push(`만1 ${counts.infant1}`);
    return `${counts.total}명(${parts.join("·")})`;
  };

  function renderExamples() {
    const withPlans = scenarios.map((item) => ({ item, plan: applySettings(Budget.clone(item.plan)) }));
    const roles = [];
    for (const { plan } of withPlans) for (const staff of plan.staff) if (plan.incentive.kinds.includes(staff.kind) && !roles.some((role) => role.id === staff.id)) roles.push({ id: staff.id, role: staff.role });
    const head = `<tr><th>시나리오</th><th>2027년 12월 원아</th><th>성과금 전 연 손익</th><th>근로지원금 적립(사업주 부담 포함)</th><th>성과금 후 연 손익</th>${roles.map((role) => `<th>${escapeHtml(role.role)}</th>`).join("")}<th>2027년 12월 말 현금</th></tr>`;
    const rows = withPlans.map(({ item, plan }) => {
      const off = Budget.clone(plan);
      off.incentive.enabled = false;
      const before = Budget.calculate(off);
      const after = Budget.calculate(plan);
      const pool = after.incentivePayouts.reduce((total, period) => total + period.pool, 0);
      const paid = (id) => after.incentivePayouts.reduce((total, period) => total + ((period.payees.find((payee) => payee.id === id) || { amount: 0 }).amount), 0);
      return `<tr><th scope="row">${escapeHtml(item.name)}</th><td>${marchMix(plan)}</td><td class="money ${cls(before.profit)}">${signed(before.profit)}</td><td class="money">${fmt(pool)}</td><td class="money ${cls(after.profit)}">${signed(after.profit)}</td>${roles.map((role) => `<td class="money">${fmt(paid(role.id))}</td>`).join("")}<td class="money ${cls(after.endingCash)}">${signed(after.endingCash)}</td></tr>`;
    }).join("");
    $("#example-table").innerHTML = head + rows;
  }

  // 근속수당 표(근속 연수 → 월 금액). 기존 표는 구간제(근로지원금 별도). 수정표(2026-12-18)는 8년까지 1년마다 1만원, 9년부터 5천원씩, 18년 이상 15만원.
  const OLD_TABLE = (years) => (years >= 14 ? 100000 : years >= 9 ? 75000 : years >= 4 ? 50000 : 20000);
  const NEW_CAP = 150000;
  const NEW_TABLE = (years) => Math.min(NEW_CAP, years <= 8 ? 20000 + years * 10000 : 100000 + (years - 8) * 5000);
  const TABLES = [
    { key: "old", label: "기존(근로지원금 별도)", short: "기존 + 근로지원금", amount: OLD_TABLE },
    { key: "new", label: "수정표(근로지원금 흡수)", short: "수정표", amount: NEW_TABLE }
  ];
  // 2027년 근속 연수(수정표의 "내년도" 표시): 대표교사 11년, 정교사A 12년, 정교사B 1년. 근로지원금은 2026년 지급액.
  const TEACHERS = [
    { id: "director", role: "대표교사", years2027: 11, workSupport: 40000 },
    { id: "teacher-a", role: "정교사A", years2027: 12, workSupport: 40000 },
    { id: "teacher-b", role: "정교사B", years2027: 1, workSupport: 0 }
  ];
  const YEARS = [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034];
  const yearsIn = (teacher, year) => Math.max(0, teacher.years2027 + (year - 2027));
  // 2026년은 기존 표 + 근로지원금(실제 지급액). 2027년부터 기존을 유지하면 표대로 오르고 근로지원금 4만원은 그대로, 수정표면 근로지원금 없이 표 금액.
  const projected = (table, teacher, year) => (year <= 2026 || table.key === "old"
    ? OLD_TABLE(yearsIn(teacher, year)) + teacher.workSupport
    : NEW_TABLE(yearsIn(teacher, year)));

  function renderTenure() {
    const marks = Array.from({ length: 19 }, (_, index) => index);
    $("#tenure-table").innerHTML = `<tr><th>근속 연수</th>${marks.map((years) => `<th>${years}년${years === marks.length - 1 ? " 이상" : ""}</th>`).join("")}</tr>`
      + TABLES.map((table) => `<tr><th scope="row">${escapeHtml(table.label)}</th>${marks.map((years) => `<td class="money">${man(table.amount(years))}</td>`).join("")}</tr>`).join("");

    const head = `<tr><th>정교사</th><th>표</th>${YEARS.map((year) => `<th>${year}년</th>`).join("")}<th>상한 도달</th></tr>`;
    const rows = TEACHERS.map((teacher) => TABLES.map((table, index) => {
      const values = YEARS.map((year) => projected(table, teacher, year));
      let capYear = `상한 ${man(100000 + teacher.workSupport)}원`;
      if (table.key === "new") {
        for (let year = 2027; year <= 2045; year += 1) if (projected(table, teacher, year) >= NEW_CAP) { capYear = `${year}년(${man(NEW_CAP)}원)`; break; }
      }
      return `<tr>${index === 0 ? `<th scope="row" rowspan="${TABLES.length}">${teacher.role}</th>` : ""}<td>${table.short}</td>${values.map((value) => `<td class="money">${man(value)}</td>`).join("")}<td>${capYear}</td></tr>`;
    }).join("")).join("");
    $("#tenure-forecast").innerHTML = head + rows;

    // 2026년 지급 방식(기존 표 + 근로지원금)을 2027년 예산 기본안에 넣었을 때보다 더 드는 돈. 예산 모델로 계산하므로 시간외·퇴직적립·안식월 대체가 함께 오른다.
    const base = scenarios.find((item) => item.id === "base-2027").plan;
    const profitWith = (table, year) => {
      const plan = Budget.clone(base);
      for (const teacher of TEACHERS) {
        const staff = plan.staff.find((item) => item.id === teacher.id);
        const oldWay = year <= 2026 || table.key === "old";
        staff.seniorityPay = oldWay ? OLD_TABLE(yearsIn(teacher, year)) : NEW_TABLE(yearsIn(teacher, year));
        staff.workSupportPay = oldWay ? teacher.workSupport : 0;
      }
      return Budget.calculate(plan).profit;
    };
    const extraCost = (table, year) => profitWith(table, 2026) - profitWith(table, year);
    const years = [2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034];
    $("#tenure-cost").textContent = `2026년 방식(기존 표 + 근로지원금)보다 1년에 더 드는 돈(정교사 3명, 시간외·퇴직적립·안식월 대체 포함, 4대보험 제외): `
      + years.map((year) => `${year}년 수정표 ${fmt(extraCost(TABLES[1], year))}원(기존 ${fmt(extraCost(TABLES[0], year))}원)`).join(", ") + ".";
  }

  function renderRaise() {
    const base = scenarios.find((item) => item.id === "base-2027").plan;
    const baseProfit = Budget.calculate(base).profit;
    const rows = [1, 3, 5].map((percent) => {
      const plan = Budget.clone(base);
      for (const staff of plan.staff) {
        if (staff.kind === "director" || staff.kind === "teacher") staff.baseSalary = Math.round((Budget.won(staff.baseSalary) * (1 + percent / 100)) / 10) * 10;
      }
      const profit = Budget.calculate(plan).profit;
      return `<tr><th scope="row">기본급 +${percent}%</th><td class="money ${cls(profit)}">${signed(profit)}</td><td class="money neg">${signed(profit - baseProfit)}</td></tr>`;
    }).join("");
    $("#raise-table").innerHTML = `<tr><th>인상</th><th>연 손익</th><th>동결 대비</th></tr>${rows}`;
  }

  for (const id of ["#incentive-share", "#incentive-cap", "#include-extended", "#include-cook"]) $(id).addEventListener("input", renderExamples);
  renderExamples();
  renderTenure();
  renderRaise();
})();
