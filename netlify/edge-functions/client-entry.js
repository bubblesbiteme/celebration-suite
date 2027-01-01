import {isSharedHost} from '../lib/platform-host.mjs';

// Keep the address on the business's domain. The login page verifies the
// hostname with the server before exposing any sign-in or setup controls.
export const config = {path: ['/', '/index.html']};

export default function clientEntry(request, context) {
  const url = new URL(request.url);
  if (!config.path.includes(url.pathname) || !['GET', 'HEAD'].includes(request.method) ||
      isSharedHost(url.hostname, globalThis.Netlify?.env?.get('SITE_URL'))) {
    return context.next();
  }
  url.pathname = '/client-login.html';
  return url;
}
