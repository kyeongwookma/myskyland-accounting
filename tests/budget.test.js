"use strict";

const assert = require("node:assert/strict");
const Budget = require("../budget.js");
const Defaults = require("../data/budget-2027.js");

const scenarioPlan = (id) => Defaults.scenarios().find((item) => item.id === id).plan;

// 기대값은 2027년 예산 v5 엑셀 가정에 직원 6명(기존 누리보조 육아휴직, 현 보조교사가 누리보조 전환), 급식비지원 인당 7,400원,
// 처우 동결(근로지원금 4만원을 근속수당 수정표에 흡수: 대표교사 11.5만·정교사A 12만·정교사B 3만, 시간외수당 기준도 함께 오름)을 반영해 계산한 결과다.
const base = Defaults.basePlan();
const result = Budget.calculate(base);
assert.equal(result.revenueTotal, 200139700, "기본안 연 수입");
assert.equal(result.costTotal, 229609174, "기본안 연 지출");
assert.equal(result.profit, -29469474, "기본안 연 손익");
assert.deepEqual(result.months.map((month) => month.profit), [2911048, 4027048, -2618142, -3098142, -3918142, -4866217, -2618142, -2618142, -2618142, -3118142, -5018142, -5916217], "기본안 월별 손익");
assert.deepEqual(result.months.map((month) => month.counts.total), [15, 17, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10], "1월 15명, 2월 17명(2024년생 신입 2명 조기 등원), 3월부터 10명");
assert.deepEqual(result.months.map((month) => month.counts.infant1), [3, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "2024년생은 1~2월 만1세, 3월부터 만2세라 만1세가 없다");

// 동결: 근로지원금은 0원이고 근속수당 11.5만원에 들어가 시간외수당 기준도 오른다.
const director = base.staff.find((staff) => staff.id === "director");
assert.equal(director.workSupportPay, 0);
assert.equal(director.seniorityPay, 115000);
assert.equal(Budget.overtimePay(director), 84510, "(224만 + 11.5만) ÷ 209 × 1.5 × 5시간, 10원 올림");

// 2월 2024년생 5명은 2026학년도 만1세반 단가로 받는다.
assert.equal(result.months[1].revenue.find((line) => line.key === "iSarang").amount, 6 * 411000 + 3 * 411000 + 3 * 414000 + 5 * 500000, "2월 아이사랑");
assert.equal(result.months[1].revenue.find((line) => line.key === "institution").amount, 3 * 256200 + 5 * 376950, "2월 기관보육료");

// 영아반 인센티브: 1월 만1반 3명은 결원 2명분, 2월 만1반 5명은 정원이라 0, 3월부터 만2반 5명은 결원 2명분.
assert.deepEqual(result.months.slice(0, 3).map((month) => month.revenue.find((line) => line.key === "infantIncentive").amount), [753900, 0, 512400]);
const fewerInfants = Defaults.basePlan();
fewerInfants.enrollment.infant2 = fewerInfants.enrollment.infant2.map((count, month) => (month >= 2 ? 3 : count));
const fewerResult = Budget.calculate(fewerInfants);
assert.equal(fewerResult.months[2].revenue.find((line) => line.key === "infantIncentive").amount, 0, "만2반 3명은 기준 미달");
assert.equal(fewerResult.profit, -56157474, "영아 2명이 빠지면 인센티브까지 사라진다");

// 탈퇴 예정 가구가 남으면 3월부터 누리 1명분(월 962,310원 × 10개월)만큼 좋아진다(근로지원금이 붙지 않는 적자 구간).
assert.equal(Budget.calculate(scenarioPlan("stay-2027")).profit - result.profit, 962310 * 10);

// 보조교사 인건비 지원이 빠지면 적자가 그만큼(월 1,202,830원 × 12) 커진다.
const noAssistantSubsidy = Defaults.basePlan();
noAssistantSubsidy.fixedSubsidies.find((item) => item.name.startsWith("보조교사 인건비 지원")).months = Array(12).fill(0);
assert.equal(Budget.calculate(noAssistantSubsidy).profit, -29469474 - 1202830 * 12);

// 영아반 인센티브 경계: 기준 인원 미만·정원 초과는 0, 기준 이상이면 결원 × 단가.
assert.equal(Budget.infantIncentive(3, 7, 4, 256200), 0, "만2세 3명은 기준 미달");
assert.equal(Budget.infantIncentive(4, 7, 4, 256200), 768600, "만2세 4명은 결원 3명분");
assert.equal(Budget.infantIncentive(7, 7, 4, 256200), 0, "정원을 채우면 결원 0");
assert.equal(Budget.infantIncentive(8, 7, 4, 256200), 0, "정원 초과는 음수가 아니라 0");

// 시간외수당은 급여 규칙과 같이 10원 단위 올림이다. 기타수당은 월 급여에 들어가지만 시간외 기준에는 들어가지 않는다.
assert.equal(Budget.overtimePay({ baseSalary: 2240000, seniorityPay: 75000, monthlyHours: 209, overtimeHours: 5 }), 83080);
assert.equal(Budget.overtimePay({ baseSalary: 1000000, monthlyHours: 0, overtimeHours: 5 }), 0, "기준시간 0이면 시간외 0");
assert.equal(Budget.monthlyPay({ baseSalary: 2240000, seniorityPay: 20000, extraPay: 100000, monthlyHours: 209, overtimeHours: 5 }), 2240000 + 20000 + 100000 + 81110, "영아반 차액 같은 기타수당");

// 교사 충원 규칙: 반별 교사 대 아동 비율로 필요한 담임이 정교사 3명보다 많을 때만 늘린다.
const withChildren = (plan, additions) => {
  for (const [key, extra] of Object.entries(additions)) plan.enrollment[key] = plan.enrollment[key].map((count, month) => (month >= 2 ? count + extra : count));
  return plan;
};
const staffCounts = (plan) => Budget.calculate(plan).months.map((month) => month.staffCount);
assert.equal(Budget.requiredTeachers(base, result.months[2].counts), 2, "3월 유아 5·만2 5는 담임 2명");
assert.deepEqual(staffCounts(withChildren(Defaults.basePlan(), { infant2: 2, infant1: 5 })), Array(12).fill(6), "만2 7·만1 5·유아 5(17명)는 담임 3명이라 충원 없음");
assert.deepEqual(staffCounts(withChildren(Defaults.basePlan(), { nuri3: 11 })), Array(12).fill(6), "유아 16명은 2반 + 만2 1반 = 3명");
const fourClasses = withChildren(Defaults.basePlan(), { nuri3: 11, infant1: 1 });
assert.deepEqual(staffCounts(fourClasses), [6, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7], "담임 4명이 필요하면 3월부터 1명 충원(1~2월은 적용 안 함)");
assert.equal(Budget.calculateMonth(fourClasses, 2).cost.find((line) => line.key === "staff-hired-teacher").amount, Budget.monthlyPay(base.hiring.staff), "충원 교사 급여");
fourClasses.hiring.extraCost = 20000;
assert.equal(Budget.calculate(fourClasses).months.reduce((total, month) => total + month.cost.find((line) => line.key === "hiringExtra").amount, 0), 200000, "충원한 달에만 추가비용");

// 손익분기: 누리 만3세를 3월부터 더할 때 처음 흑자가 되는 인원(유아 15명까지는 1반이라 충원 없음).
assert.deepEqual(Budget.breakEven(base), { extra: 4, children: 14 }, "손익분기 14명");
assert.ok(Budget.calculate(withChildren(Defaults.basePlan(), { nuri3: 3 })).profit < 0, "13명은 적자");

// 원아 연동 인상은 기준 인원 초과분만, 상한까지만 적립한다.
const withBonus = (plan) => { plan.bonus.enabled = true; return plan; };
const bonusMonth = Budget.calculateMonth(withChildren(withBonus(Defaults.basePlan()), { nuri3: 9 }), 2).cost.find((line) => line.key === "bonus").amount;
assert.equal(bonusMonth, Math.round(3 * 70000 * 3 * 1.19), "19명은 상한 3명분");
assert.equal(Budget.calculateMonth(withChildren(withBonus(Defaults.basePlan()), { nuri3: 12 }), 2).cost.find((line) => line.key === "bonus").amount, bonusMonth, "상한을 넘는 원아는 인상을 늘리지 않는다");
assert.equal(Budget.calculateMonth(withBonus(Defaults.basePlan()), 1).cost.find((line) => line.key === "bonus").amount, 0, "적용 시작월(3월) 전에는 2월 17명이어도 없음");
assert.equal(Budget.calculateMonth(base, 2).cost.find((line) => line.key === "bonus").amount, 0, "기본안은 원아 연동 인상 없음");

// 근로지원금(흑자가 날 때만): 연 1회, 2027년 3~12월 손익에서 대출원금을 뺀 흑자의 30%(회사 4대보험·퇴직금 부담 포함 총비용)를 12월 비용으로 잡는다.
// 정교사 3명(209시간)과 누리보조(131시간)에게 근무시간 비례로 나누고, 8시간 환산 1인 월 10만원 × 10개월을 넘지 않는다. 연 적자면 0.
const FTE = 3 + 131 / 209;
const incentiveTotal = (outcome) => outcome.months.reduce((total, month) => total + month.cost.find((line) => line.key === "incentive").amount, 0);
const expectedPool = (plan) => {
  const off = Budget.clone(plan);
  off.incentive.enabled = false;
  const span = Budget.calculate(off).months.slice(2);
  const surplus = span.reduce((total, item) => total + item.profit, 0) - 420000 * span.length;
  return surplus > 0 ? Math.round(Math.min(surplus * 0.3, 100000 * FTE * span.length * 1.19)) : 0;
};
assert.equal(incentiveTotal(result), 0, "10명이면 적자라 근로지원금 없음");
assert.deepEqual(result.incentivePayouts.map((period) => [period.fromMonth, period.settleMonth, period.pool]), [[3, 12, 0]], "3~12월을 12월에 한 번 정산");

const infantClass = scenarioPlan("infant1-2027");
const pool = expectedPool(infantClass);
const infantResult = Budget.calculate(infantClass);
assert.ok(pool > 0, "만1반 3명이 생기면 연 흑자");
assert.equal(infantResult.months[11].cost.find((line) => line.key === "incentive").amount, pool, "12월에 연 흑자의 30%를 비용으로");
assert.equal(incentiveTotal(infantResult), pool, "12월 외에는 0");
const payees = infantResult.incentivePayouts[0].payees;
const pay = (id) => payees.find((item) => item.id === id).amount;
assert.equal(pay("teacher-a"), Math.round((pool / 1.19) / FTE), "정교사 1명 몫");
assert.equal(pay("assistant-2"), Math.round((pool / 1.19) * (131 / 209) / FTE), "누리보조는 근무시간 비례");
assert.ok(!payees.some((item) => item.id === "cook" || item.id === "extended"), "조리사·연장교사는 기본 대상이 아니다");

// 6월부터 들어와 3~5월이 적자여도 연 합계로 따지므로 그 적자를 메운 뒤의 흑자만 나눈다.
const june = scenarioPlan("infant5-june-2027");
assert.equal(incentiveTotal(Budget.calculate(june)), expectedPool(june), "연 합계 흑자 기준");

const big = withChildren(Defaults.basePlan(), { infant2: 2, infant1: 5, nuri3: 5 });
assert.equal(incentiveTotal(Budget.calculate(big)), Math.round(100000 * FTE * 10 * 1.19), "흑자가 커도 8시간 환산 1인 월 10만원 × 10개월 상한");

// 현금: 기본안은 6월 출자금 반환·대출원금이 쌓여 11월에 마이너스가 되고 검토 목록에 경고(입력 오류 아님)로 나온다.
assert.equal(result.firstNegativeMonth, 11, "기본안 현금 마이너스 시작 월");
const issues = Budget.validatePlan(base, result);
assert.ok(issues.some((issue) => issue.level === "warning" && issue.message.includes("2027년 11월 말 현금")), "현금 부족 경고");

// 최저임금 미달 직원은 오류로 알린다. 충원 교사도 검사한다.
const lowWage = Defaults.basePlan();
lowWage.staff[1].baseSalary = 2160000;
lowWage.staff[1].seniorityPay = 0;
assert.ok(Budget.validatePlan(lowWage, Budget.calculate(lowWage)).some((issue) => issue.message.startsWith("정교사A: 고정급 시급")), "최저임금 미달 경고");
const lowHire = Defaults.basePlan();
lowHire.hiring.staff.baseSalary = 2000000;
assert.ok(Budget.validatePlan(lowHire, Budget.calculate(lowHire)).some((issue) => issue.message.startsWith("충원 정교사: 고정급 시급")), "충원 교사 최저임금 미달 경고");

console.log("budget tests passed");
