// 강남·서초 생활권: 날짜 범위·상세 항목·코엑스·별마당·머리표 제목·지역/유형/대상 판정, 통합 피드
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDates, parseRange, parseFields, applyWindow, parseCoex, parseStarfieldEvent, starfieldEventIds, parseTagTitle, zoneOf, typeOf, fitOf, enrich } from "../api/_opportunities/life.mjs";
import { buildFeed, expired } from "../api/_opportunities/feed.mjs";

test("날짜 범위: 연도 생략·날만 적은 끝·연말 넘김", () => {
  assert.deepEqual(parseRange("2026. 12. 8.(화) ~ 12. 14.(월)", "2026-12-09"), { start: "2026-12-08", end: "2026-12-14" });
  assert.deepEqual(parseRange("12월 2일(수)~30일(수) 명사초청특강", "2026-11-24"), { start: "2026-12-02", end: "2026-12-30" });
  assert.deepEqual(parseRange("2026.12.09 - 2026.12.11", "2026-12-01"), { start: "2026-12-09", end: "2026-12-11" });
  assert.deepEqual(parseDates("1월 7일 ~ 2월 11일", "2026-12-05"), ["2027-01-07", "2027-02-11"], "12월에 적힌 1월은 이듬해");
  assert.deepEqual(parseDates("19:00 ~ 20:30, 20명", "2026-12-05"), [], "시각·인원은 날짜가 아니다");
});

test("상세 항목: 모집기간·진행일시·장소·대상", () => {
  const t = "● 모집대상 : 서초구 거주 및 생활권 1인가구 ● 모집인원 : 20명 ● 모집기간 : 2026. 12. 8.(화) ~ 12. 14.(월) (선정결과 발표: 2026. 12. 15.(화)) ● 진행기간 : 2026. 12. 17.(목) 19:00 ~ 20:30 ● 진행장소 : 서초1인가구지원센터 세미나실 (양재천로 125-10, 4층) ● 접수방법 : 홈페이지";
  const f = parseFields(t, "2026-12-09");
  assert.deepEqual(f.period, { start: "2026-12-08", end: "2026-12-14" });
  assert.equal(f.when.start, "2026-12-17");
  assert.equal(f.place, "서초1인가구지원센터 세미나실");
  assert.match(f.target, /1인가구/);
});

test("코엑스 일정: 제목·기간·장소·사진, 웨딩·치과 박람회 제외, 중복 제거", () => {
  const card = (tit, cate, date, hall) => `<li class='BlogPost-item'><div class='BlogEventItem'><a href='https://www.coex.co.kr/exhibitions/x/?var_page=1' class='BlogEventItem-link'><div class='BlogEventItemCont'><p class='BlogEventItemCont-cate pink'>${cate}</p><h4 class='BlogEventItemCont-tit'>${tit}</h4><div class='BlogEventItemCont-date'>${date}</div><div class='BlogEventItemCont-hall'>${hall}</div></div><img src='https://www.coex.co.kr/wp-content/uploads/a.jpg' class='BlogEventItemHover-img' alt=''></a></div></li>`;
  const h = card("컴업 2026", "Exhibition", "2026.12.09 - 2026.12.11", "Hall C") + card("컴업 2026", "Exhibition", "2026.12.09 - 2026.12.11", "Hall C") + card("제439회 웨덱스 웨딩박람회", "Convention", "2026.12.12 - 2026.12.13", "317호");
  const xs = parseCoex(h, "https://www.coex.co.kr/");
  assert.equal(xs.length, 1);
  assert.deepEqual(xs[0].when, { start: "2026-12-09", end: "2026-12-11" });
  assert.equal(xs[0].place, "코엑스 Hall C");
  assert.equal(xs[0].url, "https://www.coex.co.kr/exhibitions/x/");
});

test("별마당도서관: 이벤트 중 강연·공연만, 그림 설명에서 일정", () => {
  const ev = `<meta property="og:title" content="12월의 별마당도서관 소식 | 스타필드 코엑스몰"><meta property="og:description" content="12월 별마당도서관에서 명사초청특강을 만나보세요."><meta property="og:image" content="https://x/a.jpg"><img src="a" alt="12월의 별마당도서관 소식 - 12월 2일(수)~30일(수) 명사초청특강 4회·인사이트 특강 4회(오후 7시)">`;
  const x = parseStarfieldEvent(ev, "https://www.starfield.co.kr/coexmall/eventBenefit/events/EV1", "2026-11-24");
  assert.equal(x.title, "12월의 별마당도서관 소식");
  assert.deepEqual(x.when, { start: "2026-12-02", end: "2026-12-30" });
  assert.equal(parseStarfieldEvent(`<meta property="og:title" content="겨울 정기 세일 | 스타필드"><meta property="og:description" content="최대 50% 할인">`, "u", "2026-11-24"), null);
  assert.deepEqual(starfieldEventIds(`<a href="/coexmall/eventBenefit/events/EV202611241539113337">a</a><a href="/coexmall/eventBenefit/events/EV202611241539113337">b</a>`), ["EV202611241539113337"]);
});

test("머리표 제목: [강남/교육] 기관 <사업명> 모집 안내", () => {
  const t = parseTagTitle("[강남/교육] 도곡정보문화도서관 <트렌드를 읽는 도서관> 모집 안내");
  assert.deepEqual([t.region, t.field, t.org, t.title], ["강남", "교육", "도곡정보문화도서관", "트렌드를 읽는 도서관"]);
  assert.equal(parseTagTitle("[서울/진로] 서울영커리언스 인턴십 <2027 서울영커리언스 인턴십 참여기업 모집> 안내").title, "2027 서울영커리언스 인턴십 참여기업 모집");
});

