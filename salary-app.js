(function () {
  "use strict";

  const BUDGET_STORAGE_KEY = "skyland-budget";
  const BUDGET_SCHEMA_VERSION = 1;
  const $ = (selector) => document.querySelector(selector);
  const fmt = (value) => Math.round(Number(value) || 0).toLocaleString("ko-KR");
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const signedWon = (value) => (value > 0 ? "+" : value < 0 ? "-" : "") + fmt(Math.abs(value)) + "원";
  const profitText = (value) => (value < 0 ? `적자 ${fmt(-value)}원` : `흑자 ${fmt(value)}원`);

  // 예산 화면에서 고친 2027 기본안이 이 브라우저에 있으면 그 값을, 없으면 기본값을 기준으로 삼는다.
  function loadBasePlan() {
    try {
      const raw = localStorage.getItem(BUDGET_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const saved = parsed.schemaVersion === BUDGET_SCHEMA_VERSION && Array.isArray(parsed.scenarios) && parsed.scenarios.find((item) => item.id === "base-2027");
        if (saved) return { plan: saved.plan, source: "예산 화면에 저장된 '2027 기본' 시나리오" };
      }
    } catch (error) {
      // 읽지 못하면 기본값으로 시작한다. 저장된 예산 자료는 건드리지 않는다.
    }
    return { plan: BUDGET_2027.basePlan(), source: "프로그램 기본값(예산 화면에 저장된 자료가 없습니다)" };
  }

  const { plan: basePlan, source } = loadBasePlan();
  const teachers = basePlan.staff.filter((staff) => staff.kind === "teacher");
  const current = Budget.calculate(basePlan);
  const currentSalaries = Object.fromEntries(teachers.map((staff) => [staff.id, Budget.won(staff.baseSalary)]));
  let salaries = { ...currentSalaries };

  const startMonth = () => Number($("#raise-start").value) || 1;
  const fixedHourly = (staff) => (Budget.won(staff.baseSalary) + Budget.won(staff.seniorityPay) + Budget.won(staff.positionPay) + Budget.won(staff.workSupportPay)) / (Number(staff.monthlyHours) || 1);

  function renderInputs() {
    $("#salary-inputs").innerHTML = teachers.map((staff) => `<tr data-id="${escapeHtml(staff.id)}">
      <th scope="row">${escapeHtml(staff.role)}</th>
      <td class="num">${fmt(staff.baseSalary)}</td>
      <td><input type="number" min="0" step="10" value="${salaries[staff.id]}" aria-label="${escapeHtml(staff.role)} 협상안 월 기본급" data-salary="${escapeHtml(staff.id)}"></td>
      <td class="num" data-delta="${escapeHtml(staff.id)}"></td>
      <td class="num" data-rate="${escapeHtml(staff.id)}"></td></tr>`).join("");
  }

  function renderDeltas() {
    for (const staff of teachers) {
      const diff = salaries[staff.id] - currentSalaries[staff.id];
      const percent = currentSalaries[staff.id] ? (diff / currentSalaries[staff.id]) * 100 : 0;
      $(`[data-delta="${staff.id}"]`).textContent = signedWon(diff);
      $(`[data-rate="${staff.id}"]`).textContent = `${percent >= 0 ? "+" : ""}${percent.toFixed(2)}%`;
    }
  }

  const cashText = (result) => (result.firstNegativeMonth ? `${result.firstNegativeMonth}월부터` : "없음");

  function renderResults() {
    renderDeltas();
    const proposedPlan = Budget.applyRaise(basePlan, salaries, startMonth());
    const proposed = Budget.calculate(proposedPlan);
    const profitDelta = proposed.profit - current.profit;
    $("#sum-profit").textContent = profitText(proposed.profit);
    $("#sum-profit-delta").textContent = `현재 대비 ${signedWon(profitDelta)} (현재 ${profitText(current.profit)})`;
    $("#sum-cost").textContent = signedWon(proposed.costTotal - current.costTotal);
    $("#sum-cash").textContent = cashText(proposed);
    $("#sum-cash-note").textContent = `최저 현금 ${fmt(proposed.minimumCash)}원 (현재 ${cashText(current)}, 최저 ${fmt(current.minimumCash)}원)`;
    const breakEven = Budget.breakEven(proposedPlan);
    $("#sum-break-even").textContent = breakEven ? `${breakEven.children}명` : "계산 불가";

    const issues = Budget.validatePlan(proposedPlan, proposed).filter((issue) => issue.message.includes("최저시급") || issue.message.includes("현금"));
    $("#salary-issues").innerHTML = issues.length
      ? issues.map((issue) => `<div class="review-item ${issue.level === "error" ? "error" : ""}"><strong>${issue.level === "error" ? "오류" : "주의"}</strong> ${escapeHtml(issue.message)}</div>`).join("")
      : `<div class="review-item ok"><strong>확인</strong> 최저시급 미달과 현금 부족이 없습니다.</div>`;

    const minimumWage = Budget.won(basePlan.minimumWage);
    $("#salary-results").innerHTML = teachers.map((staff) => {
      const next = { ...staff, baseSalary: salaries[staff.id] };
      const hourly = fixedHourly(next);
      const gap = minimumWage ? `${hourly >= minimumWage ? "충족" : "미달"} (${fmt(hourly - minimumWage)}원)` : "최저시급 미설정";
      return `<tr><th scope="row">${escapeHtml(staff.role)}</th><td class="num">${fmt(Budget.monthlyPay(staff))}</td><td class="num">${fmt(Budget.monthlyPay(next))}</td><td class="num">${fmt(hourly)}원</td><td>${gap}</td></tr>`;
    }).join("");

    renderComparison();
  }

  function renderComparison() {
    const first = teachers[0];
    const rows = [];
    for (let rate = 0; rate <= 10; rate += 1) {
      const rateSalaries = Object.fromEntries(teachers.map((staff) => [staff.id, Budget.raisedSalary(staff.baseSalary, rate)]));
      const result = Budget.calculate(Budget.applyRaise(basePlan, rateSalaries, startMonth()));
      rows.push(`<tr><th scope="row">+${rate}%</th><td class="num">${first ? fmt(rateSalaries[first.id]) : "-"}</td><td class="num">${profitText(result.profit)}</td><td class="num">${signedWon(result.profit - current.profit)}</td><td>${cashText(result)}</td><td class="num">${fmt(result.minimumCash)}원</td></tr>`);
    }
    $("#salary-compare").innerHTML = rows.join("");
  }

  function init() {
    $("#salary-source").textContent = `기준 자료: ${source}. 이 화면에서 입력한 값은 저장되지 않으며 예산 시나리오도 바꾸지 않습니다.`;
    $("#raise-start").innerHTML = Array.from({ length: 12 }, (_, index) => `<option value="${index + 1}">${index + 1}월</option>`).join("");
    renderInputs();
    $("#salary-inputs").addEventListener("input", (event) => {
      const id = event.target.dataset.salary;
      if (!id) return;
      salaries[id] = Math.max(0, Math.round(Number(event.target.value) || 0));
      renderResults();
    });
    $("#raise-start").addEventListener("change", renderResults);
    $("#apply-rate").addEventListener("click", () => {
      const rate = Number($("#raise-rate").value) || 0;
      for (const staff of teachers) salaries[staff.id] = Budget.raisedSalary(staff.baseSalary, rate);
      renderInputs();
      renderResults();
    });
    $("#reset-salary").addEventListener("click", () => {
      salaries = { ...currentSalaries };
      renderInputs();
      renderResults();
    });
    if (!teachers.length) $("#salary-inputs").innerHTML = `<tr><td colspan="5">기본안에 정교사가 없습니다. 예산 화면의 인건비 탭에서 직원 구분을 '정교사'로 지정하세요.</td></tr>`;
    renderResults();
  }

  init();
})();
