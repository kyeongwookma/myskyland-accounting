import assert from "node:assert/strict";
const { onRequest } = await import("../deploy/budget/functions/_middleware.js");

const env = { BUDGET_PASSWORD: "test-password" };
const next = async () => new Response("budget page", { status: 200, headers: { "Content-Type": "text/html" } });
const get = (path, cookie) => new Request(`https://budget.example${path}`, { headers: cookie ? { cookie } : {} });
const login = (password, nextPath = "/budget.html") => new Request("https://budget.example/__login", {
  method: "POST",
  body: new URLSearchParams({ password, next: nextPath }),
  headers: { "content-type": "application/x-www-form-urlencoded" }
});

assert.equal((await onRequest({ request: get("/"), env: {}, next })).status, 503, "비밀번호 미설정이면 잠근다");

const locked = await onRequest({ request: get("/data/budget-2027.js"), env, next });
assert.equal(locked.status, 401, "로그인 전에는 데이터 파일도 막는다");
assert.match(await locked.text(), /name="password"/);

assert.equal((await onRequest({ request: login("wrong"), env, next })).status, 401, "틀린 비밀번호");

const ok = await onRequest({ request: login("test-password"), env, next });
assert.equal(ok.status, 303);
assert.equal(ok.headers.get("location"), "/budget.html");
const cookie = ok.headers.get("set-cookie").split(";")[0];
assert.match(ok.headers.get("set-cookie"), /HttpOnly; Secure/);

const page = await onRequest({ request: get("/budget.html", cookie), env, next });
assert.equal(page.status, 200);
assert.equal(await page.text(), "budget page");
assert.equal(page.headers.get("cache-control"), "private, no-store", "로그인한 화면은 공용 캐시에 남기지 않는다");

const changed = await onRequest({ request: get("/budget.html", cookie), env: { BUDGET_PASSWORD: "new-password" }, next });
assert.equal(changed.status, 401, "비밀번호를 바꾸면 기존 쿠키는 무효");

const redirect = await onRequest({ request: login("test-password", "//evil.example/x"), env, next });
assert.equal(redirect.headers.get("location"), "/", "외부 주소로 돌려보내지 않는다");

console.log("budget-auth ok");
