// 탐색 원본(shell/tabs.mjs) · 아래 탭 고르기 규칙 · 배포 목록
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ITEMS, ICONS, DEFAULT_TABS, TAB_MAX, NAV, cleanTabs, tabLink, byId } from "../shell/tabs.mjs";
import { MODULES, RETIRED } from "../scripts/apply.mjs";
import { MODULE_PAGES, patchVercel, SLOW_API, DESK_API } from "../scripts/integrate.mjs";

test("모든 화면에 그림표와 짧은 이름이 있고, 해외는 기본 칸에서만 빠지고 메뉴에는 남는다", () => {
  for (const x of ITEMS) assert.ok(ICONS[x.id] && x.short && x.sub, x.id);
  assert.deepEqual(DEFAULT_TABS, ["home", "party", "agenda", "economy", "brief"]);
  assert.ok(byId("global") && NAV.some((g) => g.g === "해외"));
  assert.equal(ITEMS.at(-1).id, "sources");
});
test("저장된 아래 탭: 없는 화면·중복·넘친 칸은 버리고, 비면 기본값", () => {
  assert.deepEqual(cleanTabs(["global", "global", "없음", "home"]), ["global", "home"]);
  assert.equal(cleanTabs(ITEMS.map((x) => x.id)).length, TAB_MAX);
  for (const bad of [null, "home", {}, [], ["없음"]]) assert.deepEqual(cleanTabs(bad), DEFAULT_TABS);
});
test("탭 링크: 종합 화면은 data-view, 모듈 화면은 절대 주소", () => {
  assert.match(tabLink("economy"), /href="\?v=economy" data-view="economy"/);
  assert.match(tabLink("economy", { abs: true }), /href="\/\?v=economy"/);
  assert.doesNotMatch(tabLink("economy", { abs: true }), /data-view/);
  assert.match(tabLink("home", { abs: true }), /href="\/"/);
});
test("배포 목록과 화면 목록에 새 섹션이 있고, 화면마다 공용 양식을 부른다", async () => {
  for (const m of ["party", "agenda", "desk", "api/_watch", "api/_party", "api/_party", "api/_agenda", "api/_agenda"]) assert.ok(MODULES.includes(m), m);
  assert.ok("party/index.html" in MODULE_PAGES && "agenda/index.html" in MODULE_PAGES);
  for (const p of Object.keys(MODULE_PAGES)) { const h = await readFile(new URL(`../${p}`, import.meta.url), "utf8"); assert.match(h, /shell\/look\.css/, p); assert.match(h, /href="\/party\/"/, p); }
});
test("vercel.json: 느린 함수의 실행 시간 상한만 더하고, 두 번 돌려도 같다", () => {
  const src = JSON.stringify({ regions: ["icn1"], functions: { "api/a.js": { maxDuration: 15 } } });
  const a = patchVercel(src), cfg = JSON.parse(a.text);
  assert.equal(cfg.functions["api/a.js"].maxDuration, 15);
  for (const [f, s] of Object.entries(SLOW_API)) assert.equal(cfg.functions[f].maxDuration, s);
  assert.deepEqual(cfg.rewrites.map((r) => r.source), ["/api/party", "/api/agenda", "/api/startup", "/o/:id", "/api/ask"]);
  const old = JSON.parse(patchVercel(JSON.stringify({ functions: { "api/party.mjs": { maxDuration: 60 } }, rewrites: [{ source: "/x", destination: "/y" }] })).text);
  assert.ok(!old.functions["api/party.mjs"]); assert.equal(old.rewrites[0].source, "/x");
  assert.equal(patchVercel(a.text).changes.length, 0);
  assert.equal(patchVercel('{"regions":["icn1"]}').changes.length, 0);
});
test("동향 API 셋은 함수 하나: 주소마다 제 처리기로 가고, 없는 이름은 404", async () => {
  const { default: desk, HANDLERS } = await import("../api/desk.mjs");
  assert.deepEqual(Object.keys(HANDLERS), DESK_API);
  const cfg = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.deepEqual(cfg.rewrites.filter((r) => r.destination.startsWith("/api/desk")).map((r) => r.destination), DESK_API.map((n) => `/api/desk?of=${n}`));
  for (const of of [undefined, "constructor", "없음"]) { const r = { status(c) { this.code = c; return this; }, json() { return this; } }; desk({ method: "GET", query: { of } }, r); assert.equal(r.code, 404); }
  const r = { setHeader() {}, status(c) { this.code = c; return this; }, json() { return this; } };
  await desk({ method: "POST", query: { of: "party" } }, r); assert.equal(r.code, 405);
  assert.ok(MODULES.includes("api/desk.mjs")); for (const f of RETIRED) assert.ok(!MODULES.includes(f), f);
});
