// Enhance existing controls in place so page-specific handlers and access rules still apply.
(() => {
  'use strict';
  const doc = document;
  const page = doc.querySelector('meta[name="cs-page"]')?.content || (location.pathname.split('/').pop() || 'index').toLowerCase().replace(/\.html$/, '');
  const product = new Set([
    'index','pricing','demo','register','activate','login','platform-login','forgot-password',
    'change-password','reset-password','license-expired','checkout-success','privacy','terms','eula'
  ]).has(page);
  const shared = /-public$|^client-|^guest-photo-/.test(page) || new Set([
    'portal','portal-login','my-events','pay-invoice','ticket','instant-book','decor-rentals',
    'payment','payment-success','booking','booking-success','partner-portal','staff-invite'
  ]).has(page);
  // Invitations own their full canvas. Printed photos and redirect pages have no navigation.
  if (['rsvp-public','guest-photo-print','offline'].includes(page) ||
      doc.querySelector('meta[http-equiv="refresh" i],footer.cs-site-footer')) return;

  const create = (tag, cls, label) => {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (label) el.textContent = label;
    return el;
  };
  function link(parent, href, label) {
    const a = create('a', '', label);
    a.href = href;
    parent.append(a);
    return a;
  }
  function brandImage() {
    const image = create('img', 'cs-site-logo');
    image.width = image.height = 40;
    image.alt = '';
    image.src = '/assets/celebration-suite-mark.svg';
    return image;
  }
  let header = doc.querySelector('.inventory-bar,.demo-topbar,header.topbar,header.top,body>.top,body>.topbar,.shell>.topbar,body>header,#app>header');
  if (!header && product) {
    header = create('header', 'cs-account-header');
    const home = link(header, '/index.html', '');
    home.className = 'cs-site-identity';
    const existing = doc.querySelector('main > .auth-product-brand');
    if (existing) home.append(existing);
    else home.append(brandImage(),create('strong','','Celebration Suite'));
    const actions = create('nav','top-actions');
    actions.setAttribute('aria-label','Account navigation');
    link(actions,'/pricing.html','Plans');
    if (page !== 'login') link(actions,'/login.html','Sign in');
    header.append(actions);
    const skip = doc.querySelector('body > .cs-skip-link');
    if (skip) skip.after(header);
    else doc.body.prepend(header);
  }
  if (!header && !shared && !product) return;
  if (header && header.tagName !== 'HEADER') header.setAttribute('role','banner');
  let mark;
  let brand;
  if (header) {
    header.classList.add('cs-site-header');
    const bar = header.querySelector(':scope > .topin,:scope > .container') || header;
    brand = bar.querySelector(':scope > :is(.brand,.identity,.demo-brand,.cs-site-identity,#tenantBrand)') ||
      bar.querySelector('#tenantName')?.parentElement;
    // Older admin and inventory tools use a bare title, sometimes with a subtitle.
    if (!brand && !product && !shared) {
      const title = bar.querySelector(':scope > b:first-child,:scope > h1:first-child,:scope > div:first-child > b:first-child');
      const node = title ? (title.parentElement === bar ? title : title.parentElement)
        : page === 'inventory-scan' ? [...bar.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()) : null;
      if (node) {
        brand = create('div','cs-tool-identity');
        node.before(brand);
        brand.append(node);
      }
    }
    if (brand) {
      brand.classList.add('cs-site-identity');
      if (!product && !shared && !brand.querySelector('img,.brand-mark,.mark,.workspace-logo-wrap')) {
        // Wrap ungrouped title/subtitle pairs without changing either element or its listeners.
        if (brand.querySelector(':scope > .brand-title') && brand.querySelector(':scope > small')) {
          const copy = create('div','cs-site-copy');
          copy.append(...brand.childNodes);
          brand.append(copy);
        }
        mark = brandImage();
        brand.prepend(mark);
      }
    }
    bar.querySelectorAll(':scope > :is(.top-actions,.demo-top-actions,.cs-luxury-header-actions,.actions,.plan-actions,nav),:scope > div:last-child').forEach(actions => {
      if (actions !== brand && actions.querySelector('a,button')) actions.classList.add('cs-site-actions');
    });
    // A wrapped row of actions can be taller than the default dock offset.
    if (header.parentElement === doc.body && typeof ResizeObserver === 'function' && doc.body.classList.contains('cs-app-shell')) {
      const dock = doc.querySelector('.cs-nav-dock');
      if (dock) {
        const resize = new ResizeObserver(() => {
          dock.style.setProperty('--cs-dock-top', Math.ceil(header.getBoundingClientRect().height + 10) + 'px');
        });
        resize.observe(header);
      }
    }
    const help = doc.querySelector('[data-context-help]');
    if (help && !shared && !product && (help.parentElement === doc.body || help.parentElement === header)) {
      const actions = bar.querySelector('.cs-site-actions');
      if (actions) {
        help.removeAttribute('style');
        actions.prepend(help);
      }
    }
    if (help && help.textContent.trim() === '? Help') help.textContent = 'Help';
  }

  let footer = doc.querySelector('footer.product-footer,footer.lux-footer');
  let name;
  if (!footer) {
    footer = create('footer','cs-site-footer');
    const copy = create('div','cs-site-foot-copy');
    name = create('strong');
    copy.append(name);
    footer.append(copy);
    if (!shared) {
      const nav = create('nav');
      nav.setAttribute('aria-label','Footer');
      if (product) {
        name.textContent = 'Celebration Suite';
        copy.append(create('span','','Operated by Sage & Celebration Ltd.'));
        link(nav,'/privacy.html','Privacy');
        link(nav,'/terms.html','Terms');
        link(nav,'mailto:support@sageandcelebration.com','Support');
      } else {
        link(nav,'/knowledge-base.html','Help center');
        link(nav,'/support.html','Support');
      }
      footer.append(nav);
    }
    doc.body.append(footer);
  }
  footer.classList.add('cs-site-footer');
  if (product) return;

  function sync(info = {}) {
    const label = String(info.business_name || '').trim();
    const custom = label && label !== 'Celebration Suite';
    if (shared) {
      // The invitation owns the identity. Never fall back to product logos or planner links.
      if (name) name.textContent = custom ? label : '';
      footer.hidden = !custom;
      // The page owns its logo and title, including any white-label fallback.
      return;
    }
    if (name) name.textContent = label || 'Celebration Suite';
    if (mark && info.logo_url) mark.src = info.logo_url;
    if (brand && custom) {
      for (const node of brand.childNodes) {
        if (node.nodeType === 3 && node.textContent.includes('Celebration Suite')) {
          node.textContent = node.textContent.replace('Celebration Suite', () => label);
        }
      }
    }
  }
  sync(window.CSBrand?.current);
  // Some pages finish updating their title and logo immediately after dispatch.
  window.addEventListener('celebration:brand-applied', e => queueMicrotask(() => sync(e.detail)));
})();
