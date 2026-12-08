# نشر المنصة على السحابة (Supabase + Vercel)

كل الخطوات تسويها أنت بحسابك. المفاتيح والباسوردات ما تنكتب في الكود ولا ترسلها لأحد.

## 1) Supabase (قاعدة البيانات وتسجيل الدخول)

1. supabase.com ثم New project. المنطقة الأقرب: Frankfurt (eu-central-1) أو Mumbai.
2. احفظ باسورد قاعدة البيانات اللي تختاره عندك.
3. Authentication > Sign In / Providers > Email:
   - للعرض السريع: طفّ **Confirm email** (عشان الحسابات تشتغل فوراً بدون رسالة تأكيد).
   - خلّ **Allow new users to sign up** شغّال: العملاء يسجلون منشآتهم بأنفسهم. حسابات المكتب ما تصير مستشارين إلا إذا أضافها المدير.
4. Authentication > URL Configuration > Site URL: حط رابط Vercel (بعد الخطوة 3)، وفي Redirect URLs أضف `https://رابطك/start`.

## 2) تعبئة قاعدة البيانات (من جهازك، أمر واحد)

1. Supabase > زر **Connect** > Session pooler > انسخ الرابط (URI).
2. أنشئ ملف `web/.env.db` وحط فيه سطر واحد (استبدل [YOUR-PASSWORD] بباسورد قاعدة البيانات):

       DATABASE_URL=postgresql://postgres.xxxx:[YOUR-PASSWORD]@aws-0-xx.pooler.supabase.com:5432/postgres

3. من مجلد `web`:

       npm run db:setup

   يطبّق الجداول والصلاحيات ومكتبة المعايير (78 + 133 معيار، 925 معيار فرعي، 94 وثيقة مطلوبة).
   مكتبة المعايير تنقرأ من `data-private/seed_standards.sql` اللي على جهازك فقط.

4. (اختياري للعرض) سجّل حساب في المنصة، ثم:

       npm run db:demo -- your-email@example.com

   يضيف عميل تجريبي بمنشأتين (مجمع أسنان وجلدية + مركز أسنان) وتقييمين وخطة عمل.

## 3) Vercel (الموقع)

1. ارفع مجلد `spahi-platform` على ريبو GitHub **خاص** (مجلد data-private و .env مستثناة تلقائياً).
2. vercel.com > Add New Project > اختر الريبو.
3. **Root Directory**: `web`
4. Environment Variables:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL من Supabase > Project Settings > API
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = anon / publishable key من نفس الصفحة
   - `NEXT_PUBLIC_WHATSAPP_NUMBER` (اختياري) = رقم واتساب المكتب بصيغة 9665xxxxxxxx. بدونه تختفي أزرار واتساب.
5. Deploy. كل push على main ينشر تلقائياً.

> مفتاح service_role ما يحتاجه الموقع أبداً، لا تحطه في Vercel.

## 4) أول دخول

1. افتح رابط الموقع > دخول > سجّل حساب.
2. إذا قاعدة البيانات جديدة وما فيها مكتب، يطلب منك اسم المكتب وتصير مديره. بعدها ما أحد يقدر ينشئ مكتباً ثانياً.
3. باقي المدراء والمستشارين يسجلون حساباً (تطلع لهم صفحة تسجيل منشأة، يتجاهلونها)، وأنت تضيفهم من صفحة **فريق المكتب** بالبريد وتختار الدور.
4. أي حساب ثاني يسجّل من الموقع يعتبر عميلاً: يسجّل منشأته ويقيّمها، وتشوفه أنت في «العملاء» و«الطلبات».

## تشغيل محلي (اختياري)

    cd web
    copy .env.example .env.local   (وعبّي القيمتين)
    npm install
    npm run dev

اختبار قاعدة البيانات بدون إنترنت ولا Docker:

    npm run test:db
