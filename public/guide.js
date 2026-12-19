import { tx } from './i18n.js';
// Ayarlardaki her bilgi için: nerede, nasıl gidilir, neye benzer. Menü adları sitelerdeki İngilizce hâlleriyle yazılır.
const ASC = 'App Store Connect', KEYS = 'https://appstoreconnect.apple.com/access/integrations/api', UNITY = 'https://cloud.unity.com/monetization';
const keys = (mark, rows) => ({ url: 'appstoreconnect.apple.com', tabs: ['Apps', 'Users and Access', 'Business'], on: 'Users and Access', side: ['Team Keys', 'Individual Keys'], sideOn: 'Team Keys', rows: rows.map(r => ({ ...r, mark: r.id === mark })) });
const KEYROWS = [{ id: 'issuer', t: 'Issuer ID', v: '57246542-96fe-…  Copy' }, { id: 'new', t: 'Active', v: '+' }, { id: 'key', t: 'KEY ID', v: '2X9R4HXF34' }, { id: 'dl', t: 'Kazanç Paneli', v: 'Download API Key' }];

export const GUIDE = {
  p8Path: {
    site: ASC, url: KEYS, path: [ASC, 'Users and Access', 'Integrations', 'Team Keys', 'Download API Key'], sketch: keys('dl', KEYROWS),
    steps: ['Sayfayı açıp Account Holder veya Admin hesabıyla girin. “Request Access” çıkarsa önce hesap sahibinin erişim istemesi gerekir.',
      '“Team Keys” sekmesini seçin.', '“Generate API Key” ya da + düğmesine basın. Ad olarak “Kazanç Paneli” yazın, Access için “Sales and Reports” seçin, “Generate” deyin.',
      'Yeni anahtarın yanındaki “Download API Key” ile dosyayı indirin. Adı AuthKey_XXXXXXXXXX.p8 biçimindedir.',
      'Dosyayı Finder’da seçip ⌥ ⌘ C tuşlarına basın: yolu kopyalanır. Bu kutuya ⌘ V ile yapıştırın.'],
    notes: ['Anahtar yalnızca bir kez indirilebilir, dosyayı silmeyin. Elinizde uygun yetkili bir .p8 varsa onu kullanın.', '“Individual” anahtarlar satış raporlarını okuyamaz.'],
  },
  keyId: {
    site: ASC, url: KEYS, path: [ASC, 'Users and Access', 'Integrations', 'Team Keys', 'Key ID'], sketch: keys('key', KEYROWS),
    steps: ['Kolay yol: .p8 dosyasının adında AuthKey_ ile .p8 arasındaki 10 karakterdir. Dosya yolunu girdiğinizde bu kutu kendiliğinden dolar.', 'Sayfadan bulmak için “Team Keys” listesinde anahtarınızın Key ID sütununa bakın.', 'Üzerine gelince çıkan “Copy Key ID” ile kopyalayın.'],
  },
  issuerId: {
    site: ASC, url: KEYS, path: [ASC, 'Users and Access', 'Integrations', 'Team Keys', 'Issuer ID'], sketch: keys('issuer', KEYROWS),
    steps: ['Aynı sayfada “Team Keys” sekmesini seçin.', 'Sayfanın üst kısmındaki “Issuer ID”nin yanındaki “Copy”ye basın.'],
    notes: ['Tirelerle ayrılmış, 36 karakterlik uzun bir koddur. Bütün anahtarlarınız için aynıdır.'],
  },
  vendor: {
    site: ASC, url: 'https://appstoreconnect.apple.com/itc/payments_and_financial_reports', path: [ASC, 'Payments and Financial Reports', 'Sol üst köşe'],
    sketch: { url: 'appstoreconnect.apple.com', tabs: ['Payments and Financial Reports'], on: 'Payments and Financial Reports', side: [], rows: [{ t: 'Ad Soyad veya şirket adınız', v: '' }, { t: 'Vendor #', v: '8xxxxxxx', mark: true }] },
    steps: ['Sayfayı açın. Üstte “Reports” sekmesi görürseniz seçin.', 'Sol üstte adınızın veya şirketinizin hemen altındaki numarayı kopyalayın. Yalnızca rakamları girin.'],
    notes: ['Account Holder, Admin veya Finance yetkisi gerekir.', 'Birden fazla numara varsa uygulamalarınızın kazandığı hesabınkini seçin.'],
  },
  orgId: {
    site: 'Unity', url: UNITY, path: ['Unity Monetization', 'Settings', 'Organization', 'Organization Core ID'],
    sketch: { url: 'cloud.unity.com/monetization', tabs: ['Monetization'], on: 'Monetization', side: ['Settings', 'Organization', 'API management'], sideOn: 'Organization', rows: [{ t: 'Organization name', v: 'Stüdyonuz' }, { t: 'Organization Core ID', v: '1234567…', mark: true }, { t: 'Developer ID', v: '…' }] },
    steps: ['Unity’ye girip sağ kuruluşta olduğunuzu kontrol edin.', '“Monetization” menüsünde “Settings”i açıp kuruluş (Organization) ayarlarına geçin.', '“Organization Core ID” satırındaki değeri kopyalayın.'],
    notes: ['“Developer ID” veya oyunun “Game ID”si değildir; bunlar çalışmaz.', 'Oyun başka bir kuruluşa taşınırsa bu kod değişir.'],
  },
  apiKey: {
    site: 'Unity', url: UNITY, path: ['Unity Monetization', 'Settings', 'API management', 'Monetization Stats API Access'],
    sketch: { url: 'cloud.unity.com/monetization', tabs: ['Monetization'], on: 'Monetization', side: ['Settings', 'Organization', 'API management'], sideOn: 'API management', rows: [{ t: 'Monetization Stats API Access', v: 'Copy', mark: true }, { t: '', v: 'Create Api Key' }] },
    steps: ['“Monetization” menüsünde “Settings” › “API management” sayfasını açın.', '“Monetization Stats API Access” bölümündeki anahtarı kopyalayın. Anahtar yoksa “Create Api Key”e basın.'],
    notes: ['“Service accounts” altındaki anahtar farklıdır, burada çalışmaz.', 'Anahtar yalnızca bu cihazda saklanır.'],
  },
  clientId: {
    site: 'Google Cloud', url: 'https://console.cloud.google.com/auth/clients', path: ['Google Cloud', 'Google Auth Platform', 'Clients', 'Create client', 'Client ID'],
    links: [['AdMob API', 'https://console.cloud.google.com/apis/library/admob.googleapis.com'], ['Audience', 'https://console.cloud.google.com/auth/audience']],
    sketch: { url: 'console.cloud.google.com/auth/clients', tabs: ['Google Auth Platform'], on: 'Google Auth Platform', side: ['Branding', 'Audience', 'Clients'], sideOn: 'Clients', rows: [{ t: 'Application type', v: 'Desktop app' }, { t: 'Client ID', v: '1234-abc.apps.googleusercontent.com', mark: true }, { t: 'Client secret', v: 'GOCSPX-…' }] },
    steps: ['AdMob hesabınızın Google hesabıyla girin. Üstteki menüden bir proje oluşturun veya seçin.', '“AdMob API” sayfasında “Enable”a basın.',
      '“Google Auth Platform”da “Get started” çıkarsa uygulama adını ve e-postanızı yazın, “Audience” için “External” seçin.', '“Audience” sayfasında “Publish app”e basın. “Testing” durumunda kalırsa Google izni 7 günde bir sona erer.',
      '“Clients” › “Create client”te “Application type” olarak “Desktop app” seçip “Create”e basın.', 'Açılan penceredeki “Client ID”yi kopyalayın. Aynı pencerede “Client secret” da vardır.'],
    notes: ['“Google ile bağlan” dediğinizde “Google hasn’t verified this app” uyarısı çıkabilir. Kendi oluşturduğunuz uygulama olduğu için “Advanced” bölümünden devam edebilirsiniz.'],
  },
  clientSecret: {
    site: 'Google Cloud', url: 'https://console.cloud.google.com/auth/clients', path: ['Google Cloud', 'Google Auth Platform', 'Clients', 'Client secret'],
    sketch: { url: 'console.cloud.google.com/auth/clients', tabs: ['Google Auth Platform'], on: 'Google Auth Platform', side: ['Branding', 'Audience', 'Clients'], sideOn: 'Clients', rows: [{ t: 'Client ID', v: '1234-abc.apps.googleusercontent.com' }, { t: 'Client secret', v: 'GOCSPX-…', mark: true }] },
    steps: ['Client ID ile aynı pencerede görünür; oradan kopyalayın.', 'Pencereyi kapattıysanız “Clients” listesinde istemcinizi açıp yeni bir “Client secret” ekleyin.'],
    notes: ['Bu bilgi yalnızca bu cihazda saklanır.'],
  },
  rcProjectId: {
    site: 'RevenueCat', url: 'https://app.revenuecat.com/', path: ['RevenueCat', 'Project Settings', 'General', 'Project ID'],
    sketch: { url: 'app.revenuecat.com', tabs: ['Overview', 'Charts', 'Project Settings'], on: 'Project Settings', side: ['General', 'API keys'], sideOn: 'General', rows: [{ t: 'Project Name', v: 'Uygulamanız' }, { t: 'Project ID', v: 'proj1a2b3c4d', mark: true }] },
    steps: ['RevenueCat hesabınıza girip projenizi seçin.', 'Sol menüden “Project Settings” › “General” bölümünü açın.', '“Project ID” değerini (genellikle proj… ile başlar) kopyalayın.'],
  },
  rcApiKey: {
    site: 'RevenueCat', url: 'https://app.revenuecat.com/', path: ['RevenueCat', 'Project Settings', 'API keys', 'Secret API keys (V2)'],
    sketch: { url: 'app.revenuecat.com', tabs: ['Overview', 'Charts', 'Project Settings'], on: 'Project Settings', side: ['General', 'API keys'], sideOn: 'API keys', rows: [{ t: 'Secret API keys (V2)', v: '+ New', mark: true }, { t: 'Charts & Metrics', v: 'Read only' }] },
    steps: ['“Project Settings” › “API keys” bölümüne gidin.', '“Secret API keys” altında yeni bir V2 anahtarı oluşturun ve yalnızca “Charts & Metrics: Read” yetkisini verin.', 'Oluşturulan “sk_…” anahtarını kopyalayın.'],
    notes: ['Public (uygulama içi) anahtarlar çalışmaz; V2 Secret anahtarı gerekir.', 'Anahtar yalnızca bu cihazda saklanır.'],
  },
  stripeKey: {
    site: 'Stripe', url: 'https://dashboard.stripe.com/apikeys', path: ['Stripe Dashboard', 'Developers', 'API keys', 'Restricted keys'],
    sketch: { url: 'dashboard.stripe.com/apikeys', tabs: ['Developers', 'API keys'], on: 'API keys', side: ['Standard keys', 'Restricted keys'], sideOn: 'Restricted keys', rows: [{ t: 'Balance transactions', v: 'Read' }, { t: 'Restricted key', v: 'rk_live_…', mark: true }] },
    steps: ['Stripe hesabınıza girip “Developers” › “API keys” sayfasını açın.', '“Create restricted key” ile yalnızca “Balance transactions: Read” yetkili bir anahtar oluşturun.', '“rk_live_…” ile başlayan anahtarı kopyalayın.'],
    notes: ['Güvenlik için tam yetkili “sk_live_…” yerine salt okuma “rk_live_…” anahtarı önerilir.', 'Anahtar yalnızca bu cihazda saklanır.'],
  },
  applovinKey: {
    site: 'AppLovin', url: 'https://dash.applovin.com/o/account', path: ['AppLovin Dashboard', 'Account', 'Keys', 'Report Key'],
    sketch: { url: 'dash.applovin.com/o/account', tabs: ['Account', 'Keys'], on: 'Keys', side: ['SDK Key', 'Report Key'], sideOn: 'Report Key', rows: [{ t: 'Report Key', v: '••••••••', mark: true }] },
    steps: ['AppLovin hesabınıza girip “Account” › “Keys” sayfasını açın.', '“Report Key” değerini kopyalayın.'],
    notes: ['SDK Key değil, Report Key gerekiyor.', 'Anahtar yalnızca bu cihazda saklanır.'],
  },
  lemonKey: {
    site: 'Lemon Squeezy', url: 'https://app.lemonsqueezy.com/settings/api', path: ['Lemon Squeezy', 'Settings', 'API', 'New API key'],
    sketch: { url: 'app.lemonsqueezy.com/settings/api', tabs: ['Settings', 'API'], on: 'API', side: [], rows: [{ t: 'API key', v: '+ New', mark: true }] },
    steps: ['Lemon Squeezy hesabınızda “Settings” › “API” bölümünü açın.', 'Yeni bir API anahtarı oluşturup kopyalayın.'],
    notes: ['Anahtar yalnızca bu cihazda saklanır.'],
  },
  paddleKey: {
    site: 'Paddle', url: 'https://vendors.paddle.com/authentication-v2', path: ['Paddle', 'Developer tools', 'Authentication', 'New API key'],
    sketch: { url: 'vendors.paddle.com/authentication-v2', tabs: ['Developer tools', 'Authentication'], on: 'Authentication', side: [], rows: [{ t: 'Transactions', v: 'Read' }, { t: 'API key', v: 'pdl_live_…', mark: true }] },
    steps: ['Paddle hesabınızda “Developer tools” › “Authentication” sayfasını açın.', '“Transactions: Read” yetkili yeni bir API anahtarı oluşturup kopyalayın.'],
    notes: ['Anahtar yalnızca bu cihazda saklanır.'],
  },
};

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
function sketch(s) {
  const box = el('div', 'sk'); box.setAttribute('aria-hidden', 'true'); box.append(el('div', 'sk-url', s.url));
  const tabs = el('div', 'sk-tabs'); for (const t of s.tabs) tabs.append(el('span', t === s.on ? 'on' : '', t));
  const body = el('div', 'sk-body'), side = el('div', 'sk-side'), rows = el('div', 'sk-rows');
  for (const t of s.side) side.append(el('span', t === s.sideOn ? 'on' : '', t));
  for (const r of s.rows) { const d = el('div', r.mark ? 'mark' : ''); d.append(el('span', '', tx(r.t)), el('b', '', tx(r.v))); if (r.mark) d.append(el('em', '', tx('◀ burada'))); rows.append(d); }
  if (s.side.length) body.append(side); body.append(rows); box.append(tabs, body); return box;
}
export function buildGuides(form) {
  for (const [name, g] of Object.entries(GUIDE)) {
    const label = form.elements[name].closest('label'), d = el('details', 'guide'); d.id = `guide-${name}`;
    d.append(el('summary', '', tx('Bunu nereden bulurum?')));
    const path = el('p', 'path'); g.path.forEach((p, i) => { if (i) { const a = el('span', 'sep', '›'); path.append(a); } path.append(el('b', '', tx(p))); });
    const steps = el('ol'); for (const s of g.steps) steps.append(el('li', '', tx(s)));
    const link = el('a', 'go', tx('{x} sayfasını aç ↗', { x: g.site })); link.href = g.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    d.append(path, sketch(g.sketch), steps); for (const n of g.notes ?? []) d.append(el('p', 'note', tx(n)));
    for (const [t, u] of g.links ?? []) { const a = el('a', 'go', `${t} ↗`); a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; d.append(a, ' '); }
    d.append(link, el('small', '', tx('Çizim temsilidir; sitenin görünümü değişmiş olabilir.'))); label.after(d);
    d.addEventListener('toggle', () => { if (d.open) for (const o of form.querySelectorAll('.guide')) if (o !== d) o.open = false; });
  }
}
export function openGuide(name) { const d = document.getElementById(`guide-${name}`); if (!d) return; d.open = true; d.scrollIntoView({ block: 'nearest' }); }
// Finder'dan veya Terminal'den yapıştırılan yolun tırnak ve kaçışlarını temizler.
export const cleanPath = s => s.trim().replace(/^file:\/\//, '').replace(/^(['"])(.*)\1$/, '$2').replace(/\\ /g, ' ');
export const keyIdFrom = p => /(?:^|\/)AuthKey_([A-Z0-9]{10})\.p8$/.exec(cleanPath(p))?.[1] ?? '';
export function hint(name, v, all) {
  v = v.trim(); if (!v) return '';
  if (name === 'p8Path') { const p = cleanPath(v); return /(^|\/)SubscriptionKey_/.test(p) ? tx('Bu, uygulama içi satın alma anahtarı. Adı AuthKey_ ile başlayan dosya gerekiyor.') : /(^|\/)ApiKey_/.test(p) ? tx('Bu dosya “Individual” anahtara benziyor; o tür satış raporlarını okuyamaz. “Team Keys” altından alınan AuthKey_… dosyası gerekiyor.') : !/\.p8$/.test(p) ? tx('Dosya yolu .p8 ile bitmeli.') : !globalThis.KAZANC_APP && !/^(~\/|\/[^/]+\/)/.test(p) ? tx('Yalnızca dosya adı yetmez; yolun tamamını yapıştırın.') : ''; }
  if (name === 'keyId') { const k = keyIdFrom(all.p8Path || ''); return k && k !== v ? tx('Dosya adındaki Key ID farklı: {k}', { k }) : !/^[A-Z0-9]{10}$/.test(v) ? tx('Key ID genellikle büyük harf ve rakamlardan oluşan 10 karakterdir.') : ''; }
  if (name === 'issuerId') return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v) ? '' : tx('Issuer ID tirelerle ayrılmış 36 karakter olmalı.');
  if (name === 'clientId') return /\.apps\.googleusercontent\.com$/.test(v) ? '' : tx('Google Client ID “.apps.googleusercontent.com” ile bitmeli.');
  if (name === 'vendor') return /^\d{5,12}$/.test(v) ? '' : tx('Vendor numarası yalnızca rakamlardan oluşur.');
  if (name === 'rcApiKey') return /^(appl|goog|amzn)_/.test(v) ? tx('Bu genel (public) anahtara benziyor; V2 Secret anahtarı (sk_…) gerekiyor.') : '';
  if (name === 'stripeKey') return /^pk_/.test(v) ? tx('Bu genel (publishable) anahtar; salt okuma “rk_live_…” anahtarı gerekiyor.') : '';
  return '';
}
export function guideFor(source, msg) {
  if (source === "admob") return /Client|API açık değil/.test(msg) ? 'clientId' : null;
  if (source === 'unity') return /404|core ID/.test(msg) ? 'orgId' : /40[013]/.test(msg) ? 'apiKey' : null;
  if (source === 'revenuecat') return /404|Project ID/.test(msg) ? 'rcProjectId' : /40[013]/.test(msg) ? 'rcApiKey' : null;
  if (source === 'stripe') return /40[13]/.test(msg) ? 'stripeKey' : null;
  if (source === 'applovin') return /40[13]/.test(msg) ? 'applovinKey' : null;
  if (source === 'lemon') return /40[13]/.test(msg) ? 'lemonKey' : null;
  if (source === 'paddle') return /40[13]/.test(msg) ? 'paddleKey' : null;
  return /403|\.p8\) okunamadı|geçerli bir \.p8/.test(msg) ? 'p8Path' : /401/.test(msg) ? 'keyId' : /\(400\)|vendor/i.test(msg) ? 'vendor' : null;
}
