function readyPortal(row) {
  const host=row?.hostname;
  if (typeof host!=='string' || !['verified','provisioned'].includes(row.status) ||
      !row.dns_verified_at || row.https_ok!==true || !row.last_diagnostic_at) return false;
  const labels=host.split('.');
  if (host.length>253 || labels.length<2 || /^(?:\d+|0x[0-9a-f]*)$/i.test(labels.at(-1)) ||
      !labels.every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))) return false;
  try {
    return new URL('https://'+host).hostname===host.toLowerCase();
  } catch { return false }
}

// Both planner screens use the same order and readiness checks for website links.
export async function loadPortalAddresses() {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try {
    const response=await fetch('/.netlify/functions/custom-domains',{
      credentials:'same-origin', cache:'no-store', signal:controller.signal
    });
    if (!response.ok) throw Error('Portal addresses unavailable');
    const {domains}=await response.json();
    if (!Array.isArray(domains)) throw Error('Invalid portal addresses');
    const hosts=[...new Set(domains.filter(readyPortal).map(row=>row.hostname.toLowerCase()))];
    return {hosts,hasDomains:domains.length>0};
  } finally {
    clearTimeout(timer);
  }
}
