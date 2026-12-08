/* Kavir Motor — چهار موتور صحنهٔ اول
 * بر اساس بریف: CB1300، YZ450F، CBR1000RR-R (نارنجی) و Ninja H2R.
 * تصویر نارنجی، فایل ارائه‌شده توسط کارفرماست (images/bikes/hero_orange.webp) و
 * جای اسلات Z1000 قرار گرفته است. تم پیش‌فرض سایت هم نارنجی است.
 */
(function () {
  'use strict';

  var D = window.KV_DATA;
  if (!D || !D.heroBikes) return;

  var orange = {
    id: 'hero-orange',
    productId: 'p-repsol',
    theme: 'repsol',
    brand: 'Honda',
    brandFa: 'هوندا',
    model: 'CBR1000RR-R',
    modelFa: 'سی‌بی‌آر ۱۰۰۰آرآر',
    image: 'hero_orange.webp',
    tagline: 'Repsol Edition',
    intro: 'لیوری نارنجی مسابقه‌ای، بدنهٔ آیرودینامیک و پیشرانهٔ چهارسیلندر؛ موتوری که رنگ نارنجی‌اش فضای نمایشگاه را کامل عوض می‌کند.',
    engine: '۱٬۰۰۰ سی‌سی',
    power: '۲۱۷ اسب بخار',
    accentLabel: 'نارنجی مسابقه‌ای'
  };

  var bikes = D.heroBikes;
  var slot = -1;
  for (var i = 0; i < bikes.length; i++) {
    if (bikes[i].theme === 'z1000' || bikes[i].theme === 'repsol') { slot = i; break; }
  }
  if (slot >= 0) bikes[slot] = orange;
  else bikes.splice(2, 0, orange);

  /* موتور نارنجی، اسلاید شروع است تا سایت از همان ابتدا نارنجی دیده شود */
  D.startIndex = slot >= 0 ? slot : 2;
})();
