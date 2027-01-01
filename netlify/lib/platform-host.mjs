export const normalize = host => host.toLowerCase().replace(/\.$/, '');
const sharedHosts = new Set([
  'sageandcelebration.com', 'www.sageandcelebration.com',
  'planner.sageandcelebration.com', 'www.planner.sageandcelebration.com',
  'localhost', '127.0.0.1', '[::1]'
]);

export function isSharedHost(hostname, siteUrl) {
  const host = normalize(hostname);
  if (sharedHosts.has(host) || host.endsWith('.netlify.app')) return true;
  const configured = siteUrl?.trim().replace(/^['"]|['"]$/g, '');
  if (!configured) return false;
  try {
    return host === normalize(new URL(configured).hostname);
  } catch {
    return false;
  }
}
