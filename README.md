# Kazanç Paneli

App Store Connect satış raporlarını ve Unity Ads gelirini gösteren, yalnızca bu Mac'te çalışan panel. Bağımlılık yok; Node 20+ yeterli.

- Aç: `Kazanç Paneli.command` dosyasına çift tıkla (ya da `npm start` → http://127.0.0.1:4780)
- Örnek veri: `npm run demo` · Testler: `npm test`
- Ayarlar ve önbellek: `~/.kazanc-panel/` (config.json yalnızca kullanıcı tarafından okunabilir)

## Durum
- Testler sahte sunucu yanıtlarıyla çalışır. Gerçek Apple ve Unity hesabıyla henüz denenmedi.
- Unity, yanıt sütunlarının adlarını ve para birimini belgelemiyor. Ayrıştırıcı tanımadığı biçimde hata verir (`lib/unity.mjs`).
- Kapsam dışı: gösterim/dönüşüm (Apple Analytics Reports API), Yandex Ads.

## Çarşı (arayüz)
- Her uygulama bir dükkândır; boyu dönem kazancına göre 5 kademelidir. İndirmeler vapurla gelen müşteriler, kazanç toplanacak paradır.
- `public/scene.js` piksel sahneyi kodla çizer (dış görsel/lisans yok), `public/market.js` oyun döngüsü, `public/app.js` veri ve grafikler.
- Toplama yalnızca görseldir: üstteki rakamlar hiçbir zaman oyuna bağlı değildir. Son toplanan gün, günlük hedef ve ses tercihi tarayıcıda saklanır.