test("지역·유형·대상 판정", () => {
  assert.equal(zoneOf("코엑스 Hall C"), "강남");
  assert.equal(zoneOf("서초구립방배숲환경도서관"), "서초");
  assert.equal(zoneOf("양재천수변문화쉼터"), "강남", "양재천은 강남 쪽");
  assert.equal(zoneOf("종로구 청년센터"), "타 자치구");
  assert.equal(typeOf("청년정책 자문단 공개모집"), "참여·위촉");
  assert.equal(typeOf("명사초청 인문학 강연"), "특강·배움");
  assert.equal(typeOf("2026 코리아 테크 페스티벌"), "네트워킹");
  assert.equal(fitOf("독서토론에 관심 있는 누구나"), "누구나");
  assert.equal(fitOf("학부모 세미나"), "대상 외");
  assert.equal(fitOf("청년 및 학부모"), "청년");
  const e = enrich({ title: "트렌드를 읽는 도서관", region: "기타", place: "서울여성플라자" }, { zone: "서초" });
  assert.equal(e.zone, null, "'기타' 머리표는 게시판 소재지로 채우지 않는다");
  assert.equal(enrich({ title: "응시료 지원사업 신청 마감 안내" }).closed, true);
});

test("통합 피드: 지난 마감·결과 공고 제외, 같은 공고는 정보가 많은 쪽으로 합침", () => {
  const NOW = Date.parse("2026-12-09T03:00:00Z");
  const xs = [
    { kind: "opportunity", title: "[강남/교육] 트렌드를 읽는 도서관", sourceName: "A", date: "2026-12-09" },
    { kind: "opportunity", title: "트렌드를 읽는 도서관", sourceName: "B", date: "2026-12-08", period: { start: "2026-12-05", end: "2026-12-18" }, image: "i" },
    { kind: "opportunity", title: "지난 모집", sourceName: "A", date: "2026-12-01", period: { end: "2026-12-05" } },
    { kind: "event", title: "끝난 행사", sourceName: "C", when: { start: "2026-11-01", end: "2026-11-03" } },
    { kind: "news", title: "보도자료", sourceName: "D", date: "2026-12-09" },
    { kind: "opportunity", title: "오래된 공고", sourceName: "A", date: "2026-09-01" },
    { kind: "opportunity", title: "결과 발표", sourceName: "A", date: "2026-12-09", closed: true },
  ];
  const f = buildFeed(xs, { now: NOW });
  assert.deepEqual(f.map((x) => x.title), ["트렌드를 읽는 도서관"]);
  assert.deepEqual(f[0].also, ["A"]);
});

test("공고문 본문의 신청 창: 원서접수 우선, '까지' 하나면 마감일, 근무기간은 읽지 않음", () => {
  const ref = "2026-12-10";
  assert.deepEqual(applyWindow("4. 원서접수 : 2026. 12. 15.(화) ~ 12. 17.(목) 09시~18시 5. 세부사항", ref), { start: "2026-12-15", end: "2026-12-17" });
  assert.deepEqual(applyWindow("- 공고기간 : 2026. 12. 3. ~ 2026. 12. 10.(목) - 원서접수 : 2026. 12. 7.(월) 09:00 ~ 2026. 12. 10.(목) 18:00", ref), { start: "2026-12-07", end: "2026-12-10" });
  assert.deepEqual(applyWindow("신청기간 2027. 1. 11.(월) ~ 1. 15.(금) 18:00까지 ※선착순", ref), { start: "2027-01-11", end: "2027-01-15" });
  assert.deepEqual(applyWindow("접수 마감: 12월 18일(금)까지", ref), { start: "2026-12-18", end: "2026-12-18" });
  assert.equal(applyWindow("라. 근무기간 : 2027. 1. 11.(월) ~ 2027. 12. 31", ref), null);
  assert.deepEqual(parseFields("4. 사업접수 : 2026.12.17.(목) ~ 2026.12.23.(수) 18:00 까지", ref).period, { start: "2026-12-17", end: "2026-12-23" });
});

test("지원기간·행사일이 지난 것은 피드에서 빠진다(게시가 최근이어도)", () => {
  const T = "2026-12-10", now = Date.parse("2026-12-10T03:00:00Z");
  assert.equal(expired({ period: { start: "2026-12-01", end: "2026-12-09" } }, T), true);
  assert.equal(expired({ period: { start: "2026-12-01", end: "2026-12-10" } }, T), false);
  assert.equal(expired({ when: { start: "2026-12-09", end: null } }, T), true);   // 하루 행사는 그날로 끝
  assert.equal(expired({ when: { start: "2026-12-09", end: "2026-12-12" } }, T), false);
  const base = { kind: "opportunity", source: "s", sourceName: "s", url: "u" };
  const f = buildFeed([
    { ...base, title: "어제 끝난 포럼", date: "2026-12-08", when: { start: "2026-12-09", end: null } },
    { ...base, title: "마감 지난 모집", date: "2026-12-09", period: { start: "2026-11-20", end: "2026-12-05" } },
    { ...base, title: "한 달 전 기간 없는 모집", date: "2026-11-09" },
    { ...base, title: "지난주 기간 없는 모집", date: "2026-12-03" },
    { ...base, title: "다음 주 마감 모집", date: "2026-11-01", period: { start: "2026-11-01", end: "2026-12-17" } },
  ], { now });
  assert.deepEqual(f.map((x) => x.title).sort(), ["다음 주 마감 모집", "지난주 기간 없는 모집"]);
});
