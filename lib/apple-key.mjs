// Apple anahtarıyla imzalama. Uygulamada yerine app/web/apple-key.mjs geçer: anahtar Anahtar Zinciri'nden çıkmaz.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import { SourceError } from './util.mjs';

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');

export function makeToken({ keyId, issuerId }, pem, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const body = `${b64({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${b64({ iss: issuerId, iat, exp: iat + 900, aud: 'appstoreconnect-v1' })}`;
  // Apple ham r||s imzası ister; Node'un varsayılanı DER'dir.
  const sig = crypto.sign('sha256', Buffer.from(body), { key: pem, dsaEncoding: 'ieee-p1363' });
  return `${body}.${sig.toString('base64url')}`;
}

export async function readToken(cfg, now) {
  let pem;
  try { pem = await fs.readFile(cfg.p8Path.replace(/^~(?=\/)/, os.homedir()), 'utf8'); }
  catch { throw new SourceError('Apple anahtar dosyası (.p8) okunamadı. Ayarlardaki dosya yolunu kontrol edin.'); }
  try { return makeToken(cfg, pem, now); }
  catch { throw new SourceError('Apple anahtar dosyası geçerli bir .p8 değil.'); }
}
