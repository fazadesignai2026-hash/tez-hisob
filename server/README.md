# IQ KIDS reyting serveri

Haftalik reyting, o'yinchining o'rni va kun chempioni uchun kichik server. Qo'shimcha kutubxona kerak emas.

## Nima kerak

- Node.js 18 yoki yangiroq (`node --version`).
- **HTTPS manzil** (masalan `https://api.sizning-domen.uz`). O'yin sahifasi HTTPS'da turadi, shuning uchun brauzer oddiy `http://` serverga so'rov yubormaydi. Odatda nginx yoki Caddy orqali sertifikat qo'yiladi.
- Bot tokeni (BotFather'dan, yangilangan). U faqat serverda turadi.

## Ishga tushirish

```
git clone https://github.com/fazadesignai2026-hash/tez-hisob.git
cd tez-hisob
BOT_TOKEN="123456:ABC..." \
ALLOWED_ORIGIN="https://fazadesignai2026-hash.github.io" \
PORT=8080 \
DATA_FILE="/var/lib/iqkids/data.json" \
node server/server.js
```

Tekshirish: `curl https://api.sizning-domen.uz/api/health` javobi `{"ok":true}` bo'lishi kerak.

Doimiy ishlashi uchun systemd xizmati (namuna, `/etc/systemd/system/iqkids.service`):

```
[Unit]
Description=IQ KIDS reyting serveri
After=network.target

[Service]
WorkingDirectory=/opt/tez-hisob
EnvironmentFile=/etc/iqkids.env
ExecStart=/usr/bin/node server/server.js
Restart=always
User=iqkids

[Install]
WantedBy=multi-user.target
```

`/etc/iqkids.env` faylida `BOT_TOKEN=...`, `ALLOWED_ORIGIN=...`, `PORT=...`, `DATA_FILE=...` qatorlari turadi. Faylni faqat shu foydalanuvchi o'qiy olsin (`chmod 600`).

## O'yinga ulash

`src/index.src.html` boshidagi `<meta name="iqkids-api" content="">` ichiga server manzili yoziladi, keyin `python3 build.py`. Manzil bo'sh bo'lsa, o'yin faqat o'z qurilmasidagi ballni ko'rsatadi.

## Nima saqlanadi

Faqat Telegram foydalanuvchi raqami va har kunlik eng yaxshi ballar (21 kun). Ism, telefon, xabarlar saqlanmaydi. Reytingdagi taxallus shu raqamdan hisoblab chiqariladi va raqamning o'zi sahifaga yuborilmaydi.

## Himoya

- Har so'rov Telegram imzosi bilan tekshiriladi: boshqa odam nomidan ball yuborib bo'lmaydi.
- Odam uchun imkonsiz natijalar (60 soniyada 100 dan ortiq javob va h.k.) rad etiladi; bir o'yinchidan 15 soniyada bitta natija qabul qilinadi.
- Ball hali o'yin sahifasida hisoblanadi, shuning uchun bu qo'pol aldashni to'xtatadi, mohir aldashni emas. To'liq himoya uchun savollarni server berishi kerak (keyingi bosqich).

## Testlar

```
node tests/server.test.js
node tests/board.e2e.js   # Playwright va Chrome kerak
```
