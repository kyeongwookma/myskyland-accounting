(function () {
  "use strict";

  const STORAGE_KEY = "skyland-budget";
  const SCHEMA_VERSION = 5;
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
    return { schemaVersion: SCHEMA_VERSION, defaultsUpdated: BUDGET_2027.updated, activeId: scenarios[0].id, scenarios };
  }

  // v1 → v2: 교사 충원 규칙(hiring)과 원아 연동 인상 이름(bonus.label)이 생겼다. 예전 시나리오는 결과가 바뀌지 않도록 충원 규칙을 꺼 둔다.
  function migrate(parsed) {
    if (parsed.schemaVersion === 1) {
      for (const item of parsed.scenarios) {
        const defaults = BUDGET_2027.basePlan();
        item.plan.hiring = item.plan.hiring || { ...defaults.hiring, enabled: false };
        item.plan.bonus = { label: defaults.bonus.label, ...item.plan.bonus };
        for (const staff of item.plan.staff) staff.extraPay = staff.extraPay || 0;
      }
      parsed.schemaVersion = 2;
    }
    // v2 → v3: 영아 만0세 반(enrollment.infant0)과 그 단가가 생겼다. 예전 시나리오는 만0세 0명으로 둔다.
    if (parsed.schemaVersion === 2) {
      const defaults = BUDGET_2027.basePlan();
      for (const item of parsed.scenarios) {
        item.plan.enrollment.infant0 = item.plan.enrollment.infant0 || Array(MONTHS).fill(0);
        item.plan.rates.iSarangInfant0 = item.plan.rates.iSarangInfant0 || defaults.rates.iSarangInfant0;
        item.plan.rates.institutionInfant0 = item.plan.rates.institutionInfant0 || defaults.rates.institutionInfant0;
      }
      parsed.schemaVersion = 3;
    }
    // v3 → v4: 근로지원금(incentive, 흑자가 날 때만)이 생겼다. 예전 시나리오는 꺼 둔다.
    if (parsed.schemaVersion === 3) {
      const defaults = BUDGET_2027.basePlan();
      for (const item of parsed.scenarios) item.plan.incentive = item.plan.incentive || { ...defaults.incentive, enabled: false };
      parsed.schemaVersion = 4;
    }
    // v4 → v5: 충원 규칙이 원아 합계 기준에서 반별 교사 대 아동 비율로 바뀌었고, 근로지원금이 근무시간 비례 배분(대상 직무·8시간 환산 상한)으로 바뀌었다.
    if (parsed.schemaVersion === 4) {
      const defaults = BUDGET_2027.basePlan();
      for (const item of parsed.scenarios) {
        const { hiring, incentive } = item.plan;
        if (hiring && !hiring.ratios) { hiring.ratios = { ...defaults.hiring.ratios }; delete hiring.minChildren; }
        if (incentive && !incentive.kinds) {
          incentive.kinds = ["director", "teacher"];
          incentive.weightByHours = true;
          incentive.capPerFteMonthly = incentive.capPerPersonMonthly ?? defaults.incentive.capPerFteMonthly;
          delete incentive.capPerPersonMonthly;
          delete incentive.recipients;
        }
      }
      parsed.schemaVersion = 5;
    }
    if (parsed.schemaVersion !== SCHEMA_VERSION || !Array.isArray(parsed.scenarios) || !parsed.scenarios.length) throw new Error(`지원하지 않는 저장 형식(schemaVersion ${parsed.schemaVersion})`);
    return parsed;
  }

  function loadState() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshState();
    try {
      return migrate(JSON.parse(raw));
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
    $("#tab-enrollment").innerHTML = `<div class="card"><h2>월별 원아 수</h2><p class="muted">학년도 반 기준으로 입력합니다. 1~2월은 지난 학년도 반, 3월부터는 새 학년도 반입니다(예: 2023년생은 1~2월 영아 만2세, 3월부터 누리 만3세). 입력하면 아래 요약과 결과가 바로 다시 계산됩니다.</p><p class="muted">반 연령은 만 나이 학년도 기준입니다(엑셀·카톡의 "3세반"은 한국식 나이로 2024년생). 2027 기본안은 2024년생 신입 2명이 2월에 먼저 등원해 2월이 17명이고, 3월부터 영아 5명이 모두 2024년생(만2세)입니다. 반은 출생연도로 정하고 3월(학년도 시작)에 한꺼번에 올라갑니다. 3월부터 원아가 충원 기준(3번 탭) 이상이면 정교사 1명이 늘어 직원 수에 나타납니다.</p><div class="table-wrap"><table class="budget-table">${monthHeader("<th></th>")}${rows}${totals}</table></div></div>`;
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
      ${rateRow("아이사랑(영아 만0세)", "iSarangInfant0", "만0세 1명당")}
      ${rateRow("기관보육료(만2세)", "institutionInfant2", "만2세 1명당. 영아반 인센티브 결원 단가로도 쓴다")}
      ${rateRow("기관보육료(만1세)", "institutionInfant1", "만1세 1명당. 영아반 인센티브 결원 단가로도 쓴다")}
      ${rateRow("기관보육료(만0세)", "institutionInfant0", "만0세 1명당. 만0세반 인센티브는 반영하지 않음")}
      ${rateRow("유아 급식비(선도교육청)", "seondoPerNuri", "누리 1명당")}
      ${rateRow("누리과정운영비", "nuriOperationPerNuri", "누리 1명당")}
      ${rateRow("누리추가지원금", "nuriExtraPerNuri", "누리 1명당")}
      ${rateRow("필요경비 보조금", "requiredCostPerAge45", "만4·5세 1명당")}
      ${rateRow("운영비지원금", "operationPerChild", "전체 원아 1명당")}
      ${rateRow("급식비지원금", "mealSubsidyPerChild", "전체 원아 1명당. 2027년 인상분은 아직 반영하지 않음")}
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
      <td>${numberInput(`staff.${index}.positionPay`, { label: "직책급" })}</td><td>${numberInput(`staff.${index}.workSupportPay`, { label: "근로지원금" })}</td><td>${numberInput(`staff.${index}.extraPay`, { label: "기타수당(월)" })}</td>
      <td>${numberInput(`staff.${index}.overtimeHours`, { step: 0.5, label: "시간외 시간" })}</td>
      <td class="money calculated-cell" data-calc="staff-overtime-${index}"></td><td class="money calculated-cell" data-calc="staff-pay-${index}"></td>
      <td>${numberInput(`staff.${index}.holidayAllowance`, { label: "명절수당(연)" })}</td><td>${numberInput(`staff.${index}.outingAllowance`, { label: "들살이수당(연)" })}</td><td>${numberInput(`staff.${index}.birthdayAllowance`, { label: "생일수당(연)" })}</td>
      <td>${checkbox(`staff.${index}.retirement`, "퇴직적립 대상")}</td>
      <td>${numberInput(`staff.${index}.startMonth`, { min: 1, label: "시작월" })}</td><td>${numberInput(`staff.${index}.endMonth`, { min: 1, label: "종료월" })}</td>
      <td><button class="button ghost small" type="button" data-remove="staff" data-index="${index}">삭제</button></td></tr>`).join("");
    $("#tab-staff").innerHTML = `<div class="card"><div class="card-title-row"><h2>직원별 월 급여</h2><button class="button secondary" type="button" data-add="staff">직원 추가</button></div>
      <p class="muted">시간외수당은 급여 계산과 같은 규칙(<code>(기본급+근속) ÷ 기준시간 × 1.5 × 시간</code>, 10원 단위 올림)입니다. 명절·들살이·생일수당은 연 금액을 적으면 12로 나눠 매달 반영합니다. 시작·종료월로 중간 입사·퇴사를 표시합니다.</p>
      <ul class="muted budget-notes">
        <li><strong>근속수당</strong>: 2027년부터 근속수당 수정표를 씁니다. 8년까지 1년마다 1만원(0년 2만 → 8년 10만), 9년부터 1년마다 5천원, 18년 이상 15만원(상한)이고, 근로지원금(대표교사·정교사A 각 4만원)은 이 표에 흡수했습니다. 2027년 대표교사 11.5만원, 정교사A 12만원, 정교사B 3만원입니다. 경력은 일반 어린이집 50%, 공동육아 100%를 인정해 다른 곳 경력도 합칩니다.</li>
        <li><strong>근로지원금</strong>은 이제 흑자가 날 때만 주는 돈입니다(5번 탭 "근로지원금"). 표의 근로지원금 칸은 0원으로 둡니다.</li>
        <li><strong>국가 처우개선비</strong>(2026년 유아반 담임 월 38만원, 영아반 28만원)는 교사에게 직접 입금되어 이 예산에 없습니다. 영아반 담임에게 차액(월 10만원)을 보전하기로 하면 그 교사의 <em>기타수당</em> 칸에 적습니다.</li>
      </ul>
      <div class="table-wrap"><table class="budget-table"><tr><th>역할</th><th>구분</th><th>월 기준시간</th><th>기본급</th><th>근속</th><th>직책급</th><th>근로지원금</th><th>기타수당</th><th>시간외(시간)</th><th>시간외수당</th><th>월 급여</th><th>명절(연)</th><th>들살이(연)</th><th>생일(연)</th><th>퇴직적립</th><th>시작월</th><th>종료월</th><th></th></tr>${rows}</table></div></div>
      <div class="card settings-card budget-settings"><h2>인건비 공통</h2>
      <label>최저시급(원)${numberInput("minimumWage", { label: "최저시급" })}</label>
      <label>4대보험 회사부담(1인 월)${numberInput("staffCost.employerInsurancePerHead", { label: "4대보험 회사부담" })}</label>
      <label>원장 처우개선비(사협, 월)${numberInput("staffCost.directorTreatment", { label: "원장 처우개선비" })}</label>
      <label>안식월 대체 월(쉼표로 구분)<input type="text" id="sabbatical-months" value="${escapeHtml((plan().staffCost.sabbaticalMonths || []).join(","))}"></label>
      <label>급간식 1식 단가${numberInput("meal.costPerMeal", { label: "급간식 1식 단가" })}</label>
      <label>급간식 월 일수${numberInput("meal.days", { step: 0.5, label: "급간식 월 일수" })}</label>
      <label class="inline-check">${checkbox("specialActivityFollowsSubsidy", "특별활동비 연동")} 특별활동비를 필요경비 보조금만큼 지출</label></div>
      <div class="card settings-card budget-settings"><h2>교사 충원 규칙</h2>
      <label class="inline-check">${checkbox("hiring.enabled", "교사 충원 반영")} 필요한 담임 수가 정교사보다 많은 달에 정교사를 더 둔다</label>
      <label>누리 1:${numberInput("hiring.ratios.nuri", { min: 1, label: "누리 교사 1명당 아동 수" })}</label>
      <label>영아 만2세 1:${numberInput("hiring.ratios.infant2", { min: 1, label: "만2세 교사 1명당 아동 수" })}</label>
      <label>영아 만1세 1:${numberInput("hiring.ratios.infant1", { min: 1, label: "만1세 교사 1명당 아동 수" })}</label>
      <label>영아 만0세 1:${numberInput("hiring.ratios.infant0", { min: 1, label: "만0세 교사 1명당 아동 수" })}</label>
      <label>적용 시작월${numberInput("hiring.fromMonth", { min: 1, label: "충원 적용 시작월" })}</label>
      <label>충원 교사 기본급${numberInput("hiring.staff.baseSalary", { label: "충원 교사 기본급" })}</label>
      <label>충원 교사 근속수당${numberInput("hiring.staff.seniorityPay", { label: "충원 교사 근속수당" })}</label>
      <label>충원 교사 시간외(시간)${numberInput("hiring.staff.overtimeHours", { step: 0.5, label: "충원 교사 시간외 시간" })}</label>
      <label>충원 교사 명절(연)${numberInput("hiring.staff.holidayAllowance", { label: "충원 교사 명절수당" })}</label>
      <label>충원 교사 들살이(연)${numberInput("hiring.staff.outingAllowance", { label: "충원 교사 들살이수당" })}</label>
      <label>충원 교사 생일(연)${numberInput("hiring.staff.birthdayAllowance", { label: "충원 교사 생일수당" })}</label>
      <label>충원한 달 추가비용(월)${numberInput("hiring.extraCost", { label: "충원한 달 추가비용" })}</label>
      <label>추가비용 이름${textInput("hiring.extraCostLabel", "추가비용 이름")}</label>
      <p class="muted">반마다 <code>올림(원아 수 ÷ 비율)</code>로 필요한 담임 수를 더하고, 정교사(대표교사 포함)보다 많으면 모자란 만큼 충원 교사를 둡니다. 기본 비율은 영유아보육법 시행규칙 기준입니다(누리는 만3세 1:15로 계산). 충원 교사도 4대보험 회사부담·퇴직적립·급간식이 함께 늘어납니다. 1~2월은 지난 학년도 반 구성이라 기본값은 3월부터 적용합니다.</p></div>`;
  }

  function renderExpenses() {
    const rows = plan().expenses.map((item, index) => `<tr><th scope="row">${textInput(`expenses.${index}.name`, "비용 이름")}</th><td>${selectInput(`expenses.${index}.group`, EXPENSE_GROUPS, "분류")}</td>${MONTH_LABELS.map((label, month) => `<td>${numberInput(`expenses.${index}.months.${month}`, { label: `${item.name} ${label}` })}</td>`).join("")}<td class="money calculated-cell" data-calc="expense-total-${index}"></td><td><button class="button ghost small" type="button" data-remove="expenses" data-index="${index}">삭제</button></td></tr>`).join("");
    $("#tab-expenses").innerHTML = `<div class="card"><div class="card-title-row"><h2>기타 비용</h2><button class="button secondary" type="button" data-add="expenses">행 추가</button></div><p class="muted">급간식비, 특별활동비, 공공교회비 납부는 원아 수로 자동 계산되므로 여기에 넣지 않습니다. 이자비용만 적고 대출원금은 5번 탭에 적습니다.</p><p class="muted">업무추진비는 교사 식대·회식(연 180만원)과 교사 모꼬지 지원(연 100만원)으로 나눴습니다. 2026년 예산 300만원은 둘을 합친 금액이고, 2025년 실적도 모꼬지 약 105만원과 그 외 약 184만원이었습니다.</p>
      <div class="table-wrap"><table class="budget-table"><tr><th>항목</th><th>분류</th>${MONTH_LABELS.map((label) => `<th>${label}</th>`).join("")}<th>합계</th><th></th></tr>${rows}</table></div></div>`;
  }

  function renderCash() {
    const monthRow = (label, path) => `<tr><th scope="row">${label}</th>${MONTH_LABELS.map((month, index) => `<td>${numberInput(`${path}.${index}`, { label: `${label} ${month}` })}</td>`).join("")}</tr>`;
    $("#tab-cash").innerHTML = `<div class="card settings-card budget-settings"><h2>현금 흐름 기본값</h2>
      <label>시작 현금(전년 말)${numberInput("cash.startingCash", { min: -1e12, label: "시작 현금" })}</label>
      <label>대출원금 상환(월)${numberInput("cash.loanPrincipal", { label: "대출원금 상환" })}</label>
      <p class="muted">시작 현금 기본값은 2026년 10월 말 사협·어린이집 보통예금 합계입니다. 2026년 12월 말 잔액이 나오면 바꿉니다.</p></div>
      <div class="card"><h2>출자금 반환·신규 출자금</h2><p class="muted">졸업가구 출자금 반환 기본값(2027년 6월 2,100만원)은 확정 전 중간값입니다. 반환 예정액과 분할 일정이 정해지면 바꿉니다.</p>
      <div class="table-wrap"><table class="budget-table">${monthHeader()}${monthRow("출자금 반환", "cash.capitalRefunds")}${monthRow("신규 출자금", "cash.newCapital")}</table></div></div>
      <div class="card settings-card budget-settings"><h2>원아 연동 인상(협상안, 기본은 꺼짐)</h2>
      <label class="inline-check">${checkbox("bonus.enabled", "원아 연동 인상 반영")} 비용에 반영</label>
      <label>결과표 이름${textInput("bonus.label", "결과표 이름")}</label>
      <label>적용 시작월${numberInput("bonus.fromMonth", { min: 1, label: "적용 시작월" })}</label>
      <label>기준 원아 수${numberInput("bonus.baseChildren", { label: "기준 원아 수" })}</label>
      <label>초과 1명당 1인 월 금액${numberInput("bonus.perChild", { label: "1명당 금액" })}</label>
      <label>상한(초과 인원)${numberInput("bonus.maxSteps", { label: "상한" })}</label>
      <label>대상 인원${numberInput("bonus.recipients", { label: "대상 인원" })}</label>
      <label>회사 부담률(4대보험·퇴직금, 소수)${numberInput("bonus.employerRate", { step: 0.01, label: "회사 부담률" })}</label>
      <p class="muted">원아가 기준 인원을 넘은 달에 <code>초과 인원(상한까지) × 1명당 금액 × 대상 인원 × (1 + 회사 부담률)</code>을 비용으로 잡습니다. 예: "15명 이상인 달부터 정교사 3명 월 2만원 인상"은 기준 14·금액 20,000·상한 1·대상 3입니다.</p></div>
      <div class="card settings-card budget-settings"><h2>근로지원금(흑자가 날 때만, 연 1회 정산)</h2>
      <label class="inline-check">${checkbox("incentive.enabled", "근로지원금 반영")} 비용에 반영</label>
      <label>결과표 이름${textInput("incentive.label", "결과표 이름")}</label>
      <label>적용 시작월${numberInput("incentive.fromMonth", { min: 1, label: "근로지원금 적용 시작월" })}</label>
      <label>정산월(쉼표로 구분)<input type="text" id="incentive-settle" value="${escapeHtml((plan().incentive.settleMonths || []).join(","))}"></label>
      <label>흑자 배분율(소수)${numberInput("incentive.share", { step: 0.05, label: "흑자 배분율" })}</label>
      <label>8시간 환산 1인 월 상한${numberInput("incentive.capPerFteMonthly", { label: "8시간 환산 1인 월 상한" })}</label>
      <label>회사 부담률(4대보험·퇴직금, 소수)${numberInput("incentive.employerRate", { step: 0.01, label: "근로지원금 회사 부담률" })}</label>
      <fieldset class="inline-check"><legend>받는 사람</legend>${Object.entries(STAFF_KINDS).filter(([kind]) => kind !== "other").map(([kind, label]) => `<label class="inline-check"><input type="checkbox" data-incentive-kind="${kind}" ${(plan().incentive.kinds || []).includes(kind) ? "checked" : ""}> ${label}</label>`).join("")}</fieldset>
      <p class="muted">정산월마다 직전 정산 다음 달부터의 손익 합계에서 대출원금 상환액을 뺀 흑자에 배분율을 곱한 금액을 그 달 비용(근로지원금 총비용)으로 잡습니다. 총비용은 교사에게 주는 근로지원금에 회사가 함께 내는 4대보험·퇴직금(근로지원금의 19%)을 더한 돈입니다. 흑자의 30%가 이 총비용입니다. 총비용은 <code>8시간 환산 1인 월 상한 × 환산 인원 × 개월 수 × (1 + 회사 부담률)</code>을 넘지 않습니다. 적자인 구간은 0원입니다. 받는 사람에게는 근무시간 비례(월 기준시간 ÷ 209)로 나눕니다. 정산별 1인 금액은 6번 탭 아래에 나옵니다.</p></div>`;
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
    $("#tab-results").innerHTML = `<div class="card"><h2>${plan().year}년 월별 손익</h2><p class="muted">금액 단위는 원입니다. 손익이 마이너스면 적자입니다.</p><div class="table-wrap"><table class="budget-table results-table">${monthHeader("<th>합계</th>")}
      ${row("원아 수", monthly((m) => m.counts.total), "", "calculated-cell")}
      <tr class="group-row"><th colspan="14">수입</th></tr>${revenueRows.map((item) => row(item.label, item.values, item.total)).join("")}
      ${row("수입 계", monthly((m) => m.revenueTotal), result.revenueTotal, "calculated-cell")}
      <tr class="group-row"><th colspan="14">지출</th></tr>${costRows.map((item) => row(item.label, item.values, item.total)).join("")}
      ${row("지출 계", monthly((m) => m.costTotal), result.costTotal, "calculated-cell")}
      ${row("손익", monthly((m) => m.profit), result.profit, "calculated-cell net-row")}
      ${row("월말 현금", result.cash, result.endingCash, "calculated-cell")}
      </table></div></div>${renderPayouts(result)}`;
  }

  // 근로지원금 정산별 1인 금액(회사 부담 제외).
  function renderPayouts(result) {
    const periods = result.incentivePayouts || [];
    if (!periods.length) return "";
    const people = [];
    for (const period of periods) for (const payee of period.payees) if (!people.some((item) => item.id === payee.id)) people.push(payee);
    const amountOf = (period, id) => (period.payees.find((item) => item.id === id) || { amount: 0 }).amount;
    const rows = periods.map((period) => `<tr><th scope="row">${plan().year}년 ${period.fromMonth}~${period.settleMonth}월</th><td class="money">${fmt(period.surplus)}</td><td class="money">${fmt(period.pool)}</td>${people.map((person) => `<td class="money">${fmt(amountOf(period, person.id))}</td>`).join("")}</tr>`).join("");
    const totals = `<tr class="calculated-cell"><th scope="row">연 합계</th><td></td><td class="money">${fmt(periods.reduce((total, period) => total + period.pool, 0))}</td>${people.map((person) => `<td class="money">${fmt(periods.reduce((total, period) => total + amountOf(period, person.id), 0))}</td>`).join("")}</tr>`;
    return `<div class="card"><h2>근로지원금 배분</h2><p class="muted">흑자는 구간 손익에서 대출원금 상환액을 뺀 금액입니다. 총비용은 교사에게 주는 근로지원금에 회사가 함께 내는 4대보험·퇴직금(근로지원금의 19%)을 더한 돈입니다. 흑자의 30%가 이 총비용입니다. 1인 금액은 교사가 받는 돈(근무시간 비례)입니다.</p>
      <div class="table-wrap"><table class="budget-table"><tr><th>정산 구간</th><th>흑자</th><th>총비용</th>${people.map((person) => `<th>${escapeHtml(person.role)}</th>`).join("")}</tr>${rows}${totals}</table></div></div>`;
  }

  function renderCompare() {
    const rows = state.scenarios.map((item) => {
      const result = Budget.calculate(item.plan);
      const december = result.months[MONTHS - 1].counts.total;
      return `<tr${item.id === state.activeId ? ' class="calculated-cell"' : ""}><th scope="row">${escapeHtml(item.name)}</th><td class="money">${fmt(result.revenueTotal)}</td><td class="money">${fmt(result.costTotal)}</td><td class="money">${fmt(result.profit)}</td><td class="money">${fmt(result.marchToDecemberAverage)}</td><td class="money">${december}</td><td class="money">${fmt(result.endingCash)}</td><td>${result.firstNegativeMonth ? Budget.monthName(item.plan, result.firstNegativeMonth - 1) : "없음"}</td></tr>`;
    }).join("");
    $("#tab-compare").innerHTML = `<div class="card"><h2>시나리오 비교</h2><p class="muted">시나리오를 복제해 원아 수·단가·비용을 바꾸면 여기에서 나란히 비교됩니다.</p><div class="table-wrap"><table class="budget-table"><tr><th>시나리오</th><th>연 수입</th><th>연 지출</th><th>연 손익</th><th>${plan().year}년 3~12월 월평균</th><th>${plan().year}년 12월 원아</th><th>${plan().year}년 12월 말 현금</th><th>현금 마이너스 시작</th></tr>${rows}</table></div></div>`;
  }

  function renderResults() {
    const current = plan();
    const result = Budget.calculate(current);
    $("#stat-profit").textContent = signed(result.profit);
    $("#stat-revenue-cost").textContent = `수입 ${fmt(result.revenueTotal)} · 지출 ${fmt(result.costTotal)}`;
    $("#stat-average").textContent = signed(result.marchToDecemberAverage);
    const breakEven = Budget.breakEven(current);
    $("#stat-break-even").textContent = breakEven ? (breakEven.extra === 0 ? "이미 흑자" : `원아 ${breakEven.children}명(+${breakEven.extra}명)`) : "40명 추가로도 적자";
    const hiring = current.hiring || {};
    let hireNote = "";
    if (hiring.enabled) {
      const noHirePlan = Budget.clone(current);
      noHirePlan.hiring.enabled = false;
      const noHire = Budget.breakEven(noHirePlan);
      hireNote = noHire && (!breakEven || noHire.children !== breakEven.children) ? ` · 충원하지 않으면 ${noHire.children}명` : "";
    }
    $("#stat-break-even-note").textContent = `${Budget.monthName(current, 2)}부터 누리 만3세를 더한다고 가정`
      + (hiring.enabled ? " · 담임 비율에 따라 정교사 충원 반영" : " · 교사 충원 미반영") + hireNote;
    $("#stat-cash").textContent = `${fmt(result.endingCash)}원`;
    $("#stat-cash-note").textContent = result.firstNegativeMonth ? `${Budget.monthName(current, result.firstNegativeMonth - 1)}부터 마이너스 · 최저 ${fmt(result.minimumCash)}원` : `최저 ${fmt(result.minimumCash)}원`;
    $("#stat-marginal").textContent = `누리 +${fmt(Budget.marginalChild(current, "nuri3"))}원 · 영아 만2세 +${fmt(Budget.marginalChild(current, "infant2"))}원 · 영아 만1세 +${fmt(Budget.marginalChild(current, "infant1"))}원`;
    const issues = Budget.validatePlan(current, result);
    if (state.defaultsUpdated !== BUDGET_2027.updated) issues.unshift({ level: "warning", message: `기본안이 ${BUDGET_2027.updated}에 바뀌었습니다(처우 동결, 근로지원금을 근속수당에 합침, 근로지원금은 흑자가 날 때만 연 1회 주는 돈으로 정교사·보조교사에게 근무시간 비례 배분, 충원은 반별 교사 대 아동 비율, 원아 예시 시나리오). 위의 '2027 기본안 다시 불러오기'를 누르면 반영됩니다. 직접 만든 시나리오는 그대로 남습니다.` });
    $("#budget-issues").innerHTML = issues.length
      ? issues.map((issue) => `<div class="review-item ${issue.level === "error" ? "error" : ""}"><strong>${issue.level === "error" ? "오류" : "경고"}</strong> ${escapeHtml(issue.message)}</div>`).join("")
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
    if (kind === "staff") return { id: `staff-${Date.now()}`, role: "새 직원", kind: "other", monthlyHours: 209, baseSalary: 0, seniorityPay: 0, positionPay: 0, workSupportPay: 0, extraPay: 0, overtimeHours: 0, holidayAllowance: 0, outingAllowance: 0, birthdayAllowance: 0, retirement: true, startMonth: 1, endMonth: 12 };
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
      if (element.id === "sabbatical-months" || element.id === "incentive-settle") {
        const months = element.value.split(/[,\s]+/).map(Number).filter((month) => Number.isInteger(month) && month >= 1 && month <= 12);
        if (element.id === "sabbatical-months") plan().staffCost.sabbaticalMonths = months;
        else plan().incentive.settleMonths = months;
        saveState(); renderResults(); return;
      }
      if (element.dataset.incentiveKind) {
        const kinds = new Set(plan().incentive.kinds || []);
        if (element.checked) kinds.add(element.dataset.incentiveKind); else kinds.delete(element.dataset.incentiveKind);
        plan().incentive.kinds = [...kinds];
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
      if (!confirm("2027 기본 시나리오를 다시 추가합니다. 같은 이름의 기존 시나리오는 기본값으로 바뀌고, 직접 만든 시나리오는 그대로 남습니다. 계속할까요?")) return;
      const defaults = BUDGET_2027.scenarios();
      const defaultIds = new Set(defaults.map((item) => item.id));
      state.scenarios = defaults.concat(state.scenarios.filter((item) => !defaultIds.has(item.id) && !(BUDGET_2027.retiredIds || []).includes(item.id)));
      state.defaultsUpdated = BUDGET_2027.updated;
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
        let incoming;
        try { incoming = migrate(JSON.parse(await file.text())); } catch { throw new Error("예산 백업 형식이 아닙니다."); }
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
