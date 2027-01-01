(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const forms = [...document.querySelectorAll('#brandSetup form')];
  const brandForm = byId('settingsForm');
  const {DEFAULTS, normalize, apply} = window.CSBrand;
  const colors = ['primary', 'secondary', 'accent', 'heading_text', 'body_text', 'button_text'];
  const palettes = [
    ['Eucalyptus', '#416356', '#233E35', '#DDB979', '#243D35', '#43504C', '#FFFFFF'],
    ['Rosewood', '#823B55', '#462937', '#E4A8A3', '#48283A', '#5A454E', '#FFFFFF'],
    ['Harbor', '#21587A', '#152E48', '#7DC8CE', '#132D44', '#364A57', '#FFFFFF'],
    ['Marigold', '#F3C264', '#3E3330', '#C16337', '#3E3330', '#52443F', '#281C10']
  ];
  const serviceNames = {resend:'Resend',smtp:'SMTP',telnyx:'Telnyx',stripe:'Stripe'};
  const saved = new Map();
  const pending = new Map();
  let tenant, integrations, logoState, logoTimer, previewMode = 'portal';
  const field = name => brandForm.elements.namedItem(name);
  const hex = value => /^#?[a-f\d]{6}$/i.test(value.trim()) ? '#'+value.trim().replace('#','').toUpperCase() : '';
  const format = (name, value) => colors.includes(name) ? hex(value) || value : name === 'smtp_pass' ? value : value.trim();
  function read(form) {
    if (pending.has(form)) return pending.get(form);
    return Object.fromEntries([...new FormData(form)].map(([name,value])=>[name,format(name,value)]));
  }
  function changed(form) {
    if (!saved.has(form) || pending.has(form)) return false;
    const current = read(form), initial = saved.get(form);
    return Object.keys(current).some(key=>current[key] !== initial[key]);
  }
  function message(el, text, error=false) {
    el.textContent = text;
    el.classList.toggle('bad', error);
  }
  const status = form => form.querySelector('.save-row [role="status"]');
  function setColors(values) {
    for (const name of colors) {
      const pair = field(name);
      pair.value = hex(values[name]) || DEFAULTS[name];
      pair.previousElementSibling.value = pair.value;
    }
  }
  function paletteColors(values) {
    return Object.fromEntries(colors.map((key,i)=>[key,values[i+1]]));
  }
  for (const palette of palettes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    for (const swatch of palette.slice(1,4)) {
      const dot = document.createElement('span');
      dot.style.backgroundColor = swatch;
      btn.append(dot);
    }
    const name = document.createElement('strong');
    name.textContent=palette[0];
    btn.append(name);
    btn.onclick = () => {setColors(paletteColors(palette)); edited(brandForm)};
    byId('palettes').append(btn);
  }
  byId('resetBrand').onclick = () => {setColors(DEFAULTS); edited(brandForm)};
  function luminance(color) {
    const components = color.slice(1).match(/../g).map(v=>{
      const n = parseInt(v,16)/255;
      return n <= .04045 ? n/12.92 : ((n+.055)/1.055)**2.4;
    });
    return components[0]*.2126 + components[1]*.7152 + components[2]*.0722;
  }
  function ratio(a,b) {
    const x=luminance(a), y=luminance(b);
    return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
  }
  function checkContrast(b) {
    const white='#FFFFFF', dark='#19191B', suggestions={};
    const issues = [];
    for (const [name,label] of [['heading_text','headings'],['body_text','body text'],['secondary','email header']]) {
      if (ratio(b[name], white)<4.5) {
        issues.push(label);
        suggestions[name]=name==='secondary' ? DEFAULTS.secondary : DEFAULTS[name];
      }
    }
    if (ratio(b.button_text,b.primary)<4.5) {
      issues.push('button text');
      suggestions.button_text = ratio(dark,b.primary)>=4.5 ? dark : ratio(white,b.primary)>=4.5 ? white : '#000000';
    }
    byId('contrast').hidden = !issues.length;
    byId('contrastText').textContent = 'These may be hard to read in the sample — '+issues.join(', ')+'. Try a stronger contrast before saving.';
    byId('fixText').onclick = () => {setColors({...b,...suggestions}); edited(brandForm)};
  }
  const logoUrl = byId('logoUrl');
  function validUrl(url) {
    if (/[\s"<>\\]/.test(url)) return false;
    if (/^\/(?!\/)/.test(url)) return true;
    try {
      const u=new URL(url);
      return u.protocol==='https:' && !u.username && !u.password;
    } catch { return false }
  }
  function previewLogo(delay=0) {
    clearTimeout(logoTimer);
    const url=logoUrl.value.trim(), feedback=byId('logoFeedback');
    const setImage = src => {byId('previewLogo').src=src; byId('logoPreview').src=src};
    byId('removeLogo').hidden=!url;
    setImage(DEFAULTS.logo_url);
    logoState = url ? 'checking' : 'default';
    message(feedback,'');
    if (!url) return;
    if (!validUrl(url)) {
      logoState='invalid';
      message(feedback,'Paste a direct image address starting with https:// or choose a file above.',true);
      return;
    }
    const probe=new Image();
    probe.referrerPolicy='no-referrer';
    probe.onload=()=>{
      if (logoUrl.value.trim()!==url) return;
      logoState='ready';
      setImage(url);
      message(feedback,url===saved.get(brandForm)?.logo_url ? '' : 'Logo ready to preview. Choose Save branding to use it.');
    };
    probe.onerror=()=>{
      if (logoUrl.value.trim()!==url) return;
      logoState='invalid';
      message(feedback,'The logo could not be displayed. Choose a file or check that the link opens without signing in.',true);
    };
    message(feedback,'Checking logo…');
    logoTimer=setTimeout(()=>{probe.src=url},delay);
  }
  function updatePreview() {
    const b=normalize({branding:read(brandForm)});
    const sample=byId('sample');
    for (const name of colors) sample.style.setProperty('--sample-'+name,b[name]);
    const title=byId('businessName').value.trim() || 'Your business';
    byId('previewName').textContent=title;
    byId('sampleSender').textContent=byId('from_name').value.trim() || title;
    byId('sampleState').textContent=(changed(brandForm) || (previewMode==='email' && changed(byId('senderForm')))) ? 'Unsaved' : 'Sample';
    byId('portalSample').hidden=previewMode==='email';
    byId('emailSample').hidden=previewMode==='portal';
    sample.dataset.preview=previewMode;
    document.querySelectorAll('[data-sample]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.sample===previewMode)));
    [...byId('palettes').children].forEach((btn,i)=>btn.setAttribute('aria-pressed',String(colors.every((name,j)=>b[name].toUpperCase()===palettes[i][j+1]))));
    checkContrast(b);
  }
  document.querySelectorAll('[data-sample]').forEach(btn=>btn.onclick=()=>{previewMode=btn.dataset.sample;updatePreview()});
  byId('removeLogo').onclick=()=>{
    logoUrl.value='';
    previewLogo();
    edited(brandForm);
    byId('logoFile').focus();
  };
  byId('logoFile').onchange=async event=>{
    const input=event.target, file=input.files[0], feedback=byId('logoFeedback');
    input.value='';
    if (!file) return;
    if (!['image/png','image/jpeg','image/webp','image/gif','image/svg+xml'].includes(file.type) || file.size>3*1024*1024 || !file.size) {
      message(feedback,'Choose a PNG, JPG, WebP, GIF or SVG file up to 3 MB. Your current logo is unchanged.',true);
      return;
    }
    const controls=[input,logoUrl,byId('removeLogo'),brandForm.querySelector('[data-undo]'),brandForm.querySelector('.save')];
    controls.forEach(c=>c.disabled=true);
    message(feedback,'Uploading your logo…');
    let url;
    try {
      const prep=await WLP.api(brandForm.dataset.logoEndpoint,{method:'POST',body:JSON.stringify({file_name:file.name,mime_type:file.type,size_bytes:file.size})});
      if (!prep.signedUrl || !prep.publicUrl) throw Error();
      const result=await fetch(prep.signedUrl,{method:'PUT',headers:{'content-type':file.type},body:file});
      if (!result.ok) throw Error();
      url=prep.publicUrl;
    } catch {
      message(feedback,'Upload failed. Check your connection and try again, or use a public image link. Your saved logo is unchanged.',true);
    } finally {
      controls.forEach(c=>c.disabled=false);
    }
    if (url) {logoUrl.value=url; previewLogo(); edited(brandForm)}
  };

  function showProvider() {
    const provider=byId('email_provider').value;
    const current=integrations.email?.provider;
    byId('providerFields').hidden=!provider;
    byId('from_email').disabled=!provider;
    for (const id of ['smtp','resend']) {
      const group=byId(id+'Fields');
      group.hidden=group.disabled=provider!==id;
    }
    byId('email_api_key').required=provider==='resend' && current!=='resend';
    byId('keepEmail').hidden=!current || current!==provider;
    byId('switchHelp').hidden=!current || !provider || current===provider;
  }
  function stripeWarning() {
    const key=byId('stripe_secret_key').value.trim();
    const box=byId('stripeWarning');
    box.hidden=!key;
    box.textContent=key.startsWith('sk_live_') ? 'Live key. Saving this key lets invoice checkout accept real payments through this Stripe account.' :
      key.startsWith('sk_test_') ? 'Test key. Saving it replaces any existing key. Invoice checkout will use test mode until you save a live key.' :
      'Check the key type. Use your Stripe secret key.';
  }
  function restore(form) {
    clearFieldError(form);
    form.reset();
    if (form===brandForm) {
      const b=normalize(tenant);
      byId('businessName').value=tenant.business_name||'';
      logoUrl.value=b.has_custom_logo ? b.logo_url : '';
      setColors(b);
    } else if (form.id==='senderForm') {
      byId('from_name').value=tenant.from_name||'';
      byId('reply_to_email').value=tenant.reply_to_email||'';
      byId('senderStatus').textContent=tenant.from_name||tenant.reply_to_email ? 'Customized' : 'Defaults';
    } else {
      const kind=form.closest('details').id, summary=integrations[kind];
      const badge=byId(kind+'Status');
      badge.textContent=summary ? (serviceNames[summary.provider]||'Service') +
        (summary.stripe_mode ? ' · '+summary.stripe_mode : '') +
        (['disabled','failed','error','disconnected','reconnect_required'].includes(summary.status) ? ' · check settings' : ' · saved') : 'Not set up';
      if (kind==='email') {
        byId('email_provider').value=summary?.provider||'';
        for (const id of ['from_email','smtp_host','smtp_port']) byId(id).value=summary?.[id] || (id==='smtp_port'?'587':'');
        showProvider();
      } else if (kind==='sms') {
        byId('sms_from_number').value=summary?.sms_from_number||'';
        byId('sms_api_key').required=!summary;
        byId('keepSms').hidden=!summary;
      } else stripeWarning();
    }
    saved.set(form,read(form));
    if (form===brandForm) previewLogo();
    message(status(form),'');
    updatePreview();
  }
  function clearFieldError(form) {
    const input=form.querySelector('[aria-invalid="true"]');
    if (!input) return;
    input.removeAttribute('aria-invalid');
    input.setAttribute('aria-describedby',input.getAttribute('aria-describedby').split(' ').slice(0,-1).join(' '));
    form.querySelector('.field-error')?.remove();
  }
  function edited(form) {
    if (!saved.has(form) || pending.has(form)) return;
    clearFieldError(form);
    message(status(form),changed(form)?'Unsaved changes':'');
    if (form===brandForm || form.id==='senderForm') updatePreview();
  }
  function reveal(element) {
    for (let p=element;p;p=p.parentElement) if (p.tagName==='DETAILS') p.open=true;
  }
  function jump() {
    const target=byId(location.hash.slice(1));
    if (!target || !byId('brandSetup').contains(target)) return;
    if (target.id==='integrations') byId('email').open=true;
    reveal(target);
    requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));
  }
  window.addEventListener('hashchange',jump);
  document.querySelectorAll('#brandSetup a[href^="#"]').forEach(a=>a.onclick=()=>{if (a.hash===location.hash) jump()});
  function committed(form,data) {
    if (form===brandForm) {
      const {business_name,...appearance}=data;
      tenant.business_name=business_name;
      tenant.branding={...tenant.branding,...appearance};
      if (appearance.logo_url==='') {
        delete tenant.branding.logo;
        delete tenant.logo_url;
      }
      apply(tenant);
      return 'Branding saved. Open “Check your saved brand” in Client preview to review it.';
    }
    if (form.id==='senderForm') {
      Object.assign(tenant,data);
      return 'Sender details saved. Email delivery is a separate setting.';
    }
    // Retain just the public summary. Passwords and keys are cleared on success.
    if (form.id==='emailForm') {
      const {email_provider:provider,from_email,smtp_host,smtp_port}=data;
      integrations.email={provider,from_email,smtp_host,smtp_port};
    } else if (form.id==='smsForm') {
      integrations.sms={provider:'telnyx',sms_from_number:data.sms_from_number.replace(/[ ()-]/g,'')};
    } else {
      integrations.stripe={provider:'stripe',stripe_mode:data.stripe_secret_key.startsWith('sk_test_')?'test':'live'};
    }
    return 'Settings saved. Follow the check below to confirm the service works.';
  }
  async function submit(event) {
    event.preventDefault();
    const form=event.currentTarget, output=status(form), group=form.querySelector('fieldset');
    if (!saved.has(form) || group.disabled || pending.has(form) || form.querySelector('.save').disabled) return;
    clearFieldError(form);
    const data=read(form);
    if (form===brandForm && data.logo_url && data.logo_url!==saved.get(form).logo_url && logoState!=='ready') {
      message(output,logoState==='checking'?'Wait for the logo preview, then save again.':'Check the logo link or choose a different image.',true);
      byId('urlOption').open=true;
      logoUrl.focus();
      return;
    }
    // Preserve legacy logo links untouched when only the palette or name changes.
    if (form===brandForm && data.logo_url===saved.get(form).logo_url) delete data.logo_url;
    pending.set(form,data);
    group.disabled=true;
    message(output,'Saving…');
    let problem;
    try {
      const result=await WLP.api('tenant-settings',{method:'POST',body:JSON.stringify(data)});
      if (result.ok!==true) throw Error();
    } catch (err) {
      problem=err;
    } finally {
      pending.delete(form);
      group.disabled=false;
    }
    if (problem) {
      const key=problem.payload?.field;
      const control=key && form.elements.namedItem(key);
      message(output,problem.status===401 ? 'Your sign-in expired. Sign in again before saving.' :
        control && problem.message ? problem.message : 'Could not confirm this save. Check your connection and try again. Your edits are still here.',true);
      if (control && control.focus) {
        reveal(control);
        const error=document.createElement('p');
        error.id=key+'Error';
        error.textContent=output.textContent;
        error.className='field-error';
        control.closest('.field').append(error);
        control.setAttribute('aria-invalid','true');
        control.setAttribute('aria-describedby',control.getAttribute('aria-describedby')+' '+error.id);
        control.focus();
      }
      return;
    }
    const confirmation=committed(form,data);
    restore(form);
    message(output,confirmation);
    if (form===brandForm) byId('check').open=true;
  }
  forms.forEach(form=>{
    form.onsubmit=submit;
    form.querySelector('[data-undo]').onclick=()=>restore(form);
    form.addEventListener('invalid',e=>reveal(e.target),true);
    form.oninput=({target})=>{
      if (target.id==='logoFile') return;
      if (target===logoUrl) previewLogo(350);
      if (target.type==='color') target.nextElementSibling.value=target.value.toUpperCase();
      if (colors.includes(target.name) && hex(target.value)) target.previousElementSibling.value=hex(target.value);
      if (target.id==='stripe_secret_key') stripeWarning();
      if (target.id==='email_provider') showProvider();
      edited(form);
    };
  });
  byId('email_provider').onchange=()=>{
    for (const id of ['smtp_user','smtp_pass','email_api_key']) byId(id).value='';
    showProvider();
    edited(byId('emailForm'));
  };
  window.addEventListener('beforeunload',e=>{
    if (!pending.size && !forms.some(changed) && !byId('logoFile').disabled) return;
    e.preventDefault();e.returnValue='';
  });
  async function setupLoginLinks(slug) {
    const standard=slug ? location.origin+'/client-login.html?tenant='+encodeURIComponent(slug) : '';
    const choice=byId('loginDomain'), url=byId('websiteLoginUrl'), notice=byId('domainStatus');
    function show(address) {
      byId('websiteLogin').hidden=byId('loginLink').hidden=byId('copyLogin').hidden=!address;
      if (!address) return;
      byId('loginLink').href=byId('openWebsiteLogin').href=url.value=address;
      message(byId('copyStatus'),'');
      message(byId('websiteCopyStatus'),'');
    }
    async function copy(website) {
      const output=byId(website?'websiteCopyStatus':'copyStatus');
      const address=url.value;
      try {
        await navigator.clipboard.writeText(address);
        if (url.value===address) message(output,website?'URL copied. Paste it into your website builder.':'Link copied. Paste it into a private window.');
      } catch {
        if (url.value!==address) return;
        if (website) url.select();
        message(output,website?'Copy the selected URL using your device’s Copy command.':'Right-click or press and hold the sign-in link and choose Copy link.');
      }
    }
    byId('copyLogin').onclick=()=>copy(false);
    byId('copyWebsiteLogin').onclick=()=>copy(true);
    choice.onchange=()=>show(choice.value);
    show(standard);

    // Domain checks must never delay the standard link or block editing the brand.
    let addresses;
    try {
      const {loadPortalAddresses}=await import('/assets/website-login.js');
      addresses=await loadPortalAddresses();
    } catch {
      // The signed-in user may have access to branding but not domain management.
    }
    const hosts=addresses?.hosts || [];
    if (hosts.length) {
      choice.replaceChildren(...hosts.map(host=>new Option(host,'https://'+host)));
      if (standard) choice.add(new Option('Standard sign-in link',standard));
      byId('loginDomainChoice').hidden=choice.options.length<2;
      show(choice.value);
      message(notice,'Open the sign-in page to check your branding before publishing. Only custom addresses that passed the connection test appear here.');
      return;
    }
    const reason=!addresses ? 'We couldn’t check your custom addresses.' : addresses.hasDomains ?
      'Your custom address still needs verification or a successful connection test.' :
      'A custom address like portal.example.com is optional.';
    const fallback='Client portal access needs a sign-in address. Set up a custom address or ask support for your standard link.';
    message(notice,reason+' '+(standard?'You can use your standard link now.':fallback));
    if (!standard) byId('loginHint').textContent=fallback;
  }
  async function load() {
    const notice=byId('loadStatus');
    message(notice,'Loading your saved settings…');
    byId('retry').hidden=true;
    try {
      const data=await WLP.api('tenant-settings?details=1');
      if (!data.tenant || !Array.isArray(data.integrations)) throw Error();
      tenant=data.tenant;
      integrations=Object.fromEntries(data.integrations.map(i=>[i.kind,i]));
      apply(tenant);
      for (const form of forms) {
        form.querySelector('fieldset').disabled=false;
        restore(form);
      }
      setupLoginLinks(tenant.slug);
      notice.hidden=true;
      jump();
    } catch (err) {
      if (err.status===401) {location.replace('/login.html'); return}
      for (const form of forms) form.querySelector('fieldset').disabled=true;
      message(notice,'Your settings couldn’t load. To protect saved details, editing is paused. Check your connection and try again.',true);
      byId('retry').hidden=false;
    }
  }
  byId('retry').onclick=load;
  load();
})();
