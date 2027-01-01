(() => {
  const host = location.hostname.toLowerCase().replace(/\.$/, '');
  const platform = /^(www\.)?(planner\.)?sageandcelebration\.com$|\.netlify\.app$|^(localhost|127\.0\.0\.1|\[::1\])$/i;
  const context = {resolve, inject, isPlatform:platform.test(host)};
  let lookup;
  async function fetchTenant() {
    if (context.isPlatform) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch('/.netlify/functions/tenant-domain-resolve', {
        cache:'no-store', signal:controller.signal
      });
      if (!response.ok) return null;
      const data = await response.json();
      if (data.platform === true) context.isPlatform = true;
      if (data.domain?.hostname === host && data.tenant?.id && data.tenant.slug) {
        window.CSCustomDomainTenant = data.tenant;
        return data.tenant;
      }
    } catch { /* An unavailable mapping must never select a different business. */ }
    finally { clearTimeout(timer); }
    return null;
  }
  function resolve() {
    return lookup ||= fetchTenant();
  }
  async function inject() {
    const tenant = await resolve();
    if (!tenant) return;
    const q = new URLSearchParams(location.search);
    if (!q.get('tenant') && !q.get('token')) {
      q.set('tenant', tenant.slug);
      location.replace(location.pathname + '?' + q.toString() + location.hash);
    }
  }
  window.CSCustomDomain = context;
  // Booking and rental pages still need the query parameter. Client sign-in
  // resolves the domain itself so the website button stays at the bare URL.
  if (!document.querySelector('meta[name="cs-page"][content="client-login"]')) inject();
})();
