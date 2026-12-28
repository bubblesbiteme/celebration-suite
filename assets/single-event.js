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
      day:'/event-day.html'+query
    };
  }
  const sections=[
    ['My celebration',['overview','planning','timeline','financials','appointments']],
    ['Guest experience',['invitations','guests','guest-photos','registration']],
    ['Design & setup',['design','floorplan','inventory','vendors']],
    ['Planning tools',['documents','questionnaires','approvals','reminders','notes','messages','ai','eventbook','activity','settings']]
  ];
  function navigation(allowed,current,label,id) {
    const links=hostLinks(id);
    const names={guests:'Guests & messages',invitations:'Invitations & RSVPs','guest-photos':'Photo QR & gallery'};
    const item=k=>{
      const text=names[k]||label(k);
      if(k==='invitations')return `<a class="host-link" href="${links.invitations}">${text}</a>`;
      const attributes=`class="host-link" data-tab="${k}"${current===k?' aria-current="page"':''}`;
      return k==='guest-photos' ? `<a ${attributes} href="${links.photos}">${text}</a>` :
        `<button type="button" ${attributes}>${text}</button>`;
    };
    const groups=sections.map(([title,keys])=>{
      const shown=keys.filter(k=>allowed.includes(k==='invitations'?'guests':k));
      return shown.length ? `<div class="host-nav-group"><strong>${title}</strong>${shown.map(item).join('')}</div>` : '';
    }).join('');
    return `<button type="button" class="host-sections" aria-controls="hostTools" aria-expanded="false">
        <span>☰ &nbsp; Sections</span><b>${names[current]||label(current)}</b></button>
      <div id="hostTools">${groups}<a class="host-link host-day" href="${links.day}">Event day ↗</a></div>`;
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
  function overview(data,id,progress,esc,fmt) {
    const links=hostLinks(id),tasks=data.tasks||[],guests=data.guests||[];
    const open=tasks.filter(t=>t.status!=='completed');
    const next=open.slice().sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999'))[0];
    const attending=guests.filter(g=>(g.response||g.rsvp_status)==='attending').reduce((n,g)=>n+Math.max(1,Number(g.attending_count)||Number(g.party_size)||1),0);
    const choices=[
      [links.invitations,'Invitations & RSVPs','Choose a design, invite guests and track replies.','M3 5H21V19H3ZM3 6L12 13L21 6'],
      [links.photos,'Guest photo QR','Create a QR code for uploads and view your gallery.','M2 6H7L9 3H15L17 6H22V20H2ZM16 13A4 4 0 1 1 8 13A4 4 0 1 1 16 13'],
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
    return `<div class="host-stats">${stats.map(([go,value,label])=>`<button data-go="${go}"><strong>${value}</strong>${label}</button>`).join('')}</div>
      <section class="host-overview"><h2>Plan your celebration</h2>
        <div class="host-choices">${choices.map(c=>action(...c)).join('')}</div>
        <div class="host-next"><div><span class="host-kicker">${next?'Next on your checklist':'Your checklist'}</span>
          <h3>${next?esc(next.title||next.name||'Upcoming task'):tasks.length?'All tasks complete':'What would you like to do first?'}</h3>
          ${next?.due_date?`<p>Due ${esc(fmt(next.due_date))}</p>`:''}</div>
          <button type="button" data-go="planning">${tasks.length?'View checklist':'Add a task'}</button></div>
      </section>`;
  }
  root.CSSingleEvent={destination,eventUrl,apply,hostLinks,navigation,countdown,hero,overview};
})(typeof window==='undefined'?globalThis:window);
