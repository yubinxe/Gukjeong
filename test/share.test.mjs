// 공유 주소(/o/<id>) 미리보기와 공고 요약(공고문 항목 추리기)
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHandler, describe, page } from "../api/_opportunities/share.mjs";
import { buildFeed, shareId } from "../api/_opportunities/feed.mjs";
import { parseFields } from "../api/_opportunities/life.mjs";

const NOW = Date.parse("2026-12-15T03:00:00Z");
const item = { source: "youth-sprt", sourceName: "서울청년포털", title: "2027년 서울청년정책네트워크 모집", url: "https://youth.seoul.go.kr/x", date: "2026-12-14", kind: "youth",
  period: { start: "2026-12-14", end: "2027-01-15" }, image: "https://youth.seoul.go.kr/p.jpg", points: [["인원", "350명"]], gist: "2027년 서울청년정책네트워크 모집 청년의 시정참여 기회를 제공하기 위해 위원을 모집합니다" };

test("공유 번호: 같은 공고면 같은 짧은 번호, 피드에 실린다", () => {
  const id = shareId(item);
  assert.match(id, /^[0-9a-z]{1,8}$/);
  assert.equal(shareId({ ...item }), id);
  assert.notEqual(shareId({ ...item, title: "다른 공고" }), id);
  assert.equal(buildFeed([item], { now: NOW })[0].id, id);
});

test("미리보기 문장: 마감 D-day · 요지(제목 되풀이는 뺌)", () => {
  const d = describe(item, NOW);
  assert.match(d, /^D-31 · 신청 ~1\.15\(금\)/);
  assert.match(d, /청년의 시정참여 기회/);
  assert.doesNotMatch(d, /^.*2027년 서울청년정책네트워크 모집 2027년/);
});

test("미리보기 페이지: 포스터·제목을 og 로, 사람은 브리핑 시트로", () => {
  const h = page({ ...item, title: '따옴표 "와 <꺾쇠>' }, "abc", NOW);
  assert.match(h, /property="og:image" content="https:\/\/youth\.seoul\.go\.kr\/p\.jpg"/);
  assert.match(h, /og:title" content="따옴표 &quot;와 &lt;꺾쇠&gt;"/);
  assert.match(h, /location\.replace\("\/brief\/#o=abc"\)/);
  const none = page(null, "zz", NOW);
  assert.match(none, /og\/brief\.png/);
  assert.match(none, /location\.replace\("\/brief\/"\)/);
});

test("핸들러: 엣지 보관분에서 번호로 찾고, 이상한 번호는 자료를 부르지 않는다", async () => {
  const feed = buildFeed([item], { now: NOW });
  let calls = 0;
  const h = createHandler({ now: () => NOW, fetchImpl: async () => { calls++; return { ok: true, json: async () => ({ feed }) }; } });
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } };
  await h({ query: { id: feed[0].id } }, res);
  assert.match(res.body, /서울청년정책네트워크/);
  assert.match(res.headers["Cache-Control"], /s-maxage=300/);
  await h({ query: { id: "../../x" } }, res);
  assert.equal(calls, 1);
  assert.match(res.body, /og\/brief\.png/);
});

test("요약: 공고문 항목(내용·인원·신청)만 추리고 링크 주소는 지운다", () => {
  const t = "● 사 업 명 : 생활법률강좌 ● 활동내용 : 변호사에게 배우는 생활 속 법률 강의 ● 모집대상 : 성인 서초구민 ● 모집인원 : 최대 20명 ● 모집기간 : 2027. 1. 1.(금) ~ 1. 10.(일) ● 접수방법 : 온라인 링크 ( https://naver.me/x )를 통해 신청 ● 문의 : 02-1234";
  const f = parseFields(t, "2026-12-24");
  assert.deepEqual(f.points, [["무엇", "변호사에게 배우는 생활 속 법률 강의"], ["인원", "최대 20명"], ["신청", "온라인 링크를 통해 신청"]]);
  assert.equal(f.target, "성인 서초구민");
  assert.deepEqual(f.period, { start: "2027-01-01", end: "2027-01-10" });
  const g = parseFields("상세정보 청년의 능동적인 시정참여 기회를 제공하기 위해 위원을 다음과 같이 모집합니다. □ 모집개요", "2026-12-14");
  assert.match(g.gist, /^청년의 능동적인 시정참여 기회를 제공하기 위해 위원을 다음과 같이 모집합니다$/);
  assert.equal(parseFields("개강 확정 여부는 개강 일주일 전에 개별 문자로 안내합니다. 청년을 위한 데이터 분석 실무 과정 교육생을 모집합니다.", "2026-12-14").gist, "청년을 위한 데이터 분석 실무 과정 교육생을 모집합니다");
  assert.equal(parseFields("공지 본문만 있는 글", "2026-12-14").points, null);
});
