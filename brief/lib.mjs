// 국정 상황판 · 브리핑(기회 추적) — 우선순위 점수와 '새 공고' 판정 (의존성 0, 테스트는 test/brief.test.mjs)
// 점수(공개 규칙): 핵심 직책·참여 기구 +3 / 일반 모집 +1 · 정당·서초 +2, 서울·중앙·청년·자격 +1 · 오늘 게시 +2, 어제 +1 · 처음 보는 공고 +1
// 등급: 6점 이상 '최우선', 4~5점 '주목', 그 밖 '일반'. 점수가 같으면 최근 게시 순.

export const GROUPS = ["정당", "서초", "서울", "중앙", "청년", "자격"];
const GW = { 정당: 2, 서초: 2, 서울: 1, 중앙: 1, 청년: 1, 자격: 1 };
export const keyOf = (x) => `${x.source}|${x.title}|${x.date}`;

export function kstDay(ms) { const d = new Date(ms + 9 * 3600e3); return d.toISOString().slice(0, 10); }
export function ageDays(date, now) {
  if (!date) return null;
  return Math.round((Date.parse(`${kstDay(now)}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 864e5);
}
export function score(x, { now, seen = new Set() } = {}) {
  const age = ageDays(x.date, now);
  const parts = { role: x.priority === "high" ? 3 : 1, group: GW[x.group] ?? 1, fresh: age === 0 ? 2 : age === 1 ? 1 : 0, isNew: seen.size && !seen.has(keyOf(x)) ? 1 : 0 };
  const total = parts.role + parts.group + parts.fresh + parts.isNew;
  return { total, parts, grade: total >= 6 ? "top" : total >= 4 ? "watch" : "normal", age };
}
export const GRADE = { top: "최우선", watch: "주목", normal: "일반" };

export function rankItems(items, { now, seen = new Set(), sort = "score" } = {}) {
  return items.map((x) => ({ ...x, s: score(x, { now, seen }) }))
    .sort((a, b) => (sort === "score" ? b.s.total - a.s.total : 0) || (b.date || "").localeCompare(a.date || "") || a.title.localeCompare(b.title, "ko"));
}
// 지난 방문 이후 새로 나타난 공고 수(처음 방문이면 비교 기준이 없으므로 0)
export function newSince(items, seen) { return seen.size ? items.filter((x) => !seen.has(keyOf(x))).length : 0; }
