(function(){
  const keySites={
    openai:'https://platform.openai.com/api-keys',
    anthropic:'https://platform.claude.com/keys/api-keys',
    gemini:'https://aistudio.google.com/apikey',
    xai:'https://console.x.ai/team/default/api-keys'
  };
  // Never store credentials in page state, URLs, local storage or drafts.
  function mount(root,api,options={}) {
    const client=Boolean(options.client);
    const ask=options.form;
    const submit=ask.querySelector('button[type=submit],#aiSubmitButton');
    const question=ask.querySelector('textarea');
    root.innerHTML=`<div class="ai-top">
        <div><small>Personal connection</small><h2>Use your own AI</h2></div>
        <span data-current>Checking your connection…</span>
      </div>
      <p data-notice role="status"></p>
      <details hidden>
        <summary>Connect an AI provider</summary>
        <form data-setup autocomplete="off">
          <label>1. Choose a provider<select data-provider></select></label>
          <p><a data-keysite target="_blank" rel="noopener noreferrer">Create an API key ↗</a> on your provider’s website. Sign in, create a key and copy it. API access may need separate billing, even with a paid chat subscription.</p>
          <label>2. Paste your API key<input data-secret type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false" required minlength="8" maxlength="2048" placeholder="Paste your private key here"></label>
          <p>Use an API key, never your account password. We encrypt the key on the server for your login across events in this workspace.</p>
          <label>3. Model ID (optional)<input data-model autocomplete="off" spellcheck="false" autocapitalize="off" maxlength="128"></label>
          <p>Leave this blank for <b data-suggested></b>. Enter a different text model ID only if your provider requires it.</p>
          <div class="ai-connect-actions"><button type="submit">Test &amp; connect</button>
          <span>Testing sends a short message without event details. Your provider may charge for the test and future questions.</span></div>
        </form>
      </details>
      <button data-disconnect hidden type="button">Disconnect my key</button>
      <button data-retry hidden type="button">Retry connection check</button>
      <p class="ai-privacy"></p>`;
    const el=s=>root.querySelector(s);
    const setup=el('[data-setup]'),provider=el('[data-provider]'),model=el('[data-model]'),secret=el('[data-secret]');
    const details=el('details'),disconnect=el('[data-disconnect]'),retry=el('[data-retry]'),notice=el('[data-notice]');
    // The portal reuses the form across sections. Ignore late responses
    // from the prior panel, including after a switch back to AI.
    const mounted=()=>root.isConnected && root.contains(setup);
    let info,busy=false;
    function message(text,failed=false) {
      notice.textContent=text;
      notice.classList.toggle('ai-failed',failed);
    }
    function setBusy(value) {
      if(!mounted())return;
      busy=value;
      root.setAttribute('aria-busy',String(value));
      for(const control of [...setup.elements,disconnect,retry])control.disabled=value;
      submit.disabled=value||!info?.active||!info.enabled;
    }
    function select() {
      secret.value='';model.value='';
      const selected=info.providers.find(p=>p.id===provider.value);
      model.placeholder=selected.model;
      el('[data-suggested]').textContent=selected.model;
      el('[data-keysite]').href=keySites[selected.id];
      el('[data-keysite]').textContent='Get an API key from '+selected.label+' ↗';
    }
    function update(data) {
      info=data;
      const active=info.active,personal=active?.personal;
      const selected=data.providers.find(p=>p.id===active?.provider);
      provider.replaceChildren(...data.providers.map(p=>new Option(p.label,p.id)));
      if(selected)provider.value=active.provider;
      select();
      el('[data-current]').textContent=active?
        (personal?'My key':'Workspace AI')+' · '+selected.label+' · '+active.model:'No AI connected';
      details.hidden=!data.enabled;
      details.open=!active&&data.enabled;
      el('summary').textContent=personal?'Change provider or replace key':'Connect an AI provider';
      disconnect.hidden=!personal&&!data.broken;
      retry.hidden=true;
      ask.dataset.connection=active?.version||'';
      el('.ai-privacy').textContent=client
        ? 'Only your question and any details you choose below go to your provider. Responses stay on this page until you leave or reload.'
        : 'Your question and the event details allowed under AI controls go to the selected provider. Responses are saved in this event’s workspace. Review drafts before sharing.';
      if(client) {
        const opt=ask.querySelector('[name=includeEvent]');
        opt.checked=false;
        opt.closest('label').hidden=!info.shareEvent;
        opt.disabled=!info.shareEvent;
      }
      if(!info.enabled)message('AI is turned off or this event is locked.',true);
      else if(info.broken)message('Your saved key could not be read. Reconnect or disconnect your key.',true);
    }
    async function request(body) {
      if(busy)return;
      setBusy(true);
      message(body.action==='connect'?'Checking the key with your provider…':'');
      try{
        const data=await api(body);
        if(!mounted())return;
        update(data);
        if(info.enabled&&!info.broken){
          if(body.action==='connect')message('Connected. You can ask a question below.');
          if(body.action==='disconnect')message('Personal key removed.'+(info.active?' Future questions will use workspace AI.':''));
        }
      }catch(e){
        if(!mounted())return;
        retry.hidden=false;
        message(e.message||'Check your connection and try again.',true);
      }finally{setBusy(false)}
    }
    provider.onchange=select;
    details.ontoggle=()=>{if(!details.open)secret.value=''};
    setup.onsubmit=e=>{
      e.preventDefault();
      if(busy)return;
      const apiKey=secret.value.trim();
      secret.value='';
      request({action:'connect',provider:provider.value,apiKey,model:model.value.trim()});
    };
    disconnect.onclick=()=>{
      if(confirm('Remove your personal AI key for all events in this workspace?'+(info.platform?' Workspace AI will be available.':'')))request({action:'disconnect'});
    };
    retry.onclick=()=>request({action:'connection'});
    if(client) {
      ask.onsubmit=async e=>{
        e.preventDefault();
        if(busy || !info?.active || !info.enabled)return;
        const answer=ask.querySelector('[data-answer]');
        answer.textContent='Working on your question…';
        setBusy(true);
        try{
          const result=await api({action:'ask',connectionVersion:info.active.version,
            prompt:question.value,includeEvent:ask.elements.includeEvent.checked});
          if(mounted())answer.textContent=result.answer;
        }catch(error){if(mounted())answer.textContent=error.message}
        finally{setBusy(false)}
      };
    }
    request({action:'connection'});
  }
  window.CSPersonalAI={mount};
})();
