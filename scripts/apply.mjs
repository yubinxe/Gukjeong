// 운영 소스 폴더에 이 저장소의 증분 모듈을 한 번에 올린다 (윈도·맥 공용, 의존성 0)
//   node scripts/apply.mjs <운영 소스 폴더>          미리 보기: 무엇이 바뀌는지만 보여 준다
//   node scripts/apply.mjs <운영 소스 폴더> --write  실제로 복사하고 통합 패치까지 적용
// 운영 파일(assets/·api/ 의 기존 함수)은 덮어쓰지 않고, 모듈 폴더만 더한다. 통합 패치는 기준 표지를 못 찾으면 멈춘다.
// 다음 단계: 운영 폴더에서 `vercel` (미리보기 배포) → 확인 → `vercel --prod`
import { cp, stat, readdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const repo = fileURLToPath(new URL("..", import.meta.url));
export const MODULES = ["briefing", "brief", "startup", "officials", "elections", "motion", "core", "shell", "cite", "world", "og", "api/briefing", "api/_opportunities", "ask", "api/opportunities.mjs", "api/_startup", "party", "agenda", "desk", "api/_watch", "api/_party", "api/_agenda", "api/desk.mjs"];
// 이 저장소가 예전에 올렸다가 api/desk.mjs 로 합친 함수 — 남아 있으면 함수 수 상한(12개)을 넘긴다
export const RETIRED = ["api/startup.mjs", "api/party.mjs", "api/agenda.mjs"];
export const MAX_FUNCTIONS = 12;

async function exists(p) { try { await stat(p); return true; } catch { return false; } }
async function count(dir) { if (!(await stat(dir)).isDirectory()) return 1; let n = 0; for (const e of await readdir(dir, { withFileTypes: true })) n += e.isDirectory() ? await count(join(dir, e.name)) : 1; return n; }
export async function functions(dir, base = dir) { const out = []; for (const e of await readdir(dir, { withFileTypes: true })) { if (/^[_.]/.test(e.name)) continue; const p = join(dir, e.name); if (e.isDirectory()) out.push(...await functions(p, base)); else if (/\.(m?js|ts)$/.test(e.name)) out.push(p.slice(base.length + 1)); } return out; }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = process.argv[2] && resolve(process.argv[2]);
  const write = process.argv.includes("--write");
  if (!target) { console.error("사용법: node scripts/apply.mjs <운영 소스 폴더> [--write]"); process.exit(1); }
  for (const must of ["index.html", "assets/app.js", "assets/style.css"]) {
    if (!(await exists(join(target, must)))) { console.error(`운영 소스 폴더가 아닌 것 같습니다: ${must} 없음`); process.exit(1); }
  }
  console.log(`${write ? "적용" : "미리 보기"}: ${target}`);
  for (const m of MODULES) {
    const from = join(repo, m);
    if (!(await exists(from))) continue;
    console.log(`· ${m}/ (${await count(from)}개 파일)${(await exists(join(target, m))) ? " — 이미 있음, 새것으로 교체" : ""}`);
    if (write) await cp(from, join(target, m), { recursive: true, force: true, filter: (p) => !/[\\/](node_modules|\.git)([\\/]|$)/.test(p) });
  }
  for (const f of RETIRED) if (await exists(join(target, f))) { console.log(`· ${f} — api/desk.mjs 로 합쳐져 삭제`); if (write) await rm(join(target, f)); }
  if (write) { const n = (await functions(join(target, "api"))).length; if (n > MAX_FUNCTIONS) { console.error(`함수가 ${n}개입니다. 배포 상한 ${MAX_FUNCTIONS}개를 넘어 배포가 실패합니다.`); process.exit(1); } console.log(`· 함수 ${n}/${MAX_FUNCTIONS}개`); }
  const r = spawnSync(process.execPath, [join(repo, "scripts/integrate.mjs"), target, ...(write ? [] : ["--dry"])], { stdio: "inherit" });
  if (r.status) process.exit(r.status);
  console.log(write ? "\n다음: 운영 폴더에서 `vercel` 로 미리보기 배포 → 화면 확인 → `vercel --prod`" : "\n문제가 없으면 같은 명령 끝에 --write 를 붙여 적용하십시오.");
}
