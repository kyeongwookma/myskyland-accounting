(function () {
  "use strict";

  const STORAGE_KEY = "skyland-budget";
  const SCHEMA_VERSION = 1;
  const { MONTHS, MONTH_LABELS, CLASSES } = Budget;
  const $ = (selector) => document.querySelector(selector);
  const fmt = (value) => Math.round(Number(value) || 0).toLocaleString("ko-KR");
  const signed = (value) => (value < 0 ? `적자 ${fmt(-value)}원` : `흑자 ${fmt(value)}원`);
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const STAFF_KINDS = { director: "대표교사", teacher: "정교사", assistant: "보조교사", extended: "연장교사", cook: "조리사", other: "기타" };
  const EXPENSE_GROUPS = { personnel: "인건비성", event: "행사", committee: "소위운영", operation: "운영·기타" };

  let state = loadState();
  let activeTab = "enrollment";

  function freshState() {
    const scenarios = BUDGET_2027.scenarios();
    return { schemaVersion: SCHEMA_VERSION, activeId: scenarios[0].id, scenarios };
  }

  function loadState() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshState();
    try {
      const parsed = JSON.parse(raw);
      if (parsed.schemaVersion === SCHEMA_VERSION && Array.isArray(parsed.scenarios) && parsed.scenarios.length) return parsed;
      throw new Error(`지원하지 않는 저장 형식(schemaVersion ${parsed.schemaVersion})`);
    } catch (error) {
      const backupKey = `${STORAGE_KEY}-unreadable-${Date.now()}`;
      localStorage.setItem(backupKey, raw);
      alert(`저장된 예산 자료를 읽지 못해 기본안으로 시작합니다. 기존 자료는 브라우저 저장소의 ${backupKey}에 그대로 보관했습니다.\n(${error.message})`);
      return freshState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    $("#save-status").textContent = `이 브라우저에 저장됨 (${new Date().toLocaleTimeString("ko-KR")})`;
  }

  const scenario = () => state.scenarios.find((item) => item.id === state.activeId) || state.scenarios[0];
  const plan = () => scenario().plan;

  function toast(message) {
    const element = $("#toast");
    element.textContent = message;
    element.classList.add("show");
    setTimeout(() => element.classList.remove("show"), 2200);
  }

  function setPath(target, path, value) {
    const keys = path.split(".");
    let node = target;
    for (const key of keys.slice(0, -1)) node = node[key];
    node[keys[keys.length - 1]] = value;
  }

  function getPath(target, path) {
    return path.split(".").reduce((node, key) => (node == null ? undefined : node[key]), target);
  }

  // 입력 칸 생성. 숫자는 원 단위 정수, 시간·일수처럼 소수가 필요한 칸은 step을 넘긴다.
  const numberInput = (path, { step = 1, min = 0, label = "" } = {}) =>
    `<input type="number" inputmode="decimal" data-path="${path}" data-type="number" step="${step}" min="${min}" value="${escapeHtml(getPath(plan(), path) ?? 0)}" aria-label="${escapeHtml(label)}">`;
  const textInput = (path, label) => `<input type="text" data-path="${path}" data-type="text" value="${escapeHtml(getPath(plan(), path) ?? "")}" aria-label="${escapeHtml(label)}">`;
  const selectInput = (path, options, label) =>
    `<select data-path="${path}" data-type="text" aria-label="${escapeHtml(label)}">${Object.entries(options).map(([value, text]) => `<option value="${value}" ${getPath(plan(), path) === value ? "selected" : ""}>${text}</option>`).join("")}</select>`;
  const checkbox = (path, label) => `<input type="checkbox" data-path="${path}" data-type="boolean" ${getPath(plan(), path) ? "checked" : ""} aria-label="${escapeHtml(label)}">`;
  const monthHeader = (extra = "") => `<tr><th>항목</th>${MONTH_LABELS.map((label) => `<th>${label}</th>`).join("")}${extra}</tr>`;

  function renderEnrollment() {
    const rows = CLASSES.map((item) => `<tr><th scope="row">${item.label}</th>${MONTH_LABELS.map((label, month) => `<td>${numberInput(`enrollment.${item.key}.${month}`, { label: `${label} ${item.label}` })}</td>`).join("")}<td><button class="button ghost small" type="button" data-copy-march="${item.key}">3월 값 → 12월까지</button></td></tr>`).join("");
    const totals = `<tr class="calculated-cell"><th scope="row">원아 합계</th>${MONTH_LABELS.map((_, month) => `<td class="money" data-calc="children-${month}"></td>`).join("")}<td></td></tr>`
      + `<tr class="calculated-cell"><th scope="row">직원 수</th>${MONTH_LABELS.map((_, month) => `<td class="money" data-calc="staff-count-${month}"></td>`).join("")}<td></td></tr>`;
    $("#tab-enrollment").innerHTML = `<div class="card"><h2>월별 원아 수</h2><p class="muted">학년도 반 기준으로 입력합니다. 1~2월은 지난 학년도 반, 3월부터는 새 학년도 반입니다(예: 2023년생은 1~2월 영아 만2세, 3월부터 누리 만3세). 입력하면 아래 요약과 결과가 바로 다시 계산됩니다.</p><div class="table-wrap"><table class="budget-table">${monthHeader("<th></th>")}${rows}${totals}</table></div></div>`;
  }

  function rateRow(label, key, note = "") {
    const value = plan().rates[key];
    const cells = Array.isArray(value)
      ? `<td>${numberInput(`rates.${key}.0`, { label: `${label} 1~2월` })}</td><td>${numberInput(`rates.${key}.1`, { label: `${label} 3~12월` })}</td>`
      : `<td colspan="2">${numberInput(`rates.${key}`, { label })}</td>`;
    return `<tr><th scope="row">${label}</th>${cells}<td class="muted">${note}</td></tr>`;
  }

  function renderRates() {
    const fixed = plan().fixedSubsidies.map((item, index) => `<tr><th scope="row">${textInput(`fixedSubsidies.${index}.name`, "보조금 이름")}</th>${MONTH_LABELS.map((label, month) => `<td>${numberInput(`fixedSubsidies.${index}.months.${month}`, { label: `${item.name} ${label}` })}</td>`).join("")}<td><button class="button ghost small" type="button" data-remove="fixedSubsidies" data-index="${index}">삭제</button></td></tr>`).join("");
    $("#tab-rates").innerHTML = `<div class="card"><h2>원아 1명당 단가</h2><p class="muted">1~2월과 3~12월 단가가 다를 수 있는 항목은 칸이 둘입니다. 2027년 단가가 고시되면 3~12월 칸을 바꿉니다.</p>
      <div class="table-wrap"><table class="budget-table"><tr><th>항목</th><th>1~2월</th><th>3~12월</th><th>계산 기준</th></tr>
      ${rateRow("아이사랑(누리)", "iSarangNuri", "누리 1명당")}
      ${rateRow("아이사랑(영아 만2세)", "iSarangInfant2", "만2세 1명당")}
      ${rateRow("아이사랑(영아 만1세)", "iSarangInfant1", "만1세 1명당")}
      ${rateRow("기관보육료(만2세)", "institutionInfant2", "만2세 1명당. 영아반 인센티브 결원 단가로도 쓴다")}
      ${rateRow("기관보육료(만1세)", "institutionInfant1", "만1세 1명당. 영아반 인센티브 결원 단가로도 쓴다")}
      ${rateRow("유아 급식비(선도교육청)", "seondoPerNuri", "누리 1명당")}
      ${rateRow("누리과정운영비", "nuriOperationPerNuri", "누리 1명당")}
      ${rateRow("누리추가지원금", "nuriExtraPerNuri", "누리 1명당")}
      ${rateRow("필요경비 보조금", "requiredCostPerAge45", "만4·5세 1명당")}
      ${rateRow("운영비지원금", "operationPerChild", "전체 원아 1명당")}
      ${rateRow("급식비지원금", "mealSubsidyPerChild", "전체 원아 1명당")}
      ${rateRow("영아 운영비", "infantOperationPerInfant", "영아 1명당")}
      ${rateRow("영아 표준보육(정액)", "infantClassFixed", "영아가 1명 이상이면 월 정액")}
      ${rateRow("조합비", "memberFee", "전체 원아 1명당")}
      ${rateRow("청소비", "cleaningFee", "전체 원아 1명당(지출은 4번 탭의 청소비)")}
      ${rateRow("공공교회비", "churchFee", "전체 원아 1명당, 같은 금액을 납부")}
      ${rateRow("적자분담금", "deficitSharePerChild", "전체 원아 1명당 월 부과액")}
      </table></div></div>
      <div class="card"><h2>영아반 인센티브(결원 보전)</h2><p class="muted">현원이 기준 인원 이상이고 정원 이하이면 결원 1명당 기관보육료 단가를 받습니다. 2026년 예산 계산식 기준이므로 2027년 지침을 확인해 바꿉니다.</p>
      <div class="table-wrap"><table class="budget-table"><tr><th>반</th><th>정원</th><th>기준 인원</th></tr>
      <tr><th scope="row">영아 만2세</th><td>${numberInput("rates.infant2Capacity", { label: "만2세 정원" })}</td><td>${numberInput("rates.infant2MinCount", { label: "만2세 기준 인원" })}</td></tr>
      <tr><th scope="row">영아 만1세</th><td>${numberInput("rates.infant1Capacity", { label: "만1세 정원" })}</td><td>${numberInput("rates.infant1MinCount", { label: "만1세 기준 인원" })}</td></tr></table></div></div>
      <div class="card"><div class="card-title-row"><h2>정액·일시 보조금</h2><button class="button secondary" type="button" data-add="fixedSubsidies">행 추가</button></div>
      <div class="table-wrap"><table class="budget-table">${monthHeader("<th></th>")}${fixed}</table></div></div>`;
  }

  function renderStaff() {
    const rows = plan().staff.map((staff, index) => `<tr>
      <td>${textInput(`staff.${index}.role`, "역할")}</td><td>${selectInput(`staff.${index}.kind`, STAFF_KINDS, "구분")}</td>
      <td>${numberInput(`staff.${index}.monthlyHours`, { step: 0.5, label: "월 기준시간" })}</td>
      <td>${numberInput(`staff.${index}.baseSalary`, { label: "기본급" })}</td><td>${numberInput(`staff.${index}.seniorityPay`, { label: "근속수당" })}</td>
      <td>${numberInput(`staff.${index}.positionPay`, { label: "직책급" })}</td><td>${numberInput(`staff.${index}.workSupportPay`, { label: "근로지원금" })}</td>
      <td>${numberInput(`staff.${index}.overtimeHours`, { step: 0.5, label: "시간외 시간" })}</td>
      <td class="money calculated-cell" data-calc="staff-overtime-${index}"></td><td class="money calculated-cell" data-calc="staff-pay-${index}"></td>
      <td>${numberInput(`staff.${index}.holidayAllowance`, { label: "명절수당(연)" })}</td><td>${numberInput(`staff.${index}.outingAllowance`, { label: "들살이수당(연)" })}</td><td>${numberInput(`staff.${index}.birthdayAllowance`, { label: "생일수당(연)" })}</td>
      <td>${checkbox(`staff.${index}.retirement`, "퇴직적립 대상")}</td>
      <td>${numberInput(`staff.${index}.startMonth`, { min: 1, label: "시작월" })}</td><td>${numberInput(`staff.${index}.endMonth`, { min: 1, label: "종료월" })}</td>
      <td><button class="button ghost small" type="button" data-remove="staff" data-index="${index}">삭제</button></td></tr>`).join("");
    $("#tab-staff").innerHTML = `<div class="card"><div class="card-title-row"><h2>직원별 월 급여</h2><button class="button secondary" type="button" data-add="staff">직원 추가</button></div>
      <p class="muted">시간외수당은 급여 계산과 같은 규칙(<code>(기본급+근속) ÷ 기준시간 × 1.5 × 시간</code>, 10원 단위 올림)입니다. 명절·들살이·생일수당은 연 금액을 적으면 12로 나눠 매달 반영합니다. 시작·종료월로 중간 입사·퇴사를 표시합니다.</p>
      <div class="table-wrap"><table class="budget-table"><tr><th>역할</th><th>구분</th><th>월 기준시간</th><th>기본급</th><th>근속</th><th>직책급</th><th>근로지원금</th><th>시간외(시간)</th><th>시간외수당</th><th>월 급여</th><th>명절(연)</th><th>들살이(연)</th><th>생일(연)</th><th>퇴직적립</th><th>시작월</th><th>종료월</th><th></th></tr>${rows}</table></div></div>
      <div class="card settings-card budget-settings"><h2>인건비 공통</h2>
      <label>최저시급(원)${numberInput("minimumWage", { label: "최저시급" })}</label>
      <label>4대보험 회사부담(1인 월)${numberInput("staffCost.employerInsurancePerHead", { label: "4대보험 회사부담" })}</label>
      <label>원장 처우개선비(사협, 월)${numberInput("staffCost.directorTreatment", { label: "원장 처우개선비" })}</label>
      <label>안식월 대체 월(쉼표로 구분)<input type="text" id="sabbatical-months" value="${escapeHtml((plan().staffCost.sabbaticalMonths || []).join(","))}"></label>
      <label>급간식 1식 단가${numberInput("meal.costPerMeal", { label: "급간식 1식 단가" })}</label>
      <label>급간식 월 일수${numberInput("meal.days", { step: 0.5, label: "급간식 월 일수" })}</label>
      <label class="inline-check">${checkbox("specialActivityFollowsSubsidy", "특별활동비 연동")} 특별활동비를 필요경비 보조금만큼 지출</label></div>`;
  }

  function renderExpenses() {
    const rows = plan().expenses.map((item, index) => `<tr><th scope="row">${textInput(`expenses.${index}.name`, "비용 이름")}</th><td>${selectInput(`expenses.${index}.group`, EXPENSE_GROUPS, "분류")}</td>${MONTH_LABELS.map((label, month) => `<td>${numberInput(`expenses.${index}.months.${month}`, { label: `${item.name} ${label}` })}</td>`).join("")}<td class="money calculated-cell" data-calc="expense-total-${index}"></td><td><button class="button ghost small" type="button" data-remove="expenses" data-index="${index}">삭제</button></td></tr>`).join("");
    $("#tab-expenses").innerHTML = `<div class="card"><div class="card-title-row"><h2>기타 비용</h2><button class="button secondary" type="button" data-add="expenses">행 추가</button></div><p class="muted">급간식비, 특별활동비, 공공교회비 납부는 원아 수로 자동 계산되므로 여기에 넣지 않습니다. 이자비용만 적고 대출원금은 5번 탭에 적습니다.</p>
      <div class="table-wrap"><table class="budget-table"><tr><th>항목</th><th>분류</th>${MONTH_LABELS.map((label) => `<th>${label}</th>`).join("")}<th>합계</th><th></th></tr>${rows}</table></div></div>`;
  }

  function renderCash() {
    const monthRow = (label, path) => `<tr><th scope="row">${label}</th>${MONTH_LABELS.map((month, index) => `<td>${numberInput(`${path}.${index}`, { label: `${label} ${month}` })}</td>`).join("")}</tr>`;
    $("#tab-cash").innerHTML = `<div class="card settings-card budget-settings"><h2>현금 흐름 기본값</h2>
      <label>시작 현금(전년 말)${numberInput("cash.startingCash", { min: -1e12, label: "시작 현금" })}</label>
      <label>대출원금 상환(월)${numberInput("cash.loanPrincipal", { label: "대출원금 상환" })}</label>
      <p class="muted">시작 현금 기본값은 2026년 10월 말 사협·어린이집 보통예금 합계입니다. 12월 말 잔액이 나오면 바꿉니다.</p></div>
      <div class="card"><h2>출자금 반환·신규 출자금</h2><p class="muted">졸업가구 출자금 반환 기본값(6월 2,100만원)은 확정 전 중간값입니다. 반환 예정액과 분할 일정이 정해지면 바꿉니다.</p>
      <div class="table-wrap"><table class="budget-table">${monthHeader()}${monthRow("출자금 반환", "cash.capitalRefunds")}${monthRow("신규 출자금", "cash.newCapital")}</table></div></div>
      <div class="card settings-card budget-settings"><h2>원아 연동 성과금(협상안)</h2>
      <label class="inline-check">${checkbox("bonus.enabled", "성과금 반영")} 성과금을 비용에 반영</label>
      <label>적용 시작월${numberInput("bonus.fromMonth", { min: 1, label: "성과금 적용 시작월" })}</label>
      <label>기준 원아 수${numberInput("bonus.baseChildren", { label: "기준 원아 수" })}</label>
      <label>초과 1명당 1인 월 금액${numberInput("bonus.perChild", { label: "1명당 금액" })}</label>
      <label>상한(초과 인원)${numberInput("bonus.maxSteps", { label: "상한" })}</label>
      <label>대상 인원${numberInput("bonus.recipients", { label: "대상 인원" })}</label>
      <label>사업주 부담률(소수)${numberInput("bonus.employerRate", { step: 0.01, label: "사업주 부담률" })}</label>
      <p class="muted">실제 협상안은 반기 평균으로 판정하지만, 예산에서는 매월 원아 수로 적립액을 추정합니다.</p></div>`;
  }

  function renderEditors() {
    renderEnrollment();
    renderRates();
    renderStaff();
    renderExpenses();
    renderCash();
  }

  function lineRows(result, kind) {
    const keys = [];
    const labels = {};
    result.months.forEach((month) => month[kind].forEach((line) => { if (!labels[line.key]) { keys.push(line.key); labels[line.key] = line.label; } }));
    return keys.map((key) => {
      const values = result.months.map((month) => (month[kind].find((line) => line.key === key) || { amount: 0 }).amount);
      return { key, label: labels[key], values, total: values.reduce((a, b) => a + b, 0) };
    }).filter((row) => row.values.some(Boolean));
  }

  function renderResultsTable(result) {
    const row = (label, values, total, className = "") => `<tr class="${className}"><th scope="row">${escapeHtml(label)}</th>${values.map((value) => `<td class="money">${fmt(value)}</td>`).join("")}<td class="money">${fmt(total)}</td></tr>`;
    const revenueRows = lineRows(result, "revenue");
    const costRows = lineRows(result, "cost");
    const monthly = (pick) => result.months.map(pick);
    $("#tab-results").innerHTML = `<div class="card"><h2>월별 손익</h2><p class="muted">금액 단위는 원입니다. 손익이 마이너스면 적자입니다.</p><div class="table-wrap"><table class="budget-table results-table">${monthHeader("<th>합계</th>")}
      ${row("원아 수", monthly((m) => m.counts.total), "", "calculated-cell")}
      <tr class="group-row"><th colspan="14">수입</th></tr>${revenueRows.map((item) => row(item.label, item.values, item.total)).join("")}
      ${row("수입 계", monthly((m) => m.revenueTotal), result.revenueTotal, "calculated-cell")}
      <tr class="group-row"><th colspan="14">지출</th></tr>${costRows.map((item) => row(item.label, item.values, item.total)).join("")}
      ${row("지출 계", monthly((m) => m.costTotal), result.costTotal, "calculated-cell")}
      ${row("손익", monthly((m) => m.profit), result.profit, "calculated-cell net-row")}
      ${row("월말 현금", result.cash, result.endingCash, "calculated-cell")}
      </table></div></div>`;
  }

  function renderCompare() {
    const rows = state.scenarios.map((item) => {
      const result = Budget.calculate(item.plan);
      const december = result.months[MONTHS - 1].counts.total;
      return `<tr${item.id === state.activeId ? ' class="calculated-cell"' : ""}><th scope="row">${escapeHtml(item.name)}</th><td class="money">${fmt(result.revenueTotal)}</td><td class="money">${fmt(result.costTotal)}</td><td class="money">${fmt(result.profit)}</td><td class="money">${fmt(result.marchToDecemberAverage)}</td><td class="money">${december}</td><td class="money">${fmt(result.endingCash)}</td><td>${result.firstNegativeMonth ? `${result.firstNegativeMonth}월` : "없음"}</td></tr>`;
    }).join("");
    $("#tab-compare").innerHTML = `<div class="card"><h2>시나리오 비교</h2><p class="muted">시나리오를 복제해 원아 수·단가·비용을 바꾸면 여기에서 나란히 비교됩니다.</p><div class="table-wrap"><table class="budget-table"><tr><th>시나리오</th><th>연 수입</th><th>연 지출</th><th>연 손익</th><th>3~12월 월평균</th><th>12월 원아</th><th>12월 말 현금</th><th>현금 마이너스 시작</th></tr>${rows}</table></div></div>`;
  }

  function renderResults() {
    const current = plan();
    const result = Budget.calculate(current);
    $("#stat-profit").textContent = signed(result.profit);
    $("#stat-revenue-cost").textContent = `수입 ${fmt(result.revenueTotal)} · 지출 ${fmt(result.costTotal)}`;
    $("#stat-average").textContent = signed(result.marchToDecemberAverage);
    const breakEven = Budget.breakEven(current);
    $("#stat-break-even").textContent = breakEven ? (breakEven.extra === 0 ? "이미 흑자" : `원아 ${breakEven.children}명(+${breakEven.extra}명)`) : "40명 추가로도 적자";
    $("#stat-cash").textContent = `${fmt(result.endingCash)}원`;
    $("#stat-cash-note").textContent = result.firstNegativeMonth ? `${result.firstNegativeMonth}월부터 마이너스 · 최저 ${fmt(result.minimumCash)}원` : `최저 ${fmt(result.minimumCash)}원`;
    $("#stat-marginal").textContent = `누리 +${fmt(Budget.marginalChild(current, "nuri3"))}원 · 영아 만2세 +${fmt(Budget.marginalChild(current, "infant2"))}원 · 영아 만1세 +${fmt(Budget.marginalChild(current, "infant1"))}원`;
    const issues = Budget.validatePlan(current, result);
    $("#budget-issues").innerHTML = issues.length
      ? issues.map((issue) => `<div class="review-item ${issue.level === "error" ? "error" : ""}"><strong>${issue.level === "error" ? "오류" : "주의"}</strong> ${escapeHtml(issue.message)}</div>`).join("")
      : `<div class="review-item ok"><strong>확인</strong> 입력 오류와 현금 부족이 없습니다.</div>`;
    const calc = {};
    result.months.forEach((month, index) => { calc[`children-${index}`] = month.counts.total; calc[`staff-count-${index}`] = month.staffCount; });
    current.staff.forEach((staff, index) => { calc[`staff-overtime-${index}`] = Budget.overtimePay(staff); calc[`staff-pay-${index}`] = Budget.monthlyPay(staff); });
    current.expenses.forEach((item, index) => { calc[`expense-total-${index}`] = item.months.reduce((total, value) => total + Budget.won(value), 0); });
    document.querySelectorAll("[data-calc]").forEach((element) => { element.textContent = fmt(calc[element.dataset.calc]); });
    renderResultsTable(result);
    renderCompare();
  }

  function renderScenarioBar() {
    $("#scenario-select").innerHTML = state.scenarios.map((item) => `<option value="${item.id}" ${item.id === state.activeId ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("");
    $("#scenario-name").value = scenario().name;
  }

  function renderAll() {
    renderScenarioBar();
    renderEditors();
    renderResults();
  }

  function showTab(name) {
    activeTab = name;
    document.querySelectorAll(".budget-tabs button").forEach((button) => button.classList.toggle("active", button.dataset.tab === name));
    document.querySelectorAll(".budget-tab").forEach((section) => section.classList.toggle("active", section.id === `tab-${name}`));
  }

  function newRow(kind) {
    if (kind === "staff") return { id: `staff-${Date.now()}`, role: "새 직원", kind: "other", monthlyHours: 209, baseSalary: 0, seniorityPay: 0, positionPay: 0, workSupportPay: 0, overtimeHours: 0, holidayAllowance: 0, outingAllowance: 0, birthdayAllowance: 0, retirement: true, startMonth: 1, endMonth: 12 };
    if (kind === "expenses") return { name: "새 비용", group: "operation", months: Array(MONTHS).fill(0) };
    return { name: "새 보조금", months: Array(MONTHS).fill(0) };
  }

  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function csvCell(value) {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  function exportCsv() {
    if (!confirm("월별 결과 CSV에는 직원별 급여가 들어갑니다. 접근이 제한된 곳에만 저장하세요. 계속할까요?")) return;
    const result = Budget.calculate(plan());
    const lines = [["항목", ...MONTH_LABELS, "합계"]];
    lines.push(["원아 수", ...result.months.map((m) => m.counts.total), ""]);
    for (const row of lineRows(result, "revenue")) lines.push([`수입: ${row.label}`, ...row.values, row.total]);
    lines.push(["수입 계", ...result.months.map((m) => m.revenueTotal), result.revenueTotal]);
    for (const row of lineRows(result, "cost")) lines.push([`지출: ${row.label}`, ...row.values, row.total]);
    lines.push(["지출 계", ...result.months.map((m) => m.costTotal), result.costTotal]);
    lines.push(["손익", ...result.months.map((m) => m.profit), result.profit]);
    lines.push(["월말 현금", ...result.cash, result.endingCash]);
    download(`예산_${scenario().name}.csv`, `\ufeff${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}`, "text/csv;charset=utf-8");
  }

  function bindEvents() {
    document.addEventListener("input", (event) => {
      const element = event.target;
      if (element.id === "scenario-name") { scenario().name = element.value; saveState(); renderScenarioBarOptionsOnly(); renderCompare(); return; }
      if (element.id === "sabbatical-months") {
        plan().staffCost.sabbaticalMonths = element.value.split(/[,\s]+/).map(Number).filter((month) => Number.isInteger(month) && month >= 1 && month <= 12);
        saveState(); renderResults(); return;
      }
      if (!element.dataset.path) return;
      let value;
      if (element.dataset.type === "boolean") value = element.checked;
      else if (element.dataset.type === "number") value = element.value === "" ? 0 : Number(element.value);
      else value = element.value;
      setPath(plan(), element.dataset.path, value);
      saveState();
      renderResults();
    });
    document.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.tab) { showTab(button.dataset.tab); return; }
      if (button.dataset.copyMarch) {
        const row = plan().enrollment[button.dataset.copyMarch];
        for (let month = 3; month < MONTHS; month += 1) row[month] = row[2];
        saveState(); renderEnrollment(); renderResults(); return;
      }
      if (button.dataset.add) { plan()[button.dataset.add].push(newRow(button.dataset.add)); saveState(); renderEditors(); renderResults(); return; }
      if (button.dataset.remove) {
        const list = plan()[button.dataset.remove];
        const item = list[Number(button.dataset.index)];
        if (!confirm(`'${item.role || item.name}' 행을 삭제할까요?`)) return;
        list.splice(Number(button.dataset.index), 1);
        saveState(); renderEditors(); renderResults();
      }
    });
    $("#scenario-select").addEventListener("change", (event) => { state.activeId = event.target.value; saveState(); renderAll(); });
    $("#duplicate-scenario").addEventListener("click", () => {
      const copy = { id: `scenario-${Date.now()}`, name: `${scenario().name} 사본`, plan: Budget.clone(plan()) };
      state.scenarios.push(copy); state.activeId = copy.id; saveState(); renderAll(); toast("시나리오를 복제했습니다.");
    });
    $("#delete-scenario").addEventListener("click", () => {
      if (state.scenarios.length === 1) { toast("시나리오가 하나뿐이라 삭제할 수 없습니다."); return; }
      if (!confirm(`'${scenario().name}' 시나리오를 삭제할까요?`)) return;
      state.scenarios = state.scenarios.filter((item) => item.id !== state.activeId);
      state.activeId = state.scenarios[0].id; saveState(); renderAll();
    });
    $("#reset-scenarios").addEventListener("click", () => {
      if (!confirm("2027 기본 시나리오 3개를 다시 추가합니다. 같은 이름의 기존 시나리오는 기본값으로 바뀝니다. 계속할까요?")) return;
      for (const fresh of BUDGET_2027.scenarios()) {
        const index = state.scenarios.findIndex((item) => item.id === fresh.id);
        if (index >= 0) state.scenarios[index] = fresh; else state.scenarios.push(fresh);
      }
      state.activeId = BUDGET_2027.scenarios()[0].id; saveState(); renderAll(); toast("기본안을 다시 불러왔습니다.");
    });
    $("#export-json").addEventListener("click", () => {
      download(`하늘땅_예산_백업_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(state, null, 2), "application/json");
      toast("백업에는 직원 급여가 들어 있습니다. 접근이 제한된 곳에 보관하세요.");
    });
    $("#import-json").addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (!file) return;
      try {
        const incoming = JSON.parse(await file.text());
        if (incoming.schemaVersion !== SCHEMA_VERSION || !Array.isArray(incoming.scenarios) || !incoming.scenarios.length) throw new Error("예산 백업 형식이 아닙니다.");
        if (confirm("현재 예산 자료를 백업 파일로 바꿀까요?")) { state = incoming; if (!state.scenarios.some((item) => item.id === state.activeId)) state.activeId = state.scenarios[0].id; saveState(); renderAll(); toast("백업을 복원했습니다."); }
      } catch (error) { alert(`복원 실패: ${error.message}`); }
      event.target.value = "";
    });
    $("#export-csv").addEventListener("click", exportCsv);
  }

  function renderScenarioBarOptionsOnly() {
    const option = $(`#scenario-select option[value="${state.activeId}"]`);
    if (option) option.textContent = scenario().name;
  }

  bindEvents();
  renderAll();
  showTab(activeTab);
})();
