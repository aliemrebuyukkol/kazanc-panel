// Uygulamada yerine app/web/hash.mjs geçer.
import crypto from 'node:crypto';
export const sha256hex = s => crypto.createHash('sha256').update(s).digest('hex');
export const sha256url = s => crypto.createHash('sha256').update(s).digest('base64url');
export const randomUrl = n => crypto.randomBytes(n).toString('base64url');
