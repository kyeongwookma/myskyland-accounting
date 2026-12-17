"use strict";

const assert = require("node:assert/strict");
const Budget = require("../budget.js");
const Defaults = require("../data/budget-2027.js");

const scenarioPlan = (id) => Defaults.scenarios().find((item) => item.id === id).plan;

// 기대값은 2027년 예산 v5 엑셀 가정에 직원 6명(기존 누리보조 육아휴직, 현 보조교사가 누리보조 전환)과 급식비지원 인당 7,400원을 반영해 계산한 결과다.
const base = Defaults.basePlan();
const result = Budget.calculate(base);
assert.equal(result.revenueTotal, 200139700, "기본안 연 수입");
assert.equal(result.costTotal, 229353150, "기본안 연 지출");
assert.equal(result.profit, -29213450, "기본안 연 손익");
assert.deepEqual(result.months.map((month) => month.profit), [2930970, 4046970, -2598220, -3078220, -3898220, -4837815, -2598220, -2598220, -2598220, -3098220, -4998220, -5887815], "기본안 월별 손익");
assert.deepEqual(result.months.map((month) => month.counts.total), [15, 17, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10], "1월 15명, 2월 17명(2024년생 신입 2명 조기 등원), 3월부터 10명");
assert.deepEqual(result.months.map((month) => month.counts.infant1), [3, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "2024년생은 1~2월 만1세, 3월부터 만2세라 만1세가 없다");

// 2월 2024년생 5명은 2026학년도 만1세반 단가로 받는다.
assert.equal(result.months[1].revenue.find((line) => line.key === "iSarang").amount, 6 * 411000 + 3 * 411000 + 3 * 414000 + 5 * 500000, "2월 아이사랑");
assert.equal(result.months[1].revenue.find((line) => line.key === "institution").amount, 3 * 256200 + 5 * 376950, "2월 기관보육료");

// 영아반 인센티브: 1월 만1반 3명은 결원 2명분, 2월 만1반 5명은 정원이라 0, 3월부터 만2반 5명은 결원 2명분.
assert.deepEqual(result.months.slice(0, 3).map((month) => month.revenue.find((line) => line.key === "infantIncentive").amount), [753900, 0, 512400]);
const fewerInfants = Defaults.basePlan();
fewerInfants.enrollment.infant2 = fewerInfants.enrollment.infant2.map((count, month) => (month >= 2 ? 3 : count));
const fewerResult = Budget.calculate(fewerInfants);
assert.equal(fewerResult.months[2].revenue.find((line) => line.key === "infantIncentive").amount, 0, "만2반 3명은 기준 미달");
assert.equal(fewerResult.profit, -55901450, "영아 2명이 빠지면 인센티브까지 사라진다");

// 탈퇴 예정 가구가 남으면 3월부터 누리 1명분(월 962,310원 × 10개월)만큼 좋아진다.
assert.equal(Budget.calculate(scenarioPlan("stay-2027")).profit - result.profit, 962310 * 10);

// 보조교사 인건비 지원이 빠지면 적자가 그만큼(월 1,202,830원 × 12) 커진다.
const noAssistantSubsidy = Defaults.basePlan();
noAssistantSubsidy.fixedSubsidies.find((item) => item.name.startsWith("보조교사 인건비 지원")).months = Array(12).fill(0);
assert.equal(Budget.calculate(noAssistantSubsidy).profit, -29213450 - 1202830 * 12);

// 영아반 인센티브 경계: 기준 인원 미만·정원 초과는 0, 기준 이상이면 결원 × 단가.
assert.equal(Budget.infantIncentive(3, 7, 4, 256200), 0, "만2세 3명은 기준 미달");
assert.equal(Budget.infantIncentive(4, 7, 4, 256200), 768600, "만2세 4명은 결원 3명분");
assert.equal(Budget.infantIncentive(7, 7, 4, 256200), 0, "정원을 채우면 결원 0");
assert.equal(Budget.infantIncentive(8, 7, 4, 256200), 0, "정원 초과는 음수가 아니라 0");

// 시간외수당은 급여 규칙과 같이 10원 단위 올림이다. 기타수당은 월 급여에 들어가지만 시간외 기준에는 들어가지 않는다.
assert.equal(Budget.overtimePay({ baseSalary: 2240000, seniorityPay: 75000, monthlyHours: 209, overtimeHours: 5 }), 83080);
assert.equal(Budget.overtimePay({ baseSalary: 1000000, monthlyHours: 0, overtimeHours: 5 }), 0, "기준시간 0이면 시간외 0");
assert.equal(Budget.monthlyPay({ baseSalary: 2240000, seniorityPay: 20000, extraPay: 100000, monthlyHours: 209, overtimeHours: 5 }), 2240000 + 20000 + 100000 + 81110, "영아반 차액 같은 기타수당");

// 교사 충원 규칙: 3월부터 원아가 15명 이상인 달에만 정교사 1명이 늘어난다. 1~2월은 15명 이상이어도 늘리지 않는다.
const fifteen = Budget.calculate(withNuri(Defaults.basePlan(), 5));
const fourteen = Budget.calculate(withNuri(Defaults.basePlan(), 4));
assert.deepEqual(fifteen.months.map((month) => month.staffCount), [6, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7], "15명이면 3월부터 7명");
assert.ok(fourteen.months.every((month) => month.staffCount === 6), "14명이면 충원 없음");
assert.equal(fifteen.months[2].cost.find((line) => line.key === "staff-hired-teacher").amount, Budget.monthlyPay(base.hiring.staff), "충원 교사 급여");

// 손익분기: 누리 만3세를 3월부터 더할 때 처음 흑자가 되는 인원.
// 14명이면 충원 없이 흑자이고, 15명부터 정교사를 충원하면 16명이 되어야 다시 흑자다.
const noHirePlan = Defaults.basePlan();
noHirePlan.hiring.enabled = false;
assert.deepEqual(Budget.breakEven(noHirePlan), { extra: 4, children: 14 }, "충원 없이 손익분기 14명");
assert.deepEqual(Budget.breakEven(base), { extra: 4, children: 14 }, "충원 전 14명에서 흑자");
assert.deepEqual(Budget.breakEven(base, "nuri3", 2, 40, 15), { extra: 6, children: 16 }, "충원 기준 이상에서는 16명");
assert.ok(fourteen.profit >= 0 && Budget.calculate(withNuri(Defaults.basePlan(), 3)).profit < 0, "14명 흑자, 13명 적자");

// 교사회 요구의 업무추진비 증액은 충원한 달에만 붙는다(10명이면 0원, 3월부터 15명이면 3~12월 월 2만원).
const extraCost = (plan) => Budget.calculate(plan).months.reduce((total, month) => total + month.cost.find((line) => line.key === "hiringExtra").amount, 0);
assert.equal(extraCost(scenarioPlan("teacher-2027")), 0, "충원이 없으면 업무추진비 증액 없음");
assert.equal(extraCost(withNuri(scenarioPlan("teacher-2027"), 5)), 200000, "3월부터 충원하면 연 20만원");
assert.ok(fifteen.profit < 0 && Budget.calculate(withNuri(Defaults.basePlan(), 6)).profit >= 0, "충원하면 15명 적자, 16명 흑자");

// 원아 연동 인상·성과금은 기준 인원 초과분만, 상한까지만 적립한다.
const bonusPlan = withNuri(scenarioPlan("freeze-2027"), 9); // 3월부터 19명
const bonusMonth = Budget.calculateMonth(bonusPlan, 2).cost.find((line) => line.key === "bonus").amount;
assert.equal(bonusMonth, Math.round(3 * 70000 * 3 * 1.19), "19명은 상한 3명분");
const overCap = Budget.calculateMonth(withNuri(scenarioPlan("freeze-2027"), 12), 2).cost.find((line) => line.key === "bonus").amount;
assert.equal(overCap, bonusMonth, "상한을 넘는 원아는 성과금을 늘리지 않는다");
assert.equal(Budget.calculateMonth(scenarioPlan("freeze-2027"), 1).cost.find((line) => line.key === "bonus").amount, 0, "적용 시작월(3월) 전에는 2월 17명이어도 성과금 없음");
assert.equal(Budget.calculateMonth(base, 2).cost.find((line) => line.key === "bonus").amount, 0, "기본안은 원아 연동 인상 없음");

// 이사회 검토안: 근로지원금 +2만원은 원아 15명 이상인 달에만 정교사 3명에게 붙는다.
const board = scenarioPlan("board-2027");
const boardLine = (plan, month) => Budget.calculateMonth(plan, month).cost.find((line) => line.key === "bonus");
assert.equal(boardLine(board, 2).amount, 0, "10명이면 인상 없음");
assert.equal(boardLine(withNuri(scenarioPlan("board-2027"), 5), 2).amount, Math.round(20000 * 3 * 1.19), "15명이면 3명 × 2만원");
assert.equal(boardLine(withNuri(scenarioPlan("board-2027"), 8), 2).amount, Math.round(20000 * 3 * 1.19), "인원이 더 늘어도 2만원 한 단계");
assert.equal(boardLine(board, 2).label, board.bonus.label, "결과표에 협상안 이름으로 나온다");

// 현금: 기본안은 6월 출자금 반환·대출원금이 쌓여 11월에 마이너스가 되고 검토 목록에 경고(입력 오류 아님)로 나온다.
assert.equal(result.firstNegativeMonth, 11, "기본안 현금 마이너스 시작 월");
const issues = Budget.validatePlan(base, result);
assert.ok(issues.some((issue) => issue.level === "warning" && issue.message.includes("11월 말 현금")), "현금 부족 경고");

// 최저임금 미달 직원은 오류로 알린다. 충원 교사도 검사한다.
const lowWage = Defaults.basePlan();
lowWage.staff[1].baseSalary = 2160000;
lowWage.staff[1].seniorityPay = 0;
assert.ok(Budget.validatePlan(lowWage, Budget.calculate(lowWage)).some((issue) => issue.message.startsWith("정교사A: 고정급 시급")), "최저임금 미달 경고");
const lowHire = Defaults.basePlan();
lowHire.hiring.staff.baseSalary = 2000000;
assert.ok(Budget.validatePlan(lowHire, Budget.calculate(lowHire)).some((issue) => issue.message.startsWith("충원 정교사: 고정급 시급")), "충원 교사 최저임금 미달 경고");

function withNuri(plan, extra) {
  plan.enrollment.nuri3 = plan.enrollment.nuri3.map((count, month) => (month >= 2 ? count + extra : count));
  return plan;
}

console.log("budget tests passed");
