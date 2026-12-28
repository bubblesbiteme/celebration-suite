import {test,expect} from '@playwright/test';

const event={id:'test-single-event',title:'Our Wedding',event_date:'2027-02-14',status:'active'};
async function mockAccount(page,{plan='single_event',existing=false,active=true}={}){
 let assigned=existing?event.id:null,events=existing?[event]:[],posts=[];
 await page.route('**/.netlify/functions/**',async route=>{
  const path=new URL(route.request().url()).pathname.split('/').pop();
  if(path==='bootstrap')return route.fulfill({json:{tenant:{business_name:'Test'},user:{role:'owner'},license_active:active,license:{plan_type:plan,event_id:assigned,event_date:event.event_date,expires_at:'2028-01-01'},events,can_create_event:true}});
  if(path==='events'&&route.request().method()==='POST'){posts.push(route.request().postDataJSON());events=[event];assigned=event.id;return route.fulfill({json:{event}})}
  if(path==='event-workspace')return route.fulfill({json:{tenant:{business_name:'Test'},experience:plan==='single_event'?'single_event':'professional',booking:{id:event.id,package_name:event.title,event_date:event.event_date,venue:'Venue',status:'active',portal_data:{budget:{overall_budget:5000}}},tasks:[],budgetItems:[],guests:[]}});
  if(path==='guests')return route.fulfill({json:{event:{...event,event_type:'wedding'},guests:[],ticket_attendees:[]}});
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

async function openHostTool(page,label){
 const sections=page.locator('#tabs .host-sections');
 if(await sections.isVisible())await sections.click();
 await page.locator('#tabs').getByRole('link',{name:label,exact:true}).click();
}

// A host can receive clean URLs even though the source HTML has .html links.
async function cleanDashboardLinks(page){
 await page.route(/\/(guests|guest-photos)\.html\?/,async route=>{
  const response=await route.fetch();
  const body=(await response.text()).replace('href="/app.html"','href="/app"');
  await route.fulfill({response,body});
 });
}

for(const width of [320,1440]){
 test('host menu opens the invitation designer with clean links at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:900});
  await mockAccount(page,{existing:true});
  await cleanDashboardLinks(page);
  await page.goto('/app.html');
  await expect(page.getByRole('switch',{name:'DIY mode'})).toBeVisible();
  if(width===320)await page.getByRole('switch',{name:'DIY mode'}).click();
  await openHostTool(page,'Invites & RSVPs');
  await expect(page).toHaveURL(/guests\.html\?event_id=test-single-event.*#invitations$/);
  await expect(page.locator('[data-choose-design]')).toBeVisible();
  await expect(page.locator('#inviteTitle')).toHaveValue(event.title);
  await page.locator('[data-choose-design]').click();
  await expect(page.locator('[data-design-id]')).toHaveCount(12);
  await page.locator('[data-design-id]').first().click();
  await page.locator('[data-use-design]').click();
  await expect(page.locator('[name=invitation_template]')).not.toHaveValue('');
  await page.locator('#hostTabs a[href="#guests"]').click();
  await expect(page.locator('#guestPanel')).toBeVisible();
  await page.getByRole('link',{name:'My event'}).click();
  await expect(page.getByRole('switch',{name:'DIY mode'})).toHaveAttribute('aria-checked',String(width!==320));
 });
}
test('host menu shows a new upload on returning to Photos and opens it from the overview',async({page,context})=>{
 await page.setViewportSize({width:390,height:844});
 await mockAccount(page,{existing:true});
 await cleanDashboardLinks(page);
 const photos=[];
 const gallery={enabled:true,moderation_required:true,retention_until:'2030-01-01'};
 await page.route('**/.netlify/functions/guest-photo-gallery?*',route=>{
  const url=new URL(route.request().url());
  if(url.searchParams.get('event_id')!==event.id)return route.fulfill({status:403});
  const public_url=url.origin+'/guest-photo-upload.html?token=example';
  return route.fulfill({json:{gallery,public_url,...(url.searchParams.has('qr_only')?{}:{photos})}});
 });
 await page.goto('/app.html');
 await expect(page.getByRole('switch',{name:'DIY mode'})).toBeVisible();
 await openHostTool(page,'Guest photo QR');
 await expect(page.locator('#photoQrCanvas canvas')).toBeVisible();
 const album=page.locator('[data-detail-tab=photos]');
 await album.click();
 await expect(page.locator('#gallery .empty')).toBeVisible();
 await page.locator('[data-detail-tab=qr]').click();

 // Run the public guest form with an in-memory upload, no production credentials or files.
 const guest=await context.newPage();
 await guest.route('**/.netlify/functions/**',route=>route.fulfill({json:{}}));
 let stored;
 await guest.route('**/test-storage',route=>{
  stored=route.request().postDataBuffer();
  return route.fulfill({status:200,body:''});
 });
 await guest.route('**/.netlify/functions/guest-photo-public?token=example',route=>{
  const request=route.request();
  if(request.method()==='GET')return route.fulfill({json:{event,gallery}});
  const body=request.postDataJSON();
  if(body.action==='prepare-upload')return route.fulfill({json:{signed_url:'/test-storage',storage_path:'test.png'}});
  if(body.action!=='complete-upload'||!stored)return route.fulfill({status:400});
  photos.push({id:'sample',caption:body.caption,status:'pending',created_at:'2026-12-28T12:00:00Z'});
  return route.fulfill({json:{ok:true}});
 });
 await guest.goto(await page.locator('#publicUrl').inputValue());
 const buffer=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 await guest.locator('#files').setInputFiles({name:'test.png',mimeType:'image/png',buffer});
 await guest.locator('#caption').fill('First dance');
 await guest.locator('#consent').check();
 await guest.locator('#submitBtn').click();
 await expect(guest.locator('#done')).toBeVisible();
 expect(stored).toEqual(buffer);
 await guest.close();
 const photoURL='**/.netlify/functions/guest-photo-open?id=sample';
 const showPhoto=route=>route.fulfill({contentType:'image/png',body:stored});
 await page.route(photoURL,showPhoto);
 await context.route(photoURL,showPhoto);
 await album.click();
 await expect(page.locator('#gallery .photo-card')).toContainText('First dance');
 await expect(page.locator('#gallery .photo-card')).toContainText('pending');
 await expect(page.locator('#gallery img')).toHaveJSProperty('naturalWidth',1);
 await page.getByRole('link',{name:'My event'}).click();
 await page.getByRole('link',{name:'View guest photos'}).click();
 await expect(page).toHaveURL(/guest-photos\.html\?event_id=test-single-event#photos$/);
 const opened=context.waitForEvent('page');
 await page.locator('#gallery').getByRole('link',{name:'View',exact:true}).click();
 const photo=await opened;
 await expect(photo.locator('img')).toHaveJSProperty('naturalWidth',1);
});

test('a missing return link does not block guest tools',async({page})=>{
 await mockAccount(page,{existing:true});
 await page.route(/\/(guests|guest-photos)\.html\?/,async route=>{
  const response=await route.fetch();
  const body=(await response.text()).replace(/<a [^>]*data-host-back[^>]*>[^<]*<\/a>/,'');
  await route.fulfill({response,body});
 });
 await page.goto('/guests.html?event_id='+event.id+'#invitations');
 await expect(page.locator('[data-choose-design]')).toBeVisible();
 await page.goto('/guest-photos.html?event_id='+event.id+'#qr');
 await expect(page.locator('#photoQrCanvas canvas')).toBeVisible();
});
