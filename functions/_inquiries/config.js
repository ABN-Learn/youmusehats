import {smtpReady} from './smtp.js';
export const GA_PROPERTY = '565829690';
export const GA_MEASUREMENT = 'G-GTYXBMGHDS';
export const PRODUCTION_ORIGIN = 'https://youmusehats.com';
export function publicSettings(env = {}) {
  return {
    propertyId: GA_PROPERTY,
    measurementId: GA_MEASUREMENT,
    // The owner explicitly confirmed continued use of this existing ID.
    // Dashboard property-to-stream verification is tracked separately.
    analyticsEnabled: env.GA4_DISABLE !== 'true',
    analyticsVerified: env.GA4_VERIFIED_MEASUREMENT_ID === GA_MEASUREMENT,
    emailEnabled: env.INQUIRY_EMAIL_ENABLED === 'true' &&
      Boolean((env.INQUIRY_TRANSPORT === 'aliyun_smtp' ? smtpReady(env) : env.RESEND_API_KEY) && env.TURNSTILE_SECRET_KEY && env.TURNSTILE_SITE_KEY &&
      env.INQUIRY_GUARD && /^[a-z0-9._+-]+@youmusehats\.com$/i.test(env.INQUIRY_FROM_EMAIL || '')),
    turnstileSiteKey: env.TURNSTILE_SITE_KEY || '',
    facebook: approvedSocial(env.YOUMUSE_FACEBOOK_URL, 'facebook.com'),
    instagram: approvedSocial(env.YOUMUSE_INSTAGRAM_URL, 'instagram.com'),
  };
}
function approvedSocial(value, domain) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || ![domain, 'www.' + domain].includes(url.hostname) ||
        url.username || url.password || url.port || !url.pathname.replaceAll('/', '')) return '';
    return url.href;
  } catch { return ''; }
}
