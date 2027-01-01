import {test,expect} from '@playwright/test';
import clientEntry from '../../netlify/edge-functions/client-entry.js';

test.use({serviceWorkers:'block'});
const origin = 'https://clients.willow.test';
const tenant = {id:'one',slug:'willow',business_name:'Willow & Rose Events',branding:{primary:'#334D40'}};

async function portal(page, baseURL, {verified=true, foreign=false, existing=false, authenticated=false}={}) {
  const calls=[], errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(origin+'/**',async route=>{
    const req=route.request(), url=new URL(req.url());
    const action=url.pathname.split('/').pop();
    if (url.pathname.startsWith('/.netlify/functions/')) {
      calls.push(action);
      if (action==='tenant-domain-resolve') return route.fulfill(verified?
        {json:{domain:{hostname:url.hostname},tenant}}:{status:404,json:{tenant:null}});
      if (action==='client-auth-info') return route.fulfill({json:{
        tenant:foreign?{...tenant,id:'two',slug:'different'}:tenant,
        event:{title:'Garden party'},can_setup:!existing,account_exists:existing
      }});
      if (action==='client-auth-session') return route.fulfill({json:{authenticated}});
      if (action==='client-auth-login') {
        const data=req.postDataJSON();
        expect(data.tenant).toBe(tenant.slug);
        if (!data.otp) return route.fulfill({status:401,json:{requires_2fa:true,error:'Authenticator code required.'}});
        return route.fulfill({json:{ok:true}});
      }
      return route.fulfill({status:404,json:{}});
    }
    if (url.pathname==='/my-events.html') return route.fulfill({contentType:'text/html',body:'My events'});
    const target=await clientEntry(new Request(url),{next:()=>url});
    const response=await page.request.get(new URL(target.pathname,baseURL).href);
    await route.fulfill({response});
  });
  return {calls,errors};
}

for(const width of [320,768,1366]) test('Custom home shows only the client brand at '+width+'px',async({page,baseURL})=>{
  await page.setViewportSize({width,height:800});
  const {calls,errors}=await portal(page,baseURL);
  await page.goto(origin+'/');
  await expect(page.locator('#business')).toHaveText(tenant.business_name);
  await expect(page.locator('#fallback')).toHaveText('WR');
  await expect(page.locator('#loginForm')).toBeVisible();
  await expect(page.locator('footer.cs-site-footer')).toHaveText(tenant.business_name);
  await expect(page.locator('body')).not.toContainText('Celebration Suite');
  await expect(page.locator('.cs-account-header,.cs-command-trigger')).toHaveCount(0);
  for (const id of ['firstTime','googleBtn','otpWrap']) await expect(page.locator('#'+id)).toBeHidden();
  await expect(page.locator('#forgotLink')).toHaveAttribute('href','/forgot-password.html?type=client&tenant=willow');
  await expect(page).toHaveURL(origin+'/');
  expect(calls.filter(action=>action==='tenant-domain-resolve')).toHaveLength(1);
  expect(calls).not.toContain('tenant-settings');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.getByLabel('Email').fill('client@example.test');
  await page.getByLabel('Password',{exact:true}).fill('example password');
  await page.getByRole('button',{name:'Sign in'}).click();
  await expect(page.locator('#otp')).toBeFocused();
  await page.locator('#otp').fill('123456');
  await page.getByRole('button',{name:'Sign in'}).click();
  await expect(page).toHaveURL(origin+'/my-events.html');
  expect(errors).toEqual([]);
});

test('Unverified or conflicting portal links never show credentials',async({page,baseURL})=>{
  for(const [opt,path] of [[{verified:false},'/?tenant=willow'],[{},'/?tenant=other'],[{foreign:true},'/?token=other']]) {
    const {calls}=await portal(page,baseURL,opt);
    await page.goto(origin+path);
    await expect(page.locator('#retry')).toBeVisible();
    await expect(page.locator('#loginForm')).toBeHidden();
    await expect(page.locator('#business')).toBeEmpty();
    if (!opt.foreign) expect(calls).toEqual(['tenant-domain-resolve']);
    await page.unrouteAll({behavior:'wait'});
  }
});

for (const existing of [true,false]) test('Invite access for '+(existing?'returning':'first-time')+' clients',async({page,baseURL})=>{
  await portal(page,baseURL,{existing});
  await page.goto(origin+'/?token=invite');
  await expect(page.locator('#eventTitle')).toHaveText('Garden party');
  await expect(page.locator('#forgotLink')).toHaveAttribute('href','/forgot-password.html?type=client&portal=invite');
  await expect(page.locator('#googleBtn')).toHaveAttribute('href',/audience=client&token=invite/);
  await expect(page.locator('#firstTime')).toBeVisible({visible:!existing});
});

test('A returning client with a valid session goes straight to their events',async({page,baseURL})=>{
  await portal(page,baseURL,{authenticated:true});
  await page.goto(origin+'/');
  await expect(page).toHaveURL(origin+'/my-events.html');
});
