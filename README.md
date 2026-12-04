# IQ KIDS

11–17 yoshli o'quvchilar uchun 60 soniyalik o'yinlar: Tez hisob, Mantiq zanjiri, Xotira, So'z o'yini va til o'yinlari (rus, ingliz, o'zbek so'zlari). Uch tilda: o'zbek, rus, ingliz. Telegram Mini App sifatida ochiladi, oddiy brauzerda ham ishlaydi.

- 10 daraja, qiyinlik javoblarga qarab moslashadi (3 to'g'ri: yuqoriga, 2 xato: pastga).
- Kunlik seriya va ota-ona uchun 7 kunlik hisobot.
- Shaxsiy ma'lumot so'ralmaydi; natijalar faqat qurilmada saqlanadi.

## Tuzilishi

- `index.html` — tayyor sahifa (GitHub Pages shuni ko'rsatadi). Qo'lda tahrirlanmaydi.
- `src/logic.js` — o'yin mantig'i (savollar, daraja, seriya, hisobot).
- `src/index.src.html` — sahifa va interfeys.
- `build.py` — ikkalasini `index.html` ga yig'adi.
- `tests/` — mantiq testi va brauzerdagi to'liq sinov.

## Ishga tushirish

```
python3 build.py
node tests/logic.test.js
node tests/e2e.js   # Playwright va Chrome kerak
```

## Xavfsizlik

Bot tokeni va boshqa kalitlar bu repozitoriyga qo'yilmaydi.
