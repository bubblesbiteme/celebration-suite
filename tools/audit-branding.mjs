import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
const setup = read('settings.html');
const domains = read('custom-domains.html');
const allLabeled = html => {
  const fields = html.match(/<(?:input|select|textarea)\b[^>]*>/g) || [];
  return fields.length > 0 && fields.every(tag=>{
    const id = tag.match(/\bid="([^"]+)"/)?.[1];
    const hint = tag.match(/aria-describedby="([^"]+)"/)?.[1];
    const labeled = html.includes('for="'+id+'"') || /aria-label="[^"]+"/.test(tag);
    return id && labeled && (tag.includes('readonly') ||
      hint?.split(' ').every(key=>html.includes('id="'+key+'"')));
  });
};
const checks=[
 ['each branding and service setting has a name and instructions',allLabeled(setup)],
 ['custom address and verification records have labels',allLabeled(domains)],
 ['setup checklist links resolve to settings sections', ['app.html','onboarding.html'].every(file=>{
    const anchors=[...read(file).matchAll(/settings\.html#([\w-]+)/g)];
    return anchors.length>0 && anchors.every(([,id])=>setup.includes('id="'+id+'"'));
 })],
 ['branding, sender, email, texts and payments have independent forms', ['settingsForm','senderForm','emailForm','smsForm','stripeForm'].every(id=>setup.includes('<form id="'+id+'"'))],
 ['connection secrets are masked', ['email_api_key','smtp_pass','sms_api_key','stripe_secret_key'].every(name=>setup.includes('name="'+name+'" type="password"'))],
 ['setup assets are included in the offline cache', ['brand-setup.js','brand-setup.css','domain-setup.css','tenant-branding.js'].every(file=>read('sw.js').includes('/assets/'+file))],
 ['shared branding runtime exists',fs.existsSync('assets/tenant-branding.js')],
 ['default Celebration Suite logo configured',read('assets/tenant-branding.js').includes('/assets/celebration-suite-mark.svg')],
 ['planner-wide brand CSS variables',read('assets/tenant-branding.js').includes('--brand-primary')&&read('assets/tenant-branding.js').includes('--brand-secondary')&&read('assets/tenant-branding.js').includes('--brand-accent')],
 ['settings supports logo upload',read('settings.html').includes('tenant-logo-upload')&&read('settings.html').includes('type="file"')],
 ['settings has live brand preview',read('settings.html').includes('brandPreview')&&read('assets/brand-setup.js').includes('function updatePreview(')],
 ['portal uses shared tenant branding',read('portal.html').includes('CSBrand.apply')&&read('portal.html').includes('celebration-suite-mark.svg')],
 ['client login uses shared tenant branding',read('client-login.html').includes('CSBrand.apply')],
 ['my events uses shared tenant branding',read('my-events.html').includes('CSBrand.apply')],
 ['RSVP uses shared tenant branding',read('rsvp-public.html').includes('CSBrand.apply')],
 ['ticket sales uses shared tenant branding',read('registration-public.html').includes('CSBrand.apply')],
 ['ticket wallet uses shared tenant branding',read('ticket.html').includes('CSBrand.apply')],
 ['proposal uses shared tenant branding',read('proposal-public.html').includes('CSBrand.apply')],
 ['questionnaire uses shared tenant branding',read('questionnaire-public.html').includes('CSBrand.apply')],
 ['approval uses shared tenant branding',read('approval-public.html').includes('CSBrand.apply')],
 ['change order uses shared tenant branding',read('change-order-public.html').includes('CSBrand.apply')],
 ['public invoice endpoint exists',fs.existsSync('netlify/functions/invoice-public.mjs')],
 ['invoice payment page is branded',read('pay-invoice.html').includes('CSBrand.apply')],
 ['tenant emails are wrapped in brand',read('netlify/functions/_mailer.mjs').includes('tenantEmailHtml')&&read('netlify/functions/_mailer.mjs').includes('branding')],
 ['tenant names and logos replace the shared header', ['[data-tenant-business-name]','[data-tenant-logo]','.brand:not(.product-brand) .brand-title','.brand:not(.product-brand) .brand-mark img'].every(selector=>read('assets/tenant-branding.js').includes(selector))]
];
let fail=0;for(const [name,ok] of checks){console.log((ok?'PASS ':'FAIL ')+name);if(!ok)fail++}if(fail){console.error(`\n${fail} branding checks failed.`);process.exit(1)}console.log(`\n${checks.length} branding checks passed.`)
