// Give a licensed host access through their regular planner session. No client
// login link or public gallery token is needed to enter either planning tool.
(function (root) {
  function resolve(bootstrap, requested) {
    if (bootstrap.license?.plan_type!=='single_event') return null;
    if (!bootstrap.license_active) return false;
    const match = CSSingleEvent.destination(bootstrap);
    const event = match.kind==='event'
      ? bootstrap.events.find(e=>CSSingleEvent.eventUrl(e.id)===match.url)
      : match.kind==='choose' && match.events.find(e=>e.id===requested);
    return event && (!requested || event.id===requested) ? event : false;
  }

  async function open(bootstrap, requested) {
    const event = resolve(bootstrap,requested);
    if (event===false) {
      location.replace('/app.html');
      return null;
    }
    if (!event) return (await WLP.api('events')).events || [];
    CSSingleEvent.apply();
    const url=new URL(location.href);
    url.searchParams.set('event_id',event.id);
    history.replaceState({},'',url);
    // A deployment can rewrite dashboard URLs. Navigation must never block the tool.
    const back=document.querySelector('[data-host-back]');
    if(back){
      back.href=CSSingleEvent.eventUrl(event.id);
      back.textContent='← My event';
    }
    const name=document.querySelector('#biz');
    name.closest('.brand').classList.add('product-brand');
    name.textContent=event.title || 'My event';
    document.querySelector('.brand small').textContent='My event';
    document.querySelectorAll('.cs-nav-dock,.cs-command-trigger').forEach(el=>el.remove());
    // The deep links select a view, so keep the event navigation in sight.
    if (location.hash) window.scrollTo(0,0);
    return [event];
  }

  function error(err) {
    if (err.status===401) return location.replace('/login.html');
    if (err.status===402) return location.replace('/app.html');
    const panel=document.querySelector('main');
    panel.textContent='';
    const text=document.createElement('p');
    text.setAttribute('role','alert');
    text.textContent=err.message || 'Could not open your event.';
    const retry=document.createElement('button');
    retry.className='btn';
    retry.textContent='Try again';
    retry.onclick=()=>location.reload();
    panel.append(text,retry);
  }
  root.HostGuestTools={open,resolve,error};
})(globalThis);
