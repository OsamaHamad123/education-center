# Education Center — Multi-Branch Management System

[![CI](https://github.com/OsamaHamad123/education-center/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/OsamaHamad123/education-center/actions/workflows/ci.yml)
[![CodeQL](https://github.com/OsamaHamad123/education-center/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/OsamaHamad123/education-center/actions/workflows/codeql.yml)
[![License: all rights reserved](https://img.shields.io/badge/license-all%20rights%20reserved-lightgrey)](LICENSE)

**Multi-branch tutoring-centre system on Next.js 16 + PostgreSQL: Arabic RTL, mobile-first, with branch data isolated by Row Level Security.**

An Arabic, right-to-left, mobile-first web app for running a tutoring centre across several branches —
classes, timetables, attendance, fees, teacher payroll, a teacher portal and a parent portal. A modular
monolith on Next.js, TypeScript and PostgreSQL. Each branch's data is isolated twice: in the application
layer and by PostgreSQL Row Level Security, which the integration suite tests against a real database.
730 unit and integration tests, plus 420 Playwright end-to-end tests on desktop and mobile viewports.

<img src="docs/screenshots/overview.png" alt="Education center overview: dashboard and mobile attendance, 76 RLS policies, Playwright e2e" width="720">

> Arabic documentation: see [بالعربية](#بالعربية) below.

## Features

- Branches, classes and students with the full enrolment lifecycle
- Teachers, weekly timetables computed from the school bell, and daily attendance (mobile-first)
- Student fees ledger, teacher payroll and printable money reports per branch
- Teacher portal (today's sessions) and a parent/student portal with a public lookup page
- Roles: central admin and per-branch admins, with login lockout and an audited public lookup

## Screenshots

<table>
  <tr>
    <td colspan="2"><img src="docs/screenshots/dashboard.png" alt="Central admin dashboard: attendance and fees per branch"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/timetable.png" alt="A class's weekly timetable, computed from the school bell"></td>
    <td><img src="docs/screenshots/money-report.png" alt="Money report: collected, overdue and teacher payroll per branch"></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/attendance-mobile.png" alt="Taking attendance on a phone" width="300">
  &nbsp;&nbsp;
  <img src="docs/screenshots/teacher-portal-mobile.png" alt="Teacher portal: today's sessions" width="300">
</p>

<sub>Screenshots use demo data from <code>pnpm db:seed</code>.</sub>

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript strict · PostgreSQL 16 + Drizzle ORM · Better Auth · Zod ·
Tailwind CSS + shadcn/ui (RTL) · Vitest + Playwright · pnpm · Docker Compose + Caddy for deployment.

## Architecture

A modular monolith: each module in `src/modules/<module>/` has `domain/` (pure logic), `application/`
(use cases + Zod schemas), `infrastructure/` (Drizzle repositories) and `ui/`. Lint rules forbid deep
imports between modules and framework imports in `domain/`. Branch isolation is enforced twice: in the
application layer (`TenantContext` + `withTenant`) and in PostgreSQL Row Level Security. The app connects
with a role that cannot bypass RLS; migrations run with a separate owner role.
See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [ADR 0001](docs/decisions/0001-row-level-tenancy.md).

## Run it

Node.js 22+, pnpm and Docker:

```bash
pnpm install
cp .env.example .env
pnpm db:up && pnpm db:migrate && pnpm db:seed
pnpm dev   # http://localhost:3000
```

Demo logins: `admin` (central admin) and `admin_nsr` / `admin_obr` / `admin_giz` (branch admins), password
`Password123!`. Teachers sign in with their phone number and code `123456`.

Quality gate: `pnpm typecheck && pnpm lint && pnpm test`; end-to-end: `pnpm test:e2e`.
CI runs lint, type checks, unit and integration tests on every push and pull request; the Playwright
suite runs on pushes to `main`.

## What I built

I designed and built this system end to end:

- the data model, migrations and RLS policies, with an integration suite that checks isolation against a real PostgreSQL;
- every module (enrolment, timetable engine, attendance, fees, payroll, reports, teacher and parent portals);
- 730 unit and integration tests and Playwright end-to-end tests on desktop and mobile viewports;
- production deployment with Docker Compose, Caddy (automatic HTTPS) and encrypted daily backups with a restore drill ([`docs/RUNBOOK.md`](docs/RUNBOOK.md)).

## Documentation

- [Architecture](docs/ARCHITECTURE.md) and [architecture decision records](docs/decisions)
- [Security review](docs/SECURITY-REVIEW.md)
- [Runbook: deployment, backups and restore](docs/RUNBOOK.md)
- [Changelog](CHANGELOG.md)

## License

All rights reserved. The code is published for viewing only; no licence is granted to use, copy or modify it.

---

## بالعربية

<div dir="rtl">

**نظام إدارة مركز تعليمي متعدد الفروع** — نظام ويب عربي (RTL) خفيف ومُحسَّن للهاتف المحمول لإدارة
مركز تعليمي له عدة فروع: الفروع، الشُعب، الطلاب، المعلمون، الجداول الأسبوعية، الحضور اليومي، مستحقات
المعلمين، التقارير القابلة للطباعة، بوابة المعلم، وصفحة استعلام عامة لأولياء الأمور والطلاب.

</div>

### الحالة

اكتملت **كل المراحل من 0 إلى 10**: التأسيس، قاعدة البيانات وسياسات عزل الفروع (RLS)، المصادقة
والأدوار، شاشات الإدارة العامة، الشُعب والطلاب بكامل دورة القيد، المعلمون وأجورهم، محرك الجداول،
الحضور والحصص، المستحقات والتقارير، بوابة المعلم واستعلام ولي الأمر، ثم التقسية والنشر.

**730 اختباراً** (497 وحدة + 233 تكامل على PostgreSQL حقيقي) و **420 اختبار e2e** بـ Playwright
على مقاسي سطح المكتب والهاتف.

- المواصفات الكاملة: [`docs/internal/PROJECT_PLAN.md`](docs/internal/PROJECT_PLAN.md)
- قواعد العمل لكل جلسة: [`CLAUDE.md`](CLAUDE.md)
- سجل التقدم والقرارات: [`docs/internal/PROGRESS.md`](docs/internal/PROGRESS.md)
- **المراجعة الأمنية**: [`docs/SECURITY-REVIEW.md`](docs/SECURITY-REVIEW.md)
- **دليل التشغيل (نسخ احتياطي واستعادة)**: [`docs/RUNBOOK.md`](docs/RUNBOOK.md)
- قرارات معمارية (ADR): [`docs/decisions/`](docs/decisions)

### التقنيات

Next.js (App Router) + TypeScript strict · PostgreSQL 16 + Drizzle ORM · Better Auth · Zod ·
Tailwind CSS + shadcn/ui (RTL، خط Cairo) · TanStack Table · date-fns
(المنطقة الزمنية دائماً `Africa/Cairo`) · Vitest + Playwright · pnpm + Docker Compose.

### البنية

معمارية Modular Monolith بطبقات صارمة داخل `src/modules/<module>/`:

```
domain/          منطق عمل خالص (بدون إطار عمل وبدون قاعدة بيانات)
application/     حالات الاستخدام (use cases) والاستعلامات ومخططات Zod
infrastructure/  مستودعات Drizzle
ui/              مكونات الواجهة
index.ts         الواجهة العامة للوحدة — الاستيراد من وحدة أخرى يتم عبره فقط
```

عزل الفروع مطبَّق على طبقتين: طبقة التطبيق (`TenantContext` + `withTenant`) وطبقة قاعدة البيانات
(Row Level Security). التفاصيل في [ADR 0001](docs/decisions/0001-row-level-tenancy.md).

### البدء

مطلوب: Node.js 22+، pnpm، و Docker Desktop.

```bash
pnpm install
cp .env.example .env     # القيم الافتراضية تطابق docker-compose
pnpm db:up               # تشغيل PostgreSQL 16 (ينشئ الدورين وقاعدة الاختبار)
pnpm dev                 # http://localhost:3000
```

```bash
pnpm db:migrate          # يطبّق المخطط + سياسات RLS
pnpm db:seed             # بيانات تجريبية ويطبع بيانات الدخول
```

بيانات الدخول التجريبية: `admin` للإدارة العامة، و`admin_nsr` / `admin_obr` / `admin_giz`
لمديري الفروع، بكلمة المرور `Password123!`. المعلمون يدخلون برقم الهاتف وكود `123456`.

أوامر الجودة المطلوبة قبل أي commit (يشغّلها Husky تلقائياً أيضاً):

```bash
pnpm typecheck && pnpm lint && pnpm test
```

| الأمر                                                 | الغرض                     |
| ----------------------------------------------------- | ------------------------- |
| `pnpm dev`                                            | تشغيل التطبيق             |
| `pnpm typecheck`                                      | `tsc --noEmit`            |
| `pnpm lint` / `pnpm format`                           | ESLint / Prettier         |
| `pnpm test`                                           | Vitest (وحدات + تكامل)    |
| `pnpm test:e2e`                                       | Playwright                |
| `pnpm db:up` / `db:migrate` / `db:seed` / `db:studio` | قاعدة البيانات            |
| `pnpm create-super-admin`                             | إنشاء أول حساب إدارة عامة |

#### قواعد معمارية مفروضة بالـ lint

- لا يُستورد من وحدة أخرى إلا عبر واجهتها العامة `@/modules/<module>` — الاستيراد العميق خطأ lint.
- طبقة `domain/` لا تستورد `next` أو `react` أو `drizzle-orm` أو `@/shared/db` — خطأ lint.

### النشر على خادم جديد

خادم واحد (2 vCPU / 4GB) عليه Docker، وأربع حاويات: قاعدة البيانات، حاوية ترحيلات تعمل مرة واحدة،
التطبيق، و Caddy لشهادة HTTPS تلقائية، بالإضافة إلى حاوية نسخ احتياطي.

#### 1. المتغيرات

```bash
cp .env.example .env.production
```

ثم املأ **كل** القيم — لا يوجد قيمة افتراضية لأي سر، و`docker compose` يرفض الإقلاع بدونها عمداً:

| المتغير                                 | ملاحظات                                        |
| --------------------------------------- | ---------------------------------------------- |
| `POSTGRES_PASSWORD`                     | كلمة مرور `postgres`                           |
| `DB_OWNER_PASSWORD` / `DB_APP_PASSWORD` | دورا القاعدة: المالك (للترحيلات) والتطبيق      |
| `DATABASE_URL`                          | دور **التطبيق** — `school_app` بلا `BYPASSRLS` |
| `DATABASE_OWNER_URL`                    | دور **المالك** — للترحيلات فقط                 |
| `BETTER_AUTH_SECRET`                    | `openssl rand -base64 32`                      |
| `BETTER_AUTH_URL`                       | `https://your-domain`                          |
| `LOOKUP_IP_SALT`                        | 16 حرفاً على الأقل — به تُجزّأ عناوين IP       |
| `DOMAIN`                                | النطاق الذي يستخرج له Caddy الشهادة            |
| `BACKUP_PASSPHRASE`                     | بدونها تُكتب النسخ الاحتياطية **غير مشفّرة**   |

الفصل بين `DATABASE_URL` و`DATABASE_OWNER_URL` ليس تنظيماً: التطبيق يتصل بدور **لا يستطيع تجاوز
RLS**، وهو السطر الذي يجعل كل سياسة عزل في المنتج ذات معنى.

#### 2. الإقلاع

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

الترتيب مفروض: القاعدة تُقلع، ثم حاوية `migrate` تطبّق الترحيلات بدور المالك وتنتهي بنجاح، وعندها
فقط يبدأ التطبيق. تطبيق لا يعرف مخطط قاعدته لا يجب أن يقبل طلباً.

#### 3. أول حساب

```bash
docker compose -f docker-compose.prod.yml exec -it app node -e "console.log('use the host shell')"
# من مجلد المشروع على الخادم:
DATABASE_OWNER_URL="..." pnpm create-super-admin
```

يسأل عن الاسم واسم المستخدم وكلمة المرور تفاعلياً — لا يأخذها كوسيط سطر أوامر، لأن الوسيط ينتهي
في سجل الأوامر وفي `ps`.

#### 4. التحقق

```bash
curl -s https://your-domain/api/health        # {"status":"ok"} — ويفحص القاعدة فعلاً
curl -sI https://your-domain/lookup | grep -i security
```

### النسخ الاحتياطي والاستعادة

نسخة يومية بصيغة `pg_dump --format=custom` مشفّرة بـ AES-256، تُحفظ 14 يوماً، ويتم **التحقق من كل
نسخة بقراءتها** قبل حذف القديمة. التفاصيل وتمرين الاستعادة في [`docs/RUNBOOK.md`](docs/RUNBOOK.md).

نسخة لم يقرأها أحد ليست نسخة احتياطية — نفّذ تمرين الاستعادة قبل التشغيل الفعلي.

### الترخيص

جميع الحقوق محفوظة. الكود منشور للاطلاع فقط، ولا يُمنح أي ترخيص لاستخدامه أو نسخه أو تعديله.
