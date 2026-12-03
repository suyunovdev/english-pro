// content/ papkasidagi kontentdan supabase/seed.sql yasaydi:  node scripts/make-seed.mjs
// So‘zlar: content/lexicon/part-*.json (2 809 ta NGSL so‘z). Format: [word, rank, pos, ru, uz, [ex1, ex2], emoji?]
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const level = (rank) => (rank <= 500 ? "A1" : rank <= 1000 ? "A2" : rank <= 1800 ? "B1" : "B2");

const files = readdirSync("content/lexicon").filter((f) => /^part-\d+\.json$/.test(f)).sort();
const entries = files.flatMap((f) => JSON.parse(readFileSync(`content/lexicon/${f}`, "utf8")));
const seen = new Set();
const words = entries.map((e) => {
  const [word, rank, pos, ru, uz, examples] = e;
  if (seen.has(word)) throw new Error(`takror so‘z: ${word}`);
  seen.add(word);
  if (!examples || examples.length !== 2) throw new Error(`2 ta misol kerak: ${word}`);
  for (const ex of examples) if (!/\*[^*]+\*/.test(ex)) throw new Error(`misolda *so‘z* belgilanmagan: ${word}`);
  return `(${q(word)}, ${rank}, ${q(pos)}, ${q(level(rank))}, ${q(uz)}, ${q(ru)}, ${q(examples[0])}, ${q(examples[1])})`;
});

const topics = JSON.parse(readFileSync("content/grammar.json", "utf8"));
let sql = "-- Avtomatik yaratilgan: node scripts/make-seed.mjs. Qo‘lda tahrirlamang.\n\n";
sql += "alter table public.words add column if not exists example2 text not null default '';\n\n";
sql += "insert into public.words (word, rank, pos, level, uz, ru, example, example2) values\n" + words.join(",\n") +
  "\non conflict (word) do update set rank = excluded.rank, pos = excluded.pos, level = excluded.level, uz = excluded.uz, ru = excluded.ru, example = excluded.example, example2 = excluded.example2;\n\n";
topics.forEach((t, ti) => {
  if (t.questions.some((x) => x.answer < 0 || x.answer >= x.options.length)) throw new Error("noto‘g‘ri answer: " + t.title_uz);
  sql += `with t as (insert into public.grammar_topics (ord, level, title_uz, title_ru, explain_uz, explain_ru) values (${ti + 1}, ${q(t.level)}, ${q(t.title_uz)}, ${q(t.title_ru)}, ${q(t.explain_uz)}, ${q(t.explain_ru)}) returning id)\n`;
  sql += "insert into public.grammar_questions (topic_id, ord, prompt, options, answer, explain_uz, explain_ru)\nselect t.id, v.ord, v.prompt, v.options::jsonb, v.answer, v.uz, v.ru from t, (values\n";
  sql += t.questions.map((x, qi) => `  (${qi + 1}, ${q(x.prompt)}, ${q(JSON.stringify(x.options))}, ${x.answer}, ${q(x.uz)}, ${q(x.ru)})`).join(",\n");
  sql += "\n) as v(ord, prompt, options, answer, uz, ru);\n\n";
});
writeFileSync("supabase/seed.sql", sql);
console.log(`seed.sql: ${words.length} so‘z, ${topics.length} grammatika mavzusi`);
