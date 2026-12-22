// 탐색 원본(shell/tabs.mjs) · 아래 탭 고르기 규칙 · 배포 목록
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ITEMS, ICONS, DEFAULT_TABS, TAB_MAX, NAV, cleanTabs, tabLink, byId } from "../shell/tabs.mjs";
import { MODULES } from "../scripts/apply.mjs";
import { MODULE_PAGES, patchVercel, SLOW_API } from "../scripts/integrate.mjs";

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
  for (const m of ["party", "agenda", "desk", "api/_watch", "api/_party", "api/party.mjs", "api/_agenda", "api/agenda.mjs"]) assert.ok(MODULES.includes(m), m);
  assert.ok("party/index.html" in MODULE_PAGES && "agenda/index.html" in MODULE_PAGES);
  for (const p of Object.keys(MODULE_PAGES)) { const h = await readFile(new URL(`../${p}`, import.meta.url), "utf8"); assert.match(h, /shell\/look\.css/, p); assert.match(h, /href="\/party\/"/, p); }
});
test("vercel.json: 느린 함수의 실행 시간 상한만 더하고, 두 번 돌려도 같다", () => {
  const src = JSON.stringify({ regions: ["icn1"], functions: { "api/a.js": { maxDuration: 15 } } });
  const a = patchVercel(src), cfg = JSON.parse(a.text);
  assert.equal(cfg.functions["api/a.js"].maxDuration, 15);
  for (const [f, s] of Object.entries(SLOW_API)) assert.equal(cfg.functions[f].maxDuration, s);
  assert.equal(patchVercel(a.text).changes.length, 0);
  assert.equal(patchVercel('{"regions":["icn1"]}').changes.length, 0);
});
