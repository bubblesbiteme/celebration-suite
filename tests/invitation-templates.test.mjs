import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {categories, categoryFor, getTemplate, templatesFor} from '../assets/invitation-catalog.js';
import {invitationHTML} from '../assets/invitation-templates.js';

const read = file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const fields = {
  title:'Alex & Jordan',date:'2027-09-23',time:'17:30:00',venue:'Rose Garden',
  host:'Willow House',message:'Please join us.',deadline:'2027-09-01'
};

function luminance(color) {
  const [r,g,b]=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255)
    .map(x=>x<=0.04045 ? x/12.92 : ((x+0.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b;
}

test('every collection offers 12 individually illustrated themes with varied compositions and readable ink',()=>{
  const css = read('assets/invitation-templates.css');
  const ids = new Set();
  const artwork = new Set();
  assert.equal(categories.length,16);
  for (const category of categories) {
    const designs = templatesFor(category.id);
    assert.equal(designs.length,12);
    const distinct=key=>new Set(designs.map(d=>d[key])).size;
    assert.equal(distinct('name'),12);
    assert.equal(new Set(designs.map(d=>[d.paper,d.ink,d.accent,d.detail].join())).size,12);
    assert.ok(distinct('composition')>=7,category.id);
    assert.ok(distinct('font')>=3,category.id);
    const suffixes=['arch','bloom','deco','modern','ribbon','wave','press','stars','post','line','tile','fete'];
    assert.deepEqual(designs.map(d=>d.id),suffixes.map(key=>category.id+'-'+key));
    for (const design of designs) {
      assert.equal(design.category,category.id);
      assert.equal(getTemplate(design.id),design);
      assert.ok(!ids.has(design.id));
      ids.add(design.id);
      assert.ok(css.includes('.cs-set-'+design.composition+' '),design.composition);
      assert.ok(css.includes('.cs-type-'+design.font+' '),design.font);
      assert.doesNotMatch(design.artwork,/NaN|undefined|<script|<foreignObject|href=| on\w+=/i);
      for(const [,dim] of design.artwork.matchAll(/\s(?:height|width|rx|ry|r)="([^"]+)"/g)) {
        assert.ok(Number.isFinite(+dim) && +dim>=0,design.id+' '+dim);
      }
      const [low,high]=[design.ink,design.paper].map(luminance).sort((a,b)=>a-b);
      assert.ok((high+.05)/(low+.05)>=4.5,design.id);
      const rendered = invitationHTML(design.id,fields);
      for (const text of ['Alex &amp; Jordan','Sep 23, 2027','5:30 PM','Rose Garden','Willow House','Please join us.','RSVP by Sep 1, 2027']) {
        assert.ok(rendered.includes(text),text);
      }
      const fragments=new Set();
      for(const html of [rendered,invitationHTML(design.id,fields,'mini'),invitationHTML(design.id,fields,'proof')]){
        assert.ok(html.includes(design.artwork));
        const id=html.match(/<g id="(cs-art-\d+)"/)[1];
        fragments.add(id);
        assert.equal(html.split('href="#'+id+'"').length,3);
      }
      assert.equal(fragments.size,3);
      artwork.add(design.artwork);
    }
  }
  assert.equal(artwork.size,192);
});

test('event type suggestions support imported names and fallback without picking a design',()=>{
  for (const [type,category] of [
    ['Backyard reception','wedding'],['baby_gender_reveal','reveal'],['bridal shower','bridal'],
    ['corporate-retreat','corporate'],['Kids Birthday','kids'],['Baby Shower','baby'],
    ['Sweet 16','quince'],['New Year’s Eve','holiday'],['Custom event','general']
  ]) assert.equal(categoryFor(type),category);
  for (const id of ['',null,undefined,'unknown','__proto__','wedding-<script>']) {
    assert.equal(getTemplate(id),null);
    assert.equal(invitationHTML(id,fields),'');
  }
});

test('host text is escaped on both sides, including custom times and date fallbacks',()=>{
  const custom=Object.fromEntries(Object.keys(fields).map(k=>[k,'<img src=x onerror="bad()">']));
  for (const mode of ['mini','proof','guest']) {
    const html=invitationHTML('wedding-arch',custom,mode);
    assert.doesNotMatch(html,/<img|<script/);
    assert.match(html,/&lt;img src=x onerror=&quot;bad\(\)&quot;&gt;/);
  }
});

test('all host pages use the same picker and service worker includes the renderer dependencies',()=>{
  for (const page of ['guests.html','guests-admin.html','portal.html']) {
    const html=read(page);
    assert.match(html,/data-invitation-picker/);
    assert.match(html,/cs:invite-settings/);
    assert.match(html,/type="module" src="\/assets\/invitation-templates.js"/);
  }
  for (const asset of ['invitation-catalog.js','invitation-formal.js','invitation-party.js','invitation-templates.js','invitation-templates.css']) {
    assert.ok(read('sw.js').includes('/assets/'+asset));
  }
  assert.match(read('rsvp-public.html'),/invitationHTML\(design.id/);
});
