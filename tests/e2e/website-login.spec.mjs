import {test,expect} from '@playwright/test';

test.use({serviceWorkers:'block'});
const ready={
  hostname:'portal.willow.test', status:'verified', dns_verified_at:'2026-04-10T07:00:00Z',
  https_ok:true, last_diagnostic_at:'2026-04-10T07:15:00Z'
};
async function settings(page,domains,slug='willow') {
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}});
  });
  await page.route('**/.netlify/functions/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if (path.endsWith('/custom-domains')) {
      expect(route.request().method()).toBe('GET');
      return route.fulfill(domains ? {json:{domains}} : {status:403,json:{error:'Forbidden'}});
    }
    return route.fulfill({json:{tenant:{slug,business_name:'Willow Events',branding:{}},integrations:[]}});
  });
  await page.goto('/settings.html#domain');
  await expect(page.locator('#domainStatus')).not.toContainText('Checking');
  await expect(page.locator('#businessName')).toBeEnabled();
  return new URL('/client-login.html?tenant='+encodeURIComponent(slug),page.url()).href;
}

test('Client Login offers only ready portal roots and the standard link', async({page})=>{
  const excluded=[
    {status:'pending'}, {dns_verified_at:null}, {last_diagnostic_at:null}, {https_ok:false}, {https_ok:'true'},
    {hostname:'portal.willow.test@other.test'}, {hostname:'portal.willow.test/path'},
    {hostname:'bad..test'}, {hostname:'127.0.0.1'}
  ].map((overrides,i)=>({...ready,hostname:'unready'+i+'.test',...overrides}));
  const standard=await settings(page,[...excluded,ready,{...ready,status:'provisioned',hostname:'clients.willow.test'}]);
  const url=page.getByLabel('Client Login URL');
  const choice=page.getByLabel('Choose a portal address');
  await expect(choice.locator('option')).toHaveText(['portal.willow.test','clients.willow.test','Standard sign-in link']);
  await expect(url).toHaveValue('https://portal.willow.test');
  for (const address of ['https://clients.willow.test',standard]) {
    await choice.selectOption(address);
    await expect(url).toHaveValue(address);
    await expect(page.locator('#openWebsiteLogin')).toHaveAttribute('href',address);
    await expect(page.locator('#loginLink')).toHaveAttribute('href',address);
    await page.getByRole('button',{name:'Copy URL'}).click();
    expect(await page.evaluate(()=>window.copied)).toBe(address);
  }
  expect(await page.locator('#websiteLogin').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
});

for (const [reason,domains] of [['pending',[{...ready,status:'pending'}]],['denied',null],['empty',[]]]) {
  test('Client Login preserves the standard URL when the domain list is '+reason,async({page})=>{
    const standard=await settings(page,domains,'willow & pine');
    await expect(page.locator('#loginDomain')).toBeHidden();
    await expect(page.locator('#websiteLoginUrl')).toHaveValue(standard);
    await page.getByRole('button',{name:'Copy URL'}).click();
    expect(await page.evaluate(()=>window.copied)).toBe(standard);
  });
}

test('No slug or ready domain leaves no empty link to copy',async({page})=>{
  await settings(page,[],'');
  await expect(page.locator('#websiteLogin')).toBeHidden();
  await expect(page.locator('#domainStatus')).toContainText('Client portal access');
});

for (const available of [true,false]) {
  test('Event website URL and button keep invitations separate '+(available?'with a domain':'on lookup failure'),async({page})=>{
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}});
    });
    let release;
    const pending=new Promise(resolve=>{release=resolve});
    await page.route('**/.netlify/functions/**',async route=>{
      const path=new URL(route.request().url()).pathname;
      if (path.endsWith('/custom-domains')) {
        await pending;
        return route.fulfill(available?{json:{domains:[{...ready,hostname:'bad.test',https_ok:false},ready]}}:{status:403,json:{}});
      }
      if (path.endsWith('/event-workspace')) return route.fulfill({json:{
        tenant:{slug:'willow',business_name:'Willow Events'},experience:'professional',
        booking:{id:'event',package_name:'Dinner',status:'active',client_portal_token:'invite-123',portal_data:{}},
        tasks:[],budgetItems:[],guests:[]
      }});
      return route.fulfill({json:{}});
    });
    await page.goto('/event-workspace.html?id=event&tab=settings');
    const field=page.locator('#tenantClientLoginLink');
    const standard=new URL('/client-login.html?tenant=willow',page.url()).href;
    await expect(field).toHaveValue(standard);
    await expect(page.locator('#copyTenantLogin')).toBeEnabled();
    const response=page.waitForResponse('**/.netlify/functions/custom-domains');
    release();
    await response;
    const website=available?'https://portal.willow.test':standard;
    await expect(field).toHaveValue(website);
    await page.locator('#copyTenantLogin').click();
    expect(await page.evaluate(()=>window.copied)).toBe(website);
    await page.locator('#copyTenantEmbed').click();
    expect(await page.evaluate(()=>window.copied)).toBe('<a href="'+website+'" target="_blank" rel="noopener noreferrer">Client Login</a>');
    await page.locator('#copyClientInvite').click();
    expect(await page.evaluate(()=>window.copied)).toBe(new URL('/client-login.html?token=invite-123',page.url()).href);
  });
}
