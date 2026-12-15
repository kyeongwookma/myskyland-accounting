// 예산 시뮬레이션 전용 Cloudflare Pages 사이트의 비밀번호 잠금.
// 비밀번호는 Pages 비밀 변수 BUDGET_PASSWORD에만 둔다. 쿠키 값은 비밀번호로 만든 HMAC이라 비밀번호를 바꾸면 기존 로그인이 모두 풀린다.
const COOKIE = "skyland_budget";
const MAX_AGE = 60 * 60 * 24 * 30;
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" };

async function token(password) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode("skyland-budget-v1"));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function sameText(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return diff === 0;
}

function readCookie(request, name) {
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return "";
}

// 로그인 뒤 돌아갈 주소는 같은 사이트 경로만 허용한다("//다른사이트" 같은 외부 이동 차단).
const safeNext = (value) => (typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/");
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

function loginPage(next, message, status) {
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>하늘땅 예산 · 로그인</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f7f5;font-family:Pretendard,"Noto Sans KR",system-ui,sans-serif;color:#17322b}form{background:#fff;border:1px solid #dce5e0;border-radius:16px;padding:28px;width:min(360px,90vw);display:grid;gap:12px}h1{font-size:20px;margin:0}input{font:inherit;padding:11px;border:1px solid #cddbd4;border-radius:9px}button{font:inherit;font-weight:750;padding:11px;border:0;border-radius:9px;background:#11624c;color:#fff;cursor:pointer}.error{color:#b93838;margin:0}</style></head>
<body><form method="post" action="/__login"><h1>하늘땅 예산 시뮬레이션</h1><label for="password">비밀번호</label><input id="password" name="password" type="password" autocomplete="current-password" required autofocus><input type="hidden" name="next" value="${escapeHtml(next)}">${message ? `<p class="error" role="alert">${escapeHtml(message)}</p>` : ""}<button type="submit">들어가기</button></form></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", ...PRIVATE_HEADERS } });
}

export async function onRequest({ request, env, next }) {
  const password = env.BUDGET_PASSWORD;
  if (!password) return new Response("비밀번호가 아직 설정되지 않아 잠겨 있습니다. BUDGET_PASSWORD를 설정한 뒤 다시 배포하세요.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", ...PRIVATE_HEADERS } });
  const url = new URL(request.url);
  const expected = await token(password);

  if (url.pathname === "/__login" && request.method === "POST") {
    const form = await request.formData();
    const target = safeNext(form.get("next"));
    if (!sameText(await token(String(form.get("password") || "")), expected)) return loginPage(target, "비밀번호가 맞지 않습니다.", 401);
    return new Response(null, { status: 303, headers: { Location: target, "Set-Cookie": `${COOKIE}=${expected}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`, ...PRIVATE_HEADERS } });
  }
  if (url.pathname === "/__logout") {
    return new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`, ...PRIVATE_HEADERS } });
  }
  if (!sameText(readCookie(request, COOKIE), expected)) return loginPage(safeNext(url.pathname + url.search), "", 401);

  const response = await next();
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(PRIVATE_HEADERS)) headers.set(key, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
