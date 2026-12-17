#!/bin/sh
# 예산 시뮬레이션만 비밀번호로 잠근 별도 Cloudflare Pages 사이트로 올린다(급여 화면·공유 저장 API는 올리지 않는다).
# 처음 한 번: npx wrangler login 후 `sh scripts/deploy-budget.sh --password`
# 이후 수정 반영: sh scripts/deploy-budget.sh
# 파일만 만들어 보기: sh scripts/deploy-budget.sh --build-only

project_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
out="$project_dir/dist-budget"
project_name="${BUDGET_PROJECT:-skyland-budget}"

rm -rf "$out"
mkdir -p "$out/public/data" "$out/functions"
cp "$project_dir/budget.js" "$project_dir/budget-app.js" "$project_dir/salary-app.js" "$project_dir/styles.css" "$out/public/"
cp "$project_dir/data/budget-2027.js" "$out/public/data/"
# 이 사이트에는 급여 화면이 없으므로 머리말의 급여 화면 링크를 로그아웃 링크로 바꾼다.
logout='<a class="button ghost" href="/__logout">로그아웃</a>'
# 이사회용 협상안 비교(작업자료, git 제외)는 있으면 같은 잠금 아래 /negotiation.html·.pdf로 올리고 머리말에 링크를 단다.
report_dir="$project_dir/작업자료/2027 연봉협상"
report_link=""
if [ -f "$report_dir/2027 연석회의 협상안 비교.html" ]; then
  cp "$report_dir/2027 연석회의 협상안 비교.html" "$out/public/negotiation.html"
  [ -f "$report_dir/2027 연석회의 협상안 비교.pdf" ] && cp "$report_dir/2027 연석회의 협상안 비교.pdf" "$out/public/negotiation.pdf"
  report_link='<a class="button ghost" href="/negotiation.html">협상안 비교(인쇄용)</a>'
fi
sed "s#<a class=\"button ghost\" href=\"index.html\">급여 화면</a>#$report_link$logout#" "$project_dir/budget.html" > "$out/public/index.html"
cp "$out/public/index.html" "$out/public/budget.html"
cp "$project_dir/salary.html" "$out/public/salary.html"
cp "$project_dir/deploy/budget/functions/_middleware.js" "$project_dir/deploy/budget/functions/package.json" "$out/functions/"
echo "예산 사이트 파일 생성: $out"
[ "${1:-}" = "--build-only" ] && exit 0

cd "$out"
npx --yes wrangler pages project create "$project_name" --production-branch main >/dev/null 2>&1 || true
if [ "${1:-}" = "--password" ]; then
  echo "새 비밀번호를 입력하세요(화면에 보이지 않습니다)."
  npx --yes wrangler pages secret put BUDGET_PASSWORD --project-name "$project_name"
fi
npx --yes wrangler pages deploy public --project-name "$project_name" --branch main --commit-dirty=true
