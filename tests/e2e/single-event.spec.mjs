import {test,expect} from '@playwright/test';

const event={id:'test-single-event',title:'Our Wedding',event_date:'2027-02-14',status:'active'};
async function mockAccount(page,{plan='single_event',existing=false,active=true}={}){
 let assigned=existing?event.id:null,events=existing?[event]:[],posts=[];
 await page.route('**/.netlify/functions/**',async route=>{
  const path=new URL(route.request().url()).pathname.split('/').pop();
  if(path==='bootstrap')return route.fulfill({json:{tenant:{business_name:'Test'},user:{role:'owner'},license_active:active,license:{plan_type:plan,event_id:assigned,event_date:event.event_date,expires_at:'2028-01-01'},events,can_create_event:true}});
  if(path==='events'&&route.request().method()==='POST'){posts.push(route.request().postDataJSON());events=[event];assigned=event.id;return route.fulfill({json:{event}})}
  if(path==='event-workspace')return route.fulfill({json:{tenant:{business_name:'Test'},experience:plan==='single_event'?'single_event':'professional',booking:{id:event.id,package_name:event.title,event_date:event.event_date,venue:'Venue',status:'active',portal_data:{budget:{overall_budget:5000}}},tasks:[],budgetItems:[],guests:[]}});
  if(path==='guest-photo-gallery')return route.fulfill({json:{gallery:{enabled:false},public_url:'https://app.invalid/guest-photo-upload.html?token=test-code'}});
  if(path==='onboarding')return route.fulfill({json:{onboarding:{business_complete:false}}});
  return route.fulfill({json:{}});
 });
 return posts;
}
for(const width of [320,390,768,1440]){
 test('DIY: setup, return routing and navigation at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:900});
  const posts=await mockAccount(page);
  await page.goto('/app.html');
  await expect(page.locator('#singleEventForm')).toBeVisible();
  await expect(page.locator('#plannerSidebar')).toBeHidden();
  await expect(page.locator('#singleEventForm input[name=event_date]')).toHaveValue(event.event_date);
  await expect(page.locator('#singleEventForm input[name=client_name]')).toHaveCount(0);
  await page.locator('#singleEventForm input[name=title]').fill(event.title);
  await page.locator('#singleEventForm button').click();
  await expect(page).toHaveURL(/event-workspace\.html\?id=test-single-event$/);
  const shortcuts=page.locator('.event-shortcuts');
  for(const [text,suffix] of [['Invites','#invitations'],['Guest photo QR','#qr'],['AI Assistant','&tab=ai']]){
    const link=shortcuts.getByRole('link',{name:text,exact:true});
    await expect(link).toBeVisible();
    const target=await link.getAttribute('href');
    expect(target).toContain(event.id);
    expect(target.endsWith(suffix)).toBeTruthy();
  }
  await expect(page.locator('[data-event-qr] canvas')).toBeVisible();
  await expect(page.getByRole('button',{name:'Turn on uploads'})).toBeVisible();
  const diy=page.getByRole('switch',{name:'DIY mode'});
  await expect(diy).toBeVisible();
  await expect(diy).toHaveAttribute('aria-checked','true');
  await expect(page.locator('.host-overview')).toBeVisible();
  await expect(page.locator('.host-directory')).toBeHidden();
  await diy.press('Space');
  await expect(diy).toHaveAttribute('aria-checked','false');
  await expect(page.locator('.host-directory')).toBeVisible();
  await expect(page.locator('.host-directory [data-go=team],.host-directory [data-go=change-orders]')).toHaveCount(0);
  await page.reload();
  await expect(diy).toHaveAttribute('aria-checked','false');
  await expect(page.locator('.host-directory')).toBeVisible();
  await expect(page.locator('[data-event-qr] canvas')).toBeVisible();
  await diy.click();
  await expect(page.locator('.host-overview')).toBeVisible();
  await expect(page.locator('#singleSignOut')).toBeVisible();
  const toggle=page.locator('#tabs .host-sections');
  if(await toggle.isVisible())await toggle.click();
  await page.locator('#tabs .host-more-tools summary').click();
  await expect(page.locator('#tabs [data-tab=planning]')).toBeVisible();
  await expect(page.locator('.cs-luxury-mode-wrap')).toBeHidden();
  await expect(page.locator('#tabs [data-tab=team],#tabs [data-tab=change-orders]')).toHaveCount(0);
  for(const key of ['ai','guest-photos','registration','vendors','floorplan','eventbook','settings','notes','reminders','messages','inventory','approvals','questionnaires','documents'])await expect(page.locator('#tabs [data-tab="'+key+'"]')).toBeVisible();
  const menu=await page.locator('#tabs #hostTools').evaluate(el=>({left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,width:innerWidth}));
  expect(menu.left).toBeGreaterThanOrEqual(-1);expect(menu.right).toBeLessThanOrEqual(menu.width+1);
  await page.locator('#tabs [data-tab=financials]').click();
  await expect(page.getByRole('heading',{name:'My budget'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Internal event P&L'})).toHaveCount(0);
  await page.goto('/app.html');await expect(page).toHaveURL(/event-workspace\.html\?id=test-single-event$/);
  expect(posts).toHaveLength(1);
 });
}
for(const plan of ['annual_unlimited','monthly_unlimited']){
 test('professional '+plan+' retains dashboard',async({page})=>{
  await page.setViewportSize({width:1440,height:900});await mockAccount(page,{plan,existing:true});await page.goto('/app.html');
  await expect(page.locator('#eventGrid .event-card')).toBeVisible();
  await expect(page.locator('#singleEventStart')).toBeHidden();
  await expect(page.locator('a[href="/crm.html"]')).toBeVisible();
  await page.goto('/event-workspace.html?id='+event.id);
  await expect(page.locator('#content')).not.toBeEmpty();
  await expect(page.locator('#hostDiyToggle')).toHaveCount(0);
 });
}
test('inactive Single Event goes to renewal',async({page})=>{
 await mockAccount(page,{active:false,existing:true});await page.goto('/app.html');await expect(page).toHaveURL(/license-expired\.html$/);
});
test('activated single-event onboarding bypasses professional setup',async({page})=>{
 await mockAccount(page,{existing:true});await page.goto('/onboarding.html');await expect(page).toHaveURL(/event-workspace\.html\?id=test-single-event$/);
});

test('switching views keeps the current event details draft and respects the license',async({page})=>{
 await mockAccount(page,{existing:true});
 await page.goto('/event-workspace.html?id='+event.id+'&tab=settings');
 const name=page.locator('#eventDetailsForm input[name=title]');
 await name.fill('Unsaved name');
 const diy=page.getByRole('switch',{name:'DIY mode'});
 await diy.click();
 await expect(name).toHaveValue('Unsaved name');
 await expect(page).toHaveURL(/tab=settings/);
 await page.goto('/event-workspace.html?id='+event.id+'&tab=team');
 await expect(diy).toHaveAttribute('aria-checked','false');
 await expect(page.locator('.host-directory')).toBeVisible();
 await expect(page.locator('#tabs [data-tab=team]')).toHaveCount(0);
});
