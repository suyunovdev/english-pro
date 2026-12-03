# English Pro — MVP

Ingliz tilini o‘rgatadigan moslashuvchan platforma: lug‘at (intervalli takrorlash), grammatika, tinglash, XP/seriya/reyting va o‘qituvchi paneli.

**Stack:** Next.js (TypeScript, statik eksport) · Tailwind CSS · Supabase (PostgreSQL, Auth, RLS). Server kodi yo‘q — `out/` papkasi istalgan statik hostingda ishlaydi (Netlify, Cloudflare Pages, nginx).

## Ishga tushirish

1. **Supabase loyihasi oching** (supabase.com → New project).
2. **Bazani yarating:** SQL Editor'da avval `supabase/schema.sql`, keyin `supabase/seed.sql` faylini ishga tushiring.
3. **Kalitlarni kiriting:** `.env.example` dan nusxa olib `.env.local` yarating va Project Settings → API dagi `URL` va `anon` kalitni yozing.
   Faqat `anon` kalit ishlatiladi; `service_role` kalitini hech qachon bu loyihaga qo‘ymang.
4. **Lokal ishga tushiring:**
   ```bash
   npm install
   npm run dev
   ```
5. **O‘qituvchi tayinlash:** foydalanuvchi ro‘yxatdan o‘tgach, SQL Editor'da:
   ```sql
   update public.profiles set role = 'teacher'
   where id = (select id from auth.users where email = 'ustoz@example.com');
   ```
   Rolni ilova ichidan o‘zgartirib bo‘lmaydi — bu ataylab shunday.

Supabase'da email tasdiqlash yoqilgan bo‘ladi. Sinov paytida uni Authentication → Sign In / Providers → Email bo‘limida o‘chirib qo‘yish mumkin.

## Netlify'ga joylash

1. Kodni GitHub'ga yuklang, Netlify'da "Import from Git" qiling. `netlify.toml` sozlamalari tayyor (build: `npm run build`, papka: `out`).
2. Site configuration → Environment variables bo‘limiga `NEXT_PUBLIC_SUPABASE_URL` va `NEXT_PUBLIC_SUPABASE_ANON_KEY` ni qo‘shing.
3. Supabase → Authentication → URL Configuration'da sayt manzilini `Site URL` ga yozing.

## Tuzilishi

| Yo‘l | Nima |
|---|---|
| `app/` | Sahifalar: `login`, `test` (adaptiv test), `/` (kunlik reja), `learn`, `review`, `grammar`, `listening`, `teacher` |
| `lib/app.tsx` | Sessiya, profil, til, umumiy qobiq (`Shell`) |
| `lib/data.ts` | So‘zlar, intervalli takrorlash, XP, ovoz |
| `lib/placement.ts` | Adaptiv test algoritmi |
| `lib/i18n.ts` | O‘zbek va rus tilidagi matnlar |
| `content/` | Kontent manbasi: `lexicon/part-*.json` (2 809 so‘z), `grammar.json` |
| `supabase/` | `schema.sql` (jadvallar, RLS, RPC) va `seed.sql` (kontent) |

## Kontent qo‘shish

- **Bitta-bitta:** o‘qituvchi paneli → "So‘z qo‘shish".
- **So‘zlar:** `content/lexicon/part-*.json` faylida har bir so‘z `[word, rank, pos, ru, uz, [misol1, misol2], emoji?]` ko‘rinishida; misolda so‘z `*yulduzcha*` bilan belgilanadi. `node scripts/make-seed.mjs` ni ishga tushiring va hosil bo‘lgan `supabase/seed.sql` ni SQL Editor'da bajaring. Mavjud so‘zlar yangilanadi (takrorlanmaydi).
- Grammatika mavzulari `content/grammar.json` da. Diqqat: `seed.sql` grammatika mavzularini har safar qayta qo‘shadi, shuning uchun yangi mavzuni alohida `insert` bilan kiriting.

## Qanday ishlaydi

- **Adaptiv test:** 20 ta savol; to‘g‘ri javob qiyinroq so‘zga, xato osonroq so‘zga o‘tkazadi. Chegaradan ancha pastdagi so‘zlar "ma’lum" deb belgilanadi va 16 kundan keyin takrorlashga chiqadi.
- **Intervalli takrorlash:** bosqichlar 1 → 3 → 7 → 16 → 35 → 90 kun. Xato javob so‘zni 1-bosqichga qaytaradi va 10 daqiqadan keyin qayta so‘raladi.
- **XP:** yangi so‘z 1, takrorlash 0,3, grammatika mashqi 3, tinglash 0,3. Seriya: kuniga kamida 5 XP.
- **Xavfsizlik:** har bir o‘quvchi faqat o‘z progressini ko‘radi (RLS). O‘qituvchi faqat o‘z guruhidagi o‘quvchilarni `group_progress()` orqali ko‘radi.

## Ma’lum cheklovlar (keyingi bosqichlar)

- So‘zlar banki hozircha 202 ta (A1–A2). Daraja bahosi shu bank ichida hisoblanadi.
- XP brauzerdan yoziladi: bir yozuv 20 XP dan oshmaydi, lekin texnik bilimli o‘quvchi o‘ziga XP qo‘sha oladi. Reyting pul yoki baho bilan bog‘lansa, hisobni serverga (RPC) ko‘chirish kerak.
- Tinglash brauzerning o‘z ovozidan (Web Speech API) foydalanadi; sifat qurilmaga bog‘liq. Keyin yozib olingan audio qo‘shiladi.
- Hali yo‘q: o‘qish matnlari, gapirish va yozish mashqlari, admin uchun kontentni tahrirlash/o‘chirish ekrani, parolni tiklash.
