// Presentation and routing only. The API remains the authority for licenses and access.
(function (root) {
  const eventUrl = id => '/event-workspace.html?id=' + encodeURIComponent(id);
  function destination(bootstrap) {
    if (!bootstrap?.license_active || bootstrap.license?.plan_type !== 'single_event') return {kind:'professional'};
    const {license,events=[]} = bootstrap;
    if (license.event_id) {
      const event = events.find(e => e.id === license.event_id);
      return event ? {kind:'event',url:eventUrl(event.id)} : {kind:'unavailable'};
    }
    const candidates = events.filter(e => e.status !== 'canceled' && (!license.event_date || e.event_date === license.event_date));
    if (candidates.length === 1) return {kind:'event',url:eventUrl(candidates[0].id)};
    if (candidates.length > 1) return {kind:'choose',events:candidates};
    return {kind:bootstrap.can_create_event === true ? 'create' : 'unavailable'};
  }
  function apply() {
    document.documentElement.dataset.csSingleEvent='true';
    document.querySelectorAll('.cs-luxury-mode-wrap,.cs-experience-switcher,.cs-command-backdrop').forEach(e=>e.remove());
  }
  root.CSSingleEvent={destination,eventUrl,apply};
})(typeof window==='undefined'?globalThis:window);
