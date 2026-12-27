# Laser Zoom — Backend

باك إند إدارة مصنع **ليزر زوم**: NestJS + TypeScript + Prisma + PostgreSQL.
بيغطي نفس موديولات الفرونت إند (`../frontend`): لوحة تحكم، مصروفات، عملاء وطلبيات،
عمالة وشركاء وتوزيع أرباح، مخزون وسحوبات، تتبع ماكينات الليزر، هالك وفضلات،
موردين، صيانة، تقارير، وصلاحيات (شريك / فني / محاسب) مفروضة من السيرفر.

## التشغيل

```bash
cd ~/workspace/laser-zoom/backend
npm install            # مرة واحدة (شوف ملحوظة الـ VM تحت لو فشل)
cp .env.example .env   # موجود جاهز في النسخة دي

npm run db:start       # PostgreSQL محلي على 5433 — بيضل شغال في التيرمينال ده
                       # (تيرمينال تاني لباقي الأوامر)
npm run db:push        # إنشاء/تحديث الجداول (أو npm run db:migrate)
npm run db:seed        # بيانات تجريبية = نفس بيانات الفرونت بالظبط
npm run start:dev      # API على http://localhost:3000/api (watch mode)
```

- **API:** `http://localhost:3000/api`
- **Swagger:** `http://localhost:3000/api/docs`
- **Health:** `GET http://localhost:3000/api/health`
- **قاعدة البيانات:** PostgreSQL 18.4 (embedded) على `localhost:5433`،
  قاعدة `laser_zoom`، مستخدم `laser` / كلمة مرور `laser123`،
  البيانات في `./.pgdata`
- إيقاف قاعدة البيانات: `npm run db:stop` — الحالة: `npm run db:status`
- اختبارات سريعة ضد سيرفر شغال: `npm run test:api` (93 فحص)
- بناء إنتاج: `npm run build && npm start`

### حسابات تجريبية (كلمة المرور `1234` للكل)

| اسم المستخدم | الدور | الاسم |
|---|---|---|
| `ahmed` | partner (شريك/مدير) | م. أحمد |
| `technician` | technician (فني ماكينة) | أحمد جابر الصاوي |
| `accountant` | accountant (محاسب) | المحاسب |

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"ahmed","password":"1234"}'
# -> { accessToken, user }  التوكن JWT صالح 8 ساعات
curl http://localhost:3000/api/orders -H "Authorization: Bearer <token>"
```

> ⚠️ دي حسابات تجريبية. قبل أي استخدام حقيقي: غيّر كلمات المرور و`JWT_SECRET`
> في `.env`، وغيّر كلمة مرور قاعدة البيانات.

## إزاي PostgreSQL اشتغل هنا (من غير Docker)

مفيش Docker ولا PostgreSQL على الـ VM دي، فاستخدمنا حزمة
[`embedded-postgres`](https://www.npmjs.com/package/embedded-postgres)
(بيناريات PostgreSQL حقيقية بتنزل مع npm) — `scripts/db.mjs`:

- الإصدار المثبت `18.4.0-beta.17` (PostgreSQL 18.4). الإصدار 17.x بينارياته
  مربوطة بـ `libicui18n.so.60` ومش بتشتغل على Ubuntu 24.04 (عندها icu 74).
- الـ cluster بيتنشأ بـ `--encoding=UTF8 --locale=C.utf8` عشان العربي يبقى سليم.
- **PostgreSQL بيرفض يشتغل كـ root**، والـ VM دي كلها root. فالسكريبت لما يلاقي
  نفسه root بيعيد تشغيل نفسه كمستخدم النظام `postgres` (بيتنشأ لو مش موجود)
  وبيظبط صلاحيات الوصول اللازمة لـ `.pgdata` والبيناريات. على جهاز تطوير عادي
  (مش root) كل ده ما بيحصلش وبيشتغل مباشرة.
- `db:stop` بيستخدم `pg_ctl` مباشرة لأن `stop()` بتاعة الحزمة بتقتل بس
  العملية اللي بدأتها.

### ملحوظة تنزيلات الـ VM دي

`npm install` العادي فشل هنا لأن postinstall بتاع Prisma بينزّل المحركات من
`binaries.prisma.sh` عبر Node والاتصال بيتم قطعه (ECONNRESET) من البروكسي،
بينما `curl` شغال. اللي اتعمل وبيتكرر بـ `scripts/fetch-prisma-engines.sh`:

```bash
npm install --ignore-scripts
./scripts/fetch-prisma-engines.sh   # محركات Prisma بـ curl + روابط embedded-postgres
npx prisma generate
```

على جهاز عادي `npm install` لوحده كفاية والسكريبت ده مش لازم.

## المعمارية

```
src/
  main.ts                  prefix /api, CORS 5173/4173, ValidationPipe, Swagger
  app.module.ts
  auth/                    login (bcrypt) + JWT 8h, JwtAuthGuard, RolesGuard, @Roles/@Public
  prisma/                  PrismaService (global)
  common/                  serialize (Decimal->number, Date->YYYY-MM-DD), error filter
  modules/
    users/  expenses/  orders/ (+customers, order-pricing)  labor/
    inventory/  laser/  scrap/  suppliers/  maintenance/  reports/ (+dashboard)
