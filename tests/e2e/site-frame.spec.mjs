import {test,expect} from '@playwright/test';

for(const width of [320,768,901,1366]){
  test(`Shared navigation fits at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:860});
    await page.route('**/.netlify/functions/**',route=>{
      const name = new URL(route.request().url()).pathname.split('/').pop();
      const tenant={business_name:'Orchid & Rose',branding:{}};
      return route.fulfill({json:name==='inventory'?{items:[],reservations:[]}:
        name==='inventory-reservation-calendar'?{items:[],events:[],reservations:[]}:
        {tenant,license:{plan_type:'annual_unlimited',status:'active',expires_at:'2030-01-01'},license_active:true,events:[],bookings:[]}});
    });
    for(const path of ['index','pricing','demo','terms','inventory','support','inventory-design-picker','inventory-scan','app','my-events']){
      await page.goto('/'+path+'.html');
      const header=page.locator('.cs-site-header'),footer=page.locator('footer.cs-site-footer');
      await expect(header).toHaveCount(1);
      await expect(footer).toHaveCount(1);
      await expect(header).toBeVisible();
      await expect(footer).toBeVisible();
      if(path==='app'){
        const mode=header.locator('.cs-mode-segment[data-mode="professional"]');
        await expect(mode).toBeVisible();
        expect(await mode.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
      }
      if(path==='my-events'){
        await expect(header.locator('#tenantLogo')).toHaveCSS('height','42px');
        await expect(footer).toContainText('Orchid & Rose');
        await expect(footer.locator('a')).toHaveCount(0);
      }
      if(path==='support'){
        const bounds=await header.boundingBox();
        expect(Math.abs(bounds.x)).toBeLessThan(1);
        expect(Math.abs(bounds.width - await page.evaluate(()=>document.documentElement.clientWidth))).toBeLessThan(1);
        if(width>900){
          await expect.poll(async()=> (await page.locator('.cs-nav-dock').boundingBox()).y).toBeGreaterThanOrEqual(bounds.y+bounds.height);
        }
      }
      if(path.startsWith('inventory-'))await expect(header.locator('.cs-tool-identity')).toHaveCount(1);
      if(path==='inventory'){
        await expect(footer).toContainText('Orchid & Rose');
        await expect(header.locator('[data-context-help]')).toHaveCount(1);
      }
      for(const parent of [header,footer]){
        const outside=await parent.evaluate(node=>[node,...node.querySelectorAll('button,a,img')].filter(el=>{
          const rect=el.getBoundingClientRect();
          return rect.width && (rect.left < -1 || rect.right > innerWidth+1);
        }).map(el=>el.tagName+': '+el.textContent.trim().slice(0,50)));
        expect(outside,path).toEqual([]);
      }
      await page.emulateMedia({media:'print'});
      await expect(footer).toBeHidden();
      await page.emulateMedia({media:'screen'});
    }
    await page.goto('/rsvp-public.html');
    await expect(page.locator('.cs-site-footer,.cs-site-header,[data-context-help]')).toHaveCount(0);
  });
}
