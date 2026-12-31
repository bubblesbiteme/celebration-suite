import {test,expect} from '@playwright/test';

for(const width of [320,1366])test('Account recovery at '+width+'px',async({page})=>{
  const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width,height:850});
  const tenant={id:'tenant',business_name:'Willow Events',slug:'willow',branding:{}};
  const user={id:'user',full_name:'Test Planner',email:'test@example.test',status:'active',tenant_id:tenant.id};
  const obs={tenants:[tenant],users:[user],support:[],licenses:[],errors:[],events:[],audit:[],integrations:[]};
  const token='e'.repeat(64);
  let updated=false;
  await page.route('**/.netlify/functions/**',async route=>{
    const req=route.request(), action=new URL(req.url()).pathname.split('/').pop();
    const data=req.postDataJSON()||{};
    if(req.method()==='POST')requests.push(data);
    let json={ok:true,tenant};
    if(action==='platform-health')json={tenants:[],summary:{}};
    if(action==='platform-observability'){
      json=!data.action?obs:data.action==='password_reset'?{ok:true,action_link:'https://planner.example.test/reset-password.html#token='+token}:
        {ok:true,result:data.action==='reset_delivery'?'delivered':'accepted'};
    }
    if(action==='password-reset-request')json={ok:true,message:'Check your inbox'};
    if(action==='password-reset-complete'){updated=true;json={ok:true,account_type:'client',context:{tenant:'willow'}}}
    await route.fulfill({json});
  });
  await page.goto('/platform-admin.html');
  await page.locator('[data-view="users"]').click();
  await page.getByText('Test Planner',{exact:true}).click();
  await page.getByText('Email reset link',{exact:true}).click();
  await expect(page.locator('#userActionResult')).toContainText('accepted by the provider');
  expect(requests.at(-1)).toEqual({kind:'user',id:'user',action:'send_password_reset'});
  await page.getByText('Check latest email status').click();
  await expect(page.locator('#userActionResult')).toContainText('receiving mail server');
  await page.locator('#resetPanel summary').click();
  await page.getByText('Generate private link').click();
  await expect(page.locator('#resetPanel input')).toHaveValue(new RegExp(token));
  expect(await page.locator('#drawer').evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
  await page.locator('#closeDrawer').click();
  await expect(page.locator('#resetPanel input')).toHaveCount(0);
  await page.goto('/client-login.html?tenant=willow');
  await page.locator('#forgotLink').click();
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByText('Send Reset Link',{exact:true}).click();
  await expect(page.locator('#msg')).toHaveText('Check your inbox');
  expect(requests.at(-1)).toMatchObject({email:user.email,account_type:'client',tenant:'willow'});
  for(const marker of ['?','#']){
    await page.goto('/reset-password.html'+marker+'token='+token+'&type=platform');
    await expect(page).toHaveURL(/reset-password.html$/);
    await page.locator('[name=password]').fill('test-long-passphrase');
    await page.locator('[name=confirm]').fill('test-long-passphrase');
    await page.getByText('Update Password',{exact:true}).click();
    await expect(page).toHaveURL(/client-login.html\?tenant=willow/);
    expect(updated).toBe(true);
    expect(requests.at(-1).token).toBe(token);
    updated=false;
  }
  expect(errors).toEqual([]);
});
