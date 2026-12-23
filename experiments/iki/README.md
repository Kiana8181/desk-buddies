# آزمایش Iki

مدل نمونه‌ی Iki (Stella، مجوز MIT) پشت میز و دست‌های خودمون. Stella به سایت و برنامه وصل نیست؛ Rowan که با همین ابزار ساخته شده، هست.

- `svg-player.js`، `desk.svg` و `rig.json`: موتور قدیمی SVG که فقط این آزمایش ازش استفاده می‌کنه
- اجرا: داخل همین پوشه `npm install`، بعد سرور `playground` و آدرس `/experiments/iki/`

مدل از https://github.com/zeikar/iki گرفته شده و فقط برای آزمایشه، نه کاراکتر سایت.

## از عکس تا کاراکتر (`my-character/`)

1. `cutout.mjs`: پس‌زمینه رو تا خط دور کاراکتر پاک می‌کنه و `picture.png` رو می‌سازه.
2. `my-character/landmarks.json`: مختصات چشم، ابرو، دهان، مو و گوش. برای هر عکس باید از نو خونده بشه.
3. `./build.sh`: برش لایه‌ها، تمیزکاری (`clean-layers.mjs`)، ساخت `character.iki` و رندر حالت‌ها در `renders/`.
   آخر کار نتیجه رو توی `characters/rowan/` کپی می‌کنه.
4. دیدن نتیجه: `/playground/?character=rowan`. میز و دست‌ها در `packages/engine/desk.js` هستن.

چند عدد داخل `clean-layers.mjs` مخصوص همین عکسه و هنوز برای هر عکسی عمومی نشده.
