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

  // 근속수당 표(근속 연수 → 월 금액). 기존 표는 구간제, 개편안은 해마다 오르고 15만원에서 멈춘다.
  const OLD_TABLE = (years) => (years >= 14 ? 100000 : years >= 9 ? 75000 : years >= 4 ? 50000 : 20000);
  // 개편안: 근속 1년마다 1만원(0년 2만원), 13년 이상 15만원. 지금 교사는 2027년 동결 금액에서 해마다 3월에 1만원씩 올라 상한에서 멈춘다.
  const NEW_TABLE = (years) => Math.min(150000, 20000 + years * 10000);
  const STEP = 10000;
  const CAP = 150000;
  const TABLES = [
    { key: "old", label: "기존(근로지원금 별도)", short: "기존", amount: OLD_TABLE },
    { key: "new", label: "개편안: 1년마다 1만원, 13년 이상 15만원", short: "개편안", amount: NEW_TABLE }
  ];
  const TEACHERS = [
    { id: "director", role: "대표교사", years2027: 11, workSupport: 40000 },
    { id: "teacher-a", role: "정교사A", years2027: 12, workSupport: 40000 },
    { id: "teacher-b", role: "정교사B", years2027: 0, workSupport: 0 }
  ];
  const YEARS = [2027, 2028, 2029, 2030, 2031, 2032];
  const frozen = (teacher) => OLD_TABLE(teacher.years2027) + teacher.workSupport;
  const projected = (table, teacher, year) => {
    if (year <= 2027) return frozen(teacher);
    if (table.key === "old") return OLD_TABLE(teacher.years2027 + (year - 2027)) + teacher.workSupport;
    return Math.min(CAP, frozen(teacher) + (year - 2027) * STEP);
  };

  function renderTenure() {
    const marks = [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 13, 14, 15];
    $("#tenure-table").innerHTML = `<tr><th>근속 연수</th>${marks.map((years) => `<th>${years}년</th>`).join("")}</tr>`
      + TABLES.map((table) => `<tr><th scope="row">${escapeHtml(table.label)}</th>${marks.map((years) => `<td class="money">${man(table.amount(years))}</td>`).join("")}</tr>`).join("");

    const head = `<tr><th>정교사</th><th>표</th>${YEARS.map((year) => `<th>${year}년</th>`).join("")}<th>15만원 도달</th></tr>`;
    const rows = TEACHERS.map((teacher) => TABLES.map((table, index) => {
      const values = YEARS.map((year) => projected(table, teacher, year));
      let capYear = `상한 ${man(100000 + teacher.workSupport)}원`;
      if (table.key !== "old") {
        for (let year = 2027; year <= 2045; year += 1) if (projected(table, teacher, year) >= CAP) { capYear = `${year}년 3월`; break; }
      }
      return `<tr>${index === 0 ? `<th scope="row" rowspan="${TABLES.length}">${teacher.role}</th>` : ""}<td>${table.short}</td>${values.map((value) => `<td class="money">${man(value)}</td>`).join("")}<td>${capYear}</td></tr>`;
    }).join("")).join("");
    $("#tenure-forecast").innerHTML = head + rows;

    // 2028~2031년 4년 동안 2027년 동결 금액 대비 추가로 드는 돈(월 차액 × 12 × 퇴직적립 1/12, 시간외 기준 상승분 포함, 4대보험 제외).
    const extraCost = (table, year) => TEACHERS.reduce((sum, teacher) => {
      const diff = projected(table, teacher, year) - frozen(teacher);
      const overtime = Math.ceil(((diff / 209) * 1.5 * 5) / 10) * 10;
      return sum + (diff + overtime) * 12 * (1 + 1 / 12);
    }, 0);
    const years = [2028, 2029, 2030, 2031];
    $("#tenure-cost").textContent = `2027년 동결 금액보다 더 드는 돈(정교사 3명, 퇴직적립·시간외 포함, 4대보험 제외): `
      + years.map((year) => `${year}년 개편안 ${fmt(extraCost(TABLES[1], year))}원(기존 ${fmt(extraCost(TABLES[0], year))}원)`).join(", ") + ".";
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
