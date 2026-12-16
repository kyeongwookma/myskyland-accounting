"use strict";

const assert = require("node:assert/strict");
const Budget = require("../budget.js");
const Defaults = require("../data/budget-2027.js");

// 기대값은 2027년 예산 v3 엑셀(`27년 조합` 시트)을 수식 계산기로 다시 계산한 결과다.
const base = Defaults.basePlan();
const result = Budget.calculate(base);
assert.equal(result.revenueTotal, 207760100, "기본안 연 수입");
assert.equal(result.costTotal, 245700158, "기본안 연 지출");
assert.equal(result.profit, -37940058, "기본안 연 손익");
assert.deepEqual(result.months.map((month) => month.profit), [1359836, 659836, -3079054, -3559054, -3379054, -5298649, -3079054, -3079054, -3079054, -3579054, -5479054, -6348649], "기본안 월별 손익");
assert.deepEqual(result.months.map((month) => month.counts.total), [15, 15, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10], "1~2월 15명, 3월부터 10명");

// 같은 영아 5명이라도 반 구성에 따라 영아반 인센티브가 달라진다.
const infantMix = Budget.calculate(Defaults.scenarios().find((item) => item.id === "infant-mix-2027").plan);
assert.equal(infantMix.profit, -47696558, "만2 3·만1 2면 두 반 모두 인센티브 기준 미달");
assert.equal(infantMix.months[2].revenue.find((line) => line.key === "infantIncentive").amount, 0);
assert.equal(result.months[2].revenue.find((line) => line.key === "infantIncentive").amount, 753900, "만1반 3명은 결원 2명분");

const infant2Plan = Defaults.basePlan();
infant2Plan.enrollment.infant2 = infant2Plan.enrollment.infant2.map((count, month) => (month >= 2 ? 4 : count));
assert.equal(Budget.calculate(infant2Plan).profit, -8656058, "만2세 4명이면 만2반 인센티브도 생긴다");

// 보조교사 인건비 지원이 빠지면 적자가 그만큼(월 1,202,830원 × 12) 커진다.
const noAssistantSubsidy = Defaults.basePlan();
noAssistantSubsidy.fixedSubsidies.find((item) => item.name.startsWith("보조교사 인건비 지원")).months = Array(12).fill(0);
assert.equal(Budget.calculate(noAssistantSubsidy).profit, -37940058 - 1202830 * 12);

// 영아반 인센티브 경계: 기준 인원 미만·정원 초과는 0, 기준 이상이면 결원 × 단가.
assert.equal(Budget.infantIncentive(3, 7, 4, 256200), 0, "만2세 3명은 기준 미달");
assert.equal(Budget.infantIncentive(4, 7, 4, 256200), 768600, "만2세 4명은 결원 3명분");
assert.equal(Budget.infantIncentive(7, 7, 4, 256200), 0, "정원을 채우면 결원 0");
assert.equal(Budget.infantIncentive(8, 7, 4, 256200), 0, "정원 초과는 음수가 아니라 0");

// 시간외수당은 급여 규칙과 같이 10원 단위 올림이다.
assert.equal(Budget.overtimePay({ baseSalary: 2240000, seniorityPay: 75000, monthlyHours: 209, overtimeHours: 5 }), 83080);
assert.equal(Budget.overtimePay({ baseSalary: 1000000, monthlyHours: 0, overtimeHours: 5 }), 0, "기준시간 0이면 시간외 0");

// 손익분기: 누리 만3세를 3월부터 더할 때 처음 흑자가 되는 인원.
assert.deepEqual(Budget.breakEven(base), { extra: 4, children: 14 }, "기본안 손익분기 14명");
const almost = Budget.calculate(withNuri(Defaults.basePlan(), 3));
const enough = Budget.calculate(withNuri(Defaults.basePlan(), 4));
assert.ok(almost.profit < 0 && enough.profit >= 0, "손익분기 인원 바로 아래는 적자, 그 인원은 흑자");

// 성과금은 기준 인원 초과분만, 상한까지만 적립한다.
const bonusPlan = withNuri(Defaults.basePlan(), 9); // 3월부터 19명
const bonusMonth = Budget.calculateMonth(bonusPlan, 2).cost.find((line) => line.key === "bonus").amount;
assert.equal(bonusMonth, Math.round(3 * 70000 * 3 * 1.19), "19명은 상한 3명분");
const overCap = Budget.calculateMonth(withNuri(Defaults.basePlan(), 12), 2).cost.find((line) => line.key === "bonus").amount;
assert.equal(overCap, bonusMonth, "상한을 넘는 원아는 성과금을 늘리지 않는다");
assert.equal(Budget.calculateMonth(Defaults.basePlan(), 0).cost.find((line) => line.key === "bonus").amount, 0, "적용 시작월(3월) 전에는 원아가 기준을 넘어도 성과금 없음");

// 현금: 기본안은 6월 출자금 반환·대출원금이 쌓여 10월에 마이너스가 되고 검토 목록에 오류로 나온다.
assert.equal(result.firstNegativeMonth, 10, "기본안 현금 마이너스 시작 월");
const issues = Budget.validatePlan(base, result);
assert.ok(issues.some((issue) => issue.level === "error" && issue.message.includes("10월 말 현금")), "현금 부족 오류");

// 최저임금 미달 직원은 오류로 알린다.
const lowWage = Defaults.basePlan();
lowWage.staff[1].baseSalary = 2160000;
lowWage.staff[1].seniorityPay = 0;
assert.ok(Budget.validatePlan(lowWage, Budget.calculate(lowWage)).some((issue) => issue.message.startsWith("정교사A: 고정급 시급")), "최저임금 미달 경고");

function withNuri(plan, extra) {
  plan.enrollment.nuri3 = plan.enrollment.nuri3.map((count, month) => (month >= 2 ? count + extra : count));
  return plan;
}

console.log("budget tests passed");
