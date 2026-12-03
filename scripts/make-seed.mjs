// content/ papkasidagi kontentdan supabase/seed.sql yasaydi:  node scripts/make-seed.mjs
import { readFileSync, writeFileSync } from "node:fs";

const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const lines = readFileSync("content/words.txt", "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
const seen = new Set();
const words = lines.map((l, i) => {
  const p = l.split("|");
  if (p.length !== 6) throw new Error(`words.txt ${i + 1}-qator: 6 ta ustun kerak → ${l}`);
  const [word, pos, level, uz, ru, example] = p;
  if (seen.has(word)) throw new Error(`takror so‘z: ${word}`);
  seen.add(word);
  if (!/\*[^*]+\*/.test(example)) throw new Error(`misolda *so‘z* belgilanmagan: ${word}`);
  return `(${q(word)}, ${i + 1}, ${q(pos)}, ${q(level)}, ${q(uz)}, ${q(ru)}, ${q(example)})`;
});

const topics = JSON.parse(readFileSync("content/grammar.json", "utf8"));
let sql = "-- Avtomatik yaratilgan: node scripts/make-seed.mjs. Qo‘lda tahrirlamang.\n\n";
sql += "insert into public.words (word, rank, pos, level, uz, ru, example) values\n" + words.join(",\n") + "\non conflict (word) do nothing;\n\n";
topics.forEach((t, ti) => {
  if (t.questions.some((x) => x.answer < 0 || x.answer >= x.options.length)) throw new Error("noto‘g‘ri answer: " + t.title_uz);
  sql += `with t as (insert into public.grammar_topics (ord, level, title_uz, title_ru, explain_uz, explain_ru) values (${ti + 1}, ${q(t.level)}, ${q(t.title_uz)}, ${q(t.title_ru)}, ${q(t.explain_uz)}, ${q(t.explain_ru)}) returning id)\n`;
  sql += "insert into public.grammar_questions (topic_id, ord, prompt, options, answer, explain_uz, explain_ru)\nselect t.id, v.ord, v.prompt, v.options::jsonb, v.answer, v.uz, v.ru from t, (values\n";
  sql += t.questions.map((x, qi) => `  (${qi + 1}, ${q(x.prompt)}, ${q(JSON.stringify(x.options))}, ${x.answer}, ${q(x.uz)}, ${q(x.ru)})`).join(",\n");
  sql += "\n) as v(ord, prompt, options, answer, uz, ru);\n\n";
});
writeFileSync("supabase/seed.sql", sql);
console.log(`seed.sql: ${words.length} so‘z, ${topics.length} grammatika mavzusi`);
