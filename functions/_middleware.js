import { publicSettings } from './_inquiries/config.js';

// Pages middleware covers existing pages and future generated products/articles.
// It does not rewrite article bodies, metadata, navigation, or public URLs.
export async function onRequest(context) {
  const path = new URL(context.request.url).pathname;
  const response = await context.next();
  if (response.status !== 200 || !response.headers.get('content-type')?.includes('text/html') ||
      /^\/(?:api|admin|admin-preview|templates)(?:\/|$)/.test(path)) return response;
  const settings = JSON.stringify(publicSettings(context.env)).replaceAll('<', '\\u003c');
  const head = `<script type="application/json" id="youmuse-growth-config">${settings}</script>` +
    '<script defer src="/assets/js/inquiry-analytics.js?v=20261205-final"></script>';
  return new HTMLRewriter().on('head', {
    element(element) {
      element.prepend('<script src="/assets/js/traffic-control.js?v=20261205-final"></script>',{html:true});
      element.append(head, { html: true });
    },
  }).transform(response);
}
