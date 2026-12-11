# Kazanç Paneli

**Türkçe** · [English](README.en.md)

App Store, Unity Ads ve AdMob kazancınızı tek ekranda gösteren, yalnızca kendi Mac'inizde çalışan panel. Her uygulamanız çarşıda bir dükkân, her indirme vapurla gelen bir müşteri, her kazanç toplanacak bir para olur.

![Vapurla müşteriler geliyor, dükkânların üstündeki paralar toplanıyor](docs/carsi.gif)

<sub>Bu sayfadaki bütün görsellerde uydurma örnek veri vardır.</sub>

## Ne işe yarar?

| Sorunuz | Yanıtı nerede? |
|---|---|
| Bu dönem toplam ne kadar kazandım? | Üstteki **Kasa** |
| Hangi uygulamam kazandırıyor? | Çarşıdaki en yüksek dükkân |
| Kaç kişi, hangi ülkeden indirdi? | **Müşteriler nereden geldi?** |
| Geçen döneme göre ne değişti? | Rakamların altındaki oklar ve **Çarşı haberleri** |
| Hangi ürün veya abonelik satıldı? | Dükkânın tabelasına basın |

## Ekranlar

### Bir uygulamanın ayrıntısı
Tabelaya basınca o uygulamanın kazancı, sattığı ürünler ve ülkeleri açılır.

![Uygulama ayrıntısı](docs/dukkan-tr.png)

### Tarih seçimi
Hazır dönemler, takvimden aralık seçme, oklarla dönem değiştirme ve karşılaştırma. Apple günlük raporları yaklaşık bir yıl geriye gider.

![Takvim](docs/tarih-tr.png)

### Ülkeler, defter ve rozetler
İndirmelerin ve paranın geldiği ülkeler, uygulama karşılaştırması, CSV indirme ve son bir yılın rozetleri.

![Ülkeler, dükkân defteri ve rozetler](docs/defter-tr.png)

### Ayarlar
Her hesabın kendi bölümü ve bağlantı durumu vardır. Hesapları ayrı ayrı bağlayabilir, sınayabilir veya kaldırabilirsiniz.

![Ayarlar](docs/ayarlar-tr.png)

### Hangi bilgi nerede?
Ayarlardaki her kutunun altında menü yolu, çizim ve adımlarla **Bunu nereden bulurum?** vardır.

![Bilgi bulma rehberi](docs/rehber-tr.png)

### Dar ekran
Pencere daraldığında düzen telefon boyutuna uyar.

<img src="docs/telefon-tr.png" width="300" alt="Dar ekranda çarşı">

## Kurulum

Node 20 veya üstü yeterlidir; başka bir şey kurulmaz.

1. Bu depoyu indirin.
2. `Kazanç Paneli.command` dosyasına çift tıklayın ya da `npm start` yazıp http://127.0.0.1:4780 adresini açın.
3. **Hesapları bağla**'ya basın. Hesap bağlamadan denemek için **Örnek çarşıyı gez**'i seçin.

| Hesap | Gereken bilgiler |
|---|---|
| App Store Connect | Team anahtarı (`.p8`), Key ID, Issuer ID, Vendor numarası |
| Unity Ads | Organization Core ID, Monetization Stats API anahtarı |
| AdMob | Google Cloud'da oluşturulan Client ID ve Client Secret, ardından Google izni |

Yalnızca kullandığınız hesapları bağlamanız yeterlidir. AdMob için istenen izin salt okumadır.

## Mac uygulaması

<img src="docs/menu-tr.png" width="320" alt="Menü çubuğundan açılan özet">

Kazancınız menü çubuğunda görünür; tıklayınca özet açılır. Pencereyi kapatsanız da çalışmaya devam eder.

```bash
./mac/build.sh
```

Uygulamayı derleyip `/Applications` klasörüne kurar. Xcode ve Node gerekir. Simgeye sağ tıklayarak gösterilecek dönemi, bildirimi ve Mac açılınca başlamasını ayarlayabilirsiniz. Kodu değiştirince yeniden çalıştırın.

## Gizlilik

- Ayarlar ve raporlar yalnızca `~/.kazanc-panel` klasöründe durur; ayar dosyasını yalnızca siz okuyabilirsiniz.
- Panel yalnızca Apple, Unity, Google (AdMob bağlıysa) ve döviz kuru hizmetine bağlanır; kur isteğinde hesap bilgisi gönderilmez.
- `.p8` anahtarları `.gitignore` ile depo dışında tutulur.

## Bilmeniz gerekenler

- App Store kazancı, Apple komisyonu düşülmüş tahmini tutardır; ödeme raporundan farklı olabilir.
- Apple günleri Pasifik saatine, Unity günleri UTC'ye, AdMob günleri AdMob hesabınızın saat dilimine göredir. Unity gelirinin USD olduğu varsayılır.
- AdMob tutarı, AdMob ağının tahminidir; aracılıkla (mediation) gelen diğer ağların geliri dahil değildir.
- Para toplamak yalnızca oyundur, rakamları değiştirmez.
- İnternet yoksa kayıtlı son veriler uyarıyla gösterilir.

## Geliştirme

| Komut | Ne yapar? |
|---|---|
| `npm run demo` | Paneli örnek veriyle açar |
| `npm test` | Testleri çalıştırır |
| `npm run dogrula` | Geçen ayın günlük raporlarını Apple'ın aylık raporuyla karşılaştırır |

`server.mjs` sunucu, `lib/` veri kaynakları, `public/` arayüzdür. Piksel sahne (`scene.js`) ve sesler (`sound.js`) tamamen kodla üretilir.

**Yeni dil eklemek:** `public/en.js` dosyasının çevrilmiş bir eşini yazın; dili `public/i18n.js`, `server.mjs` içindeki dosya listesi ve `index.html` içindeki dil menüsüne ekleyin.

## Lisans

[PolyForm Noncommercial 1.0.0](LICENSE.md) ve bir ek izin. Ticari amaç olmadan kullanabilir, değiştirebilir ve paylaşabilirsiniz; paylaşırken lisansı ve telif satırını koruyun. Ek izin dışındaki ticari kullanım için izin gerekir.

**Ek izin:** Para kazandırsalar bile kendi uygulama ve oyunlarınızın gelirini bu panelle izleyebilirsiniz. Paneli satmak, ücretli bir ürün veya hizmetin parçası yapmak ya da başkaları için ücretle çalıştırmak yasaktır.
