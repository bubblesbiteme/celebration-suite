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
  // Use the signed-in owner's event throughout. Client and preview tokens are
  // deliberately absent from all host links, including deep links.
  function hostLinks(id) {
    const query='?event_id='+encodeURIComponent(id);
    return {
      invitations:'/guests.html'+query+'#invitations',
      guests:'/guests.html'+query,
      photos:'/guest-photos.html'+query+'#qr',
      album:'/guest-photos.html'+query+'#photos',
      day:'/event-day.html'+query
    };
  }
  const sections=[
    ['My celebration',['overview','planning','timeline','financials','appointments']],
    ['Guest experience',['invitations','guests','guest-photos','registration']],
    ['Design & setup',['design','floorplan','inventory','vendors']],
    ['Planning tools',['documents','questionnaires','approvals','reminders','notes','messages','ai','eventbook','activity','settings'],true]
  ];
  // A presentation preference, separate from the professional account switch.
  function hostPreference(id) {
    const key='celebration_suite_host_diy:'+id;
    let guided=true;
    try { guided=root.localStorage.getItem(key)!=='off'; } catch {}
    return {
      get guided(){return guided},
      toggle(){
        guided=!guided;
        try {root.localStorage.setItem(key,guided?'on':'off')} catch {return false}
        return true;
      }
    };
  }
  const names={guests:'Guests & messages',invitations:'Invites & RSVPs','guest-photos':'Guest photo QR'};
  function hostGroups(allowed,current,label,id,directory=false) {
    const links=hostLinks(id);
    const item=k=>{
      const text=names[k]||label(k);
      if(k==='invitations')return `<a class="host-link" href="${links.invitations}">${text}</a>`;
      const attributes=`class="host-link" ${directory?'data-go':'data-tab'}="${k}"${current===k?' aria-current="page"':''}`;
      return k==='guest-photos' ? `<a ${directory?'class="host-link"':attributes} href="${links.photos}">${text}</a>` :
        `<button type="button" ${attributes}>${text}</button>`;
    };
    return sections.map(([title,keys,foldable])=>{
      const shown=keys.filter(k=>allowed.includes(k==='invitations'?'guests':k) && !(directory&&k==='overview'));
      if(!shown.length)return '';
      const items=shown.map(item).join('');
      if(!directory && foldable){
        return `<details class="host-more-tools"><summary>More planning tools</summary><div class="host-nav-group"><strong>${title}</strong>${items}</div></details>`;
      }
      return `<div class="host-nav-group"><strong>${title}</strong>${items}</div>`;
    }).join('');
  }
  function navigation(allowed,current,label,id) {
    const groups=hostGroups(allowed,current,label,id);
    return `<button type="button" class="host-sections" aria-controls="hostTools" aria-expanded="false">
        <span>☰ &nbsp; Sections</span><b>${names[current]||label(current)}</b></button>
      <div id="hostTools">${groups}<a class="host-link host-day" href="${hostLinks(id).day}">Event day ↗</a></div>`;
  }
  function directory(allowed,label,id) {
    return `<section class="host-directory"><h2>All event tools</h2>
      <div class="host-directory-grid">${hostGroups(allowed,null,label,id,true)}</div>
      <a class="host-link host-day" href="${hostLinks(id).day}">Event day ↗</a></section>`;
  }
  function countdown(date,now=new Date()) {
    if(!date)return '';
    const day=Date.parse(date+'T00:00:00Z');
    if(!Number.isFinite(day))return '';
    const days=Math.round((day-Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))/86400000);
    const unit=Math.abs(days)===1?'day':'days';
    return `<div class="host-countdown"><strong>${days===0?'Today':Math.abs(days)}</strong>${days===0?'':`<span>${unit} ${days<0?'ago':'to go'}</span>`}</div>`;
  }
  function hero(booking,date,formatted,esc,overview) {
    return `<div><span class="host-kicker">My planning portal</span>
      <h1>${esc(booking.package_name||booking.event_name||'My celebration')}</h1>
      <p>${esc(formatted)}${booking.venue?' &nbsp;·&nbsp; '+esc(booking.venue):''}</p></div>
      ${overview?countdown(date):''}`;
  }
  function shortcuts(id,current='overview',showCode=false) {
    const links=hostLinks(id);
    return `<div class="event-essentials">
      <nav class="event-shortcuts" aria-label="Event shortcuts">
        <a href="${links.invitations}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 5h20v14H2ZM2 6l10 8L22 6"/></svg>Invites</a>
        <a href="${links.photos}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4m-7 0v4h3m4-7v1m0 5v1"/></svg>Guest photo QR</a>
        <a href="${eventUrl(id)}&amp;tab=ai" ${current==='ai'?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4Q10 13 2 14Q10 15 10 23Q11 15 19 14Q11 13 10 4ZM18 1V9M14 5H22"/></svg>AI Assistant</a>
      </nav>
      ${showCode?`<div class="event-photo" data-event-qr>
        <div data-qr-image></div>
        <div><h2>Guest photo QR</h2>
          <p role="status" data-qr-status>Loading your photo code…</p>
          <div data-qr-actions></div>
          <div class="event-photo-links">
            <a href="${links.album}">View guest photos</a>
            <a href="${links.photos}">QR code &amp; print sign</a>
          </div>
        </div>
      </div>`:''}
    </div>`;
  }
  function overview(data,id,progress,esc,fmt) {
    const links=hostLinks(id),tasks=data.tasks||[],guests=data.guests||[];
    const open=tasks.filter(t=>t.status!=='completed');
    const next=open.slice().sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999'))[0];
    const attending=guests.filter(g=>(g.response||g.rsvp_status)==='attending').reduce((n,g)=>n+Math.max(1,Number(g.attending_count)||Number(g.party_size)||1),0);
    const choices=[


      ['design','Inspiration board','Collect ideas and arrange your favorite looks.','M3 3H12V12H3ZM15 3H21V8H15ZM15 11H21V21H15ZM3 15H12V21H3Z'],
      ['floorplan','Floor plan','Arrange tables and assign seats.','M3 3H21V21H3ZM3 13H9M13 13H21M13 13V8M13 17V21']
    ];
    const action=(target,title,copy,path)=>{
      const url=target.startsWith('/');
      return `<${url?'a':'button type="button"'} class="host-choice" ${url?'href':'data-go'}="${target}">
        <svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/></svg>
        <strong>${title}</strong><span>${copy}</span></${url?'a':'button'}>`;
    };
    const stats=[['planning',progress+'%','Planning progress'],['planning',open.length,'Open tasks'],
      ['guests',guests.length,'Guest list entries'],['guests',attending,'Attending']];
    return `${shortcuts(id,'overview',true)}<div class="host-stats">${stats.map(([go,value,label])=>`<button data-go="${go}"><strong>${value}</strong>${label}</button>`).join('')}</div>
      <section class="host-overview"><h2>Plan your celebration</h2>
        <div class="host-choices">${choices.map(c=>action(...c)).join('')}</div>
        <div class="host-next"><div><span class="host-kicker">${next?'Next on your checklist':'Your checklist'}</span>
          <h3>${next?esc(next.title||next.name||'Upcoming task'):tasks.length?'All tasks complete':'What would you like to do first?'}</h3>
          ${next?.due_date?`<p>Due ${esc(fmt(next.due_date))}</p>`:''}</div>
          <button type="button" data-go="planning">${tasks.length?'View checklist':'Add a task'}</button></div>
      </section>`;
  }
  root.CSSingleEvent={destination,eventUrl,apply,hostLinks,hostPreference,directory,navigation,countdown,hero,shortcuts,overview};
})(typeof window==='undefined'?globalThis:window);
