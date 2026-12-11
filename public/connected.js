import { tx } from './i18n.js';
// Google izninden sonra tarayıcıda açılan sayfa. Yalnızca bilinen kodlar yazıya çevrilir.
const e = new URLSearchParams(location.search).get('error');
const why = { denied: tx('İzin verilmedi. Panele dönüp yeniden deneyebilirsiniz.'), state: tx('Bu bağlantının süresi dolmuş. Panele dönüp yeniden deneyin.'), account: tx('Bu Google hesabında AdMob hesabı bulunamadı.'), api: tx('Google projenizde AdMob API açık değil. Açıp birkaç dakika sonra yeniden deneyin.'), client: tx('Google, Client ID veya Client Secret bilgisini kabul etmedi.'), other: tx('Google ile bağlantı tamamlanamadı. Panele dönüp yeniden deneyin.') };
document.getElementById('c-title').textContent = e ? tx('AdMob bağlanamadı') : tx('AdMob bağlandı');
document.getElementById('c-text').textContent = e ? why[Object.hasOwn(why, e) ? e : 'other'] : tx('Bu sayfayı kapatıp panele dönebilirsiniz.');