prisma/schema.prisma       29 موديل، فلوس Decimal(12,2)
prisma/seed.ts             نفس بيانات الفرونت التجريبية وبنفس الـ IDs
prisma/migrations/         migration أولى (init) مسجلة كمطبقة
scripts/db.mjs             تشغيل/إيقاف PostgreSQL المدمج
scripts/api-smoke.mjs      93 فحص API
```

- كل الأخطاء بنفس الشكل: `{ statusCode, message, error }`
- DTOs بـ class-validator على كل مدخل، `whitelist + forbidNonWhitelisted`
- التواريخ اليومية `YYYY-MM-DD`، ووقت جلسات الليزر epoch ms (نفس شكل الفرونت)

## الصلاحيات (مفروضة من السيرفر)

| الموديول | شريك | فني | محاسب |
|---|---|---|---|
| مصروفات / عملاء وطلبيات / موردين / تقارير | ✅ | ❌ 403 | ✅ |
| عمالة وشركاء | ✅ كتابة | ❌ 403 | 👁 قراءة بس |
| تأكيد صرف توزيعة أرباح | ✅ | ❌ | ❌ 403 |
| مخزون وسحوبات (كميات بس، مفيش أسعار) | ✅ | ✅ | ✅ |
| ليزر (تشغيل/توقف/إنهاء) | ✅ | ✅ | ❌ 403 |
| فضلات + سجل هالك | ✅ | ✅ | ✅ |
| مبيعات خردة / إيرادات | ✅ | ❌ 403 | ✅ |
| صيانة | ✅ | ✅ | ❌ 403 |
| مستخدمين | ✅ | ❌ | ❌ |
| لوحة تحكم | كاملة | ليزر + نواقص بس (من غير فلوس) | فلوس + نواقص |

الفني بيختار الطلبية اللي هيشتغل عليها من `GET /laser/today` اللي بيرجع
قائمة طلبيات مختصرة (اسم وتفاصيل بس، من غير أي أسعار).

## قواعد شغل مهمة (نفس الفرونت)

- **تسعير الطلبية:** المحسوب = خامة+تشغيل (مصنع) أو سعر الدقيقة×الدقايق (عميل).
  ابعت النهائي أو الخصم (مبلغ أو نسبة) والسيرفر بيشتق التالت وبيخلي التلاتة
  متسقين دايمًا. مثال: 24000 محسوب و20000 نهائي ⇒ خصم 4000 (16.7%).
- **الدفعات:** `POST /orders/:id/payments` و`POST /suppliers/invoices/:id/payments`
  بيرفضوا أي دفعة أكبر من المتبقي.
- **إنهاء شغلانة اليوم** (`POST /laser/sessions/finish-day`): بيجمع دقايق
  الجلسات الفعلية لطلبية العميل جايب الخامة وبيحدث الدقايق والسعر المحسوب.
  لو كان فيه اتفاق/خصم، السعر النهائي بيفضل ثابت والخصم بيشيل الفرق؛
  لو مفيش اتفاق، النهائي بيمشي مع المحسوب الجديد (وما ينزلش عن المدفوع).
- **المخزون:** إضافة نفس الخامة والتخن بتندمج على الموجود. السحب بينقص
  وبيتحقق من الكمية، وحذف السحب بيرجع الكمية.
- **توزيع الأرباح على المحصّل فعليًا** (مش على المتبقي عند العملاء):
  المقترح = المحصّل − المصروفات المدفوعة − اللي اتوزع قبل كده.
  التوزيعة بتتنشأ `pending` والشريك بس اللي بيأكد الصرف.
- **نسب الشركاء:** أي رد فيه `totalPercent` و`percentWarning` لو المجموع ≠ 100.
- حذف الطلبيات **ناعم** (soft delete) — بتختفي من القوائم والتقارير.

## أهم الـ endpoints

```
POST   /auth/login | GET /auth/me
GET/POST/PATCH/DELETE /users                     (شريك بس)
GET    /expenses  + CRUD /expenses/categories|raw|other
GET/POST/PATCH/DELETE /orders  + POST /orders/:id/payments
GET    /customers  GET /customers/:id
GET    /labor + CRUD /labor/workers (+evaluations, archive, restore)
       CRUD /labor/partners, /labor/distributions (+/:id/confirm), GET/PUT /labor/round
GET    /inventory + CRUD /inventory/materials|spare-parts|withdrawals
GET    /laser/today + CRUD /laser/machines
       POST /laser/sessions/start|pause|resume|finish-day|manual
       GET/PATCH/DELETE /laser/sessions
GET    /scrap + CRUD /scrap/remnants (+reserve/unreserve/use), /scrap/log, /scrap/sales
GET    /suppliers + CRUD /suppliers/invoices (+/:id/payments), GET /suppliers/list
GET    /maintenance + CRUD /maintenance/parts (+replace), /schedule (+done), /log
GET    /reports/summary?period=week|month|all
GET    /dashboard/summary
```

التفاصيل الكاملة في Swagger: `http://localhost:3000/api/docs`

## اللي مش معمول لسه

- **الفرونت لسه مش مربوط** — دي مرحلة الباك إند بس؛ الربط مرحلة جاية.
- مفيش refresh token (JWT واحد 8 ساعات)، ولا rate limiting على الـ login.
- سلسلة الشهور في التقارير أرقام حقيقية بس (الشهور الفاضية أصفار) — الفرونت
  كان بيملاها بأرقام تجريبية متعلمة `demo`؛ الباك إند مش بيعمل كده.
- مفيش رفع ملفات/صور، ولا إشعارات، ولا نسخ احتياطي مجدول لقاعدة البيانات.
- أسعار دقيقة الماكينة الافتراضية (جدول الفرونت) لسه في الفرونت؛ الباك إند
  بيستقبل `minutePrice` في كل طلبية.
- النشر الخارجي مش معمول (محلي بس) — للإنتاج: PostgreSQL مُدار، أسرار حقيقية،
  HTTPS، وتغيير كل كلمات المرور التجريبية.
