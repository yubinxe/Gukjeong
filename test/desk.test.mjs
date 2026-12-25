// 화면 스크립트가 공용 부품에서 쓰는 이름은 모두 불러오고, 부르는 이름은 모두 실제로 있어야 한다
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as desk from "../desk/desk.mjs";
for (const p of ["party/party.js", "agenda/agenda.js"]) test(`${p}: 공용 부품 불러오기`, async () => {
  const s = await readFile(new URL(`../${p}`, import.meta.url), "utf8");
  const m = s.match(/import\s*\{([^}]*)\}\s*from\s*['"][^'"]*desk\.mjs[^'"]*['"]/), body = s.replace(m[0], "");
  const names = m[1].split(",").map((x) => x.trim()).filter(Boolean);
  for (const n of names) assert.ok(n in desk, n);
  for (const n of Object.keys(desk)) if (new RegExp(`(?<![.\\w$'-])${n}\\(`).test(body) && !new RegExp(`function ${n}\\(|const ${n}\\b`).test(body)) assert.ok(names.includes(n), `${n} 을 불러오지 않았다`);
});
