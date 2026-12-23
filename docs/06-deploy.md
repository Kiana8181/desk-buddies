# فصل ۶: بردن سایت روی سرور

## ۱. سه سرویس
```
مرورگر ──https──> https (Caddy) ──> web (nginx) ──> installer
```
- **https**: گواهی HTTPS رو خودش می‌گیره و تمدید می‌کنه و http رو به https می‌فرسته. فقط با `COMPOSE_PROFILES=server` روشن می‌شه، پس روی کامپیوتر خودت چیزی عوض نمی‌شه.
- **web**: صفحه‌ها، و رد کردن درخواست دانلود به سازنده.
- **installer**: ساخت فایل نصبی (فصل ۵).

## ۲. چی لازمه؟
- یه سرور Ubuntu با حداقل ۲ هسته، ۴ گیگ رم و ۴۰ گیگ دیسک، و [Docker](https://docs.docker.com/engine/install/ubuntu/).
- یه دامنه که رکورد `A` اون به IP سرور اشاره کنه. این باید **قبل از** بالا آوردن سایت انجام بشه، چون گواهی از همین راه گرفته می‌شه.
- پورت‌های ۸۰ و ۴۴۳ باز، و برنامه‌ی دیگه‌ای روشون نباشه.

## ۳. بالا آوردن
```bash
git clone git@github.com:USER/desk-buddies.git && cd desk-buddies
cp .env.example .env
nano .env                       # خط اول: دامنه‌ی خودت
docker compose up --build -d
```
ریپوی خصوصی یه [deploy key](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys) هم لازم داره.

آپدیت: `git pull && docker compose up --build -d`

بعد از چند آپدیت، `docker image prune` نسخه‌های قدیمی image رو پاک می‌کنه.

## ۴. تنظیمات `.env`
| اسم | کار |
|---|---|
| `SITE_URL` | آدرس سایت؛ هم برای گواهی، هم برای لینک‌های سئو. عوض شد، دوباره با `--build` بالا بیار |
| `COMPOSE_PROFILES` | `server` یعنی HTTPS روشن |
| `PORT` | `127.0.0.1:8080` یعنی nginx مستقیم از اینترنت دیده نشه |
| `KEEP_MB` | سقف فضای فایل‌های نصبی. هر کاراکتر چهار فایل حدوداً ۱۱۵ مگابایتی داره |

## ۵. اگه کار نکرد
- گواهی نگرفت: `docker compose logs https`. معمولاً دامنه هنوز به سرور نرسیده یا پورت ۸۰ بسته‌ست.
- دانلود خطا داد: `docker compose logs installer`

## ۶. تا کجا جواب می‌ده؟
ساختن گلوگاه نیست، چون هر فایل یک بار ساخته می‌شه. گلوگاه فرستادنه: ۱۰هزار دانلود یعنی حدود ۱٫۱۵ ترابایت، و nginx برای هر هسته حدود ۵۰۰ دانلود هم‌زمان جا داره. وقتی بازدید بالا رفت، فایل‌های آماده باید برن روی فضای ابری (مثل Cloudflare R2) تا کاربر از اونجا دانلود کنه.
