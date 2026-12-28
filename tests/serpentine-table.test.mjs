import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../assets/serpentine-table.js';

const {geometry,scale,normalize,ring,addRing}=globalThis.SerpentineTable;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} should equal ${b}`);

test('84 inches between outer tips, 30 inches from outer to inner edge',()=>{
  const g=geometry();
  assert.equal(g.width,84);
  near(g.outer*Math.SQRT2,84);
  near(g.outer-g.inner,30);
  near(g.height,g.outer-g.inner/Math.SQRT2);
  assert.equal(g.path.split(' A').length,3);
  assert.ok(g.path.includes('0 0 1 84 ') && g.path.includes('0 0 0 ') && g.path.endsWith(' Z'));
});

test('all four radial seams close at both edges in standard and calibrated rooms',()=>{
  const points=[{x:.1,y:.3},{x:.5,y:.6}];
  near(scale(300,300,{points,inches:300}),2);
  near(scale(300,300,{points,feet:25}),2);
  for (const [w,h,cal] of [[480,360],[720,250],[300,300,{points,inches:300}],[640,400,{points,feet:19}]]) {
    const k=scale(w,h,cal);
    const g=geometry(), pieces=ring(.05,.94,w,h,cal);
    assert.deepEqual(pieces.map(t=>t.rotation),[0,90,180,270]);
    function endpoint(t,radius,side) {
      const angle=t.rotation*Math.PI/180;
      const x=side*radius/Math.SQRT2,y=g.offset-radius/Math.SQRT2;
      return [t.x*w*k+x*Math.cos(angle)-y*Math.sin(angle),
              t.y*h*k+x*Math.sin(angle)+y*Math.cos(angle)];
    }
    for (let i=0;i<4;i++) {
      for (const r of [g.inner,g.outer]) {
        const [x,y]=endpoint(pieces[i],r,1);
        const [nx,ny]=endpoint(pieces[(i+1)%4],r,-1);
        near(x,nx);
        near(y,ny);
        assert.ok(x>0 && y>0 && x<w*k && y<h*k);
      }
    }
  }
});

test('ring creates independent table records and skips existing labels',()=>{
  const items=[{id:0,label:'Table 2'}];
  addRing(items,(type,x,y)=>({type,x,y,id:items.length,guest_ids:[]}),.5,.5,480,360);
  assert.deepEqual(items.map(t=>t.label),['Table 2','Table 1','Table 3','Table 4','Table 5']);
  assert.equal(new Set(items.map(t=>t.id)).size,5);
  assert.equal(new Set(items.slice(1).map(t=>t.guest_ids)).size,4);
  assert.ok(items.slice(1).every(t=>t.type==='serpentine84'));
});

test('old stock tables upgrade once and retain their seating and placement',()=>{
  const state={label:'Friends',rotation:135,x:.43,y:.57,seats:4,show_chairs:false,
    guest_ids:['g1'],seat_assignments:[{guest_id:'g1',seats:2}],notes:'Window'};
  for(const old of [{type:'serpentine60',width_in:60,height_in:30},
                    {type:'serpentine',width_ft:5,height_ft:2.5}]) {
    const item={...structuredClone(state),...old,catalog_key:old.type};
    normalize(item);
    assert.deepEqual(item,{...state,type:'serpentine84',kind:'serpentine',
      catalog_key:'serpentine84',width_in:84,height_in:30});
    item.width_in=60;
    normalize(item);
    assert.equal(item.width_in,60);
  }
});

test('custom sizes and unrelated furniture survive conversion',()=>{
  const custom={type:'serpentine60',width_ft:7.5,height_ft:2};
  normalize(custom);
  assert.deepEqual([custom.width_in,custom.height_in],[90,24]);
  const narrower={type:'serpentine',width_in:60,height_in:24};
  normalize(narrower);
  assert.deepEqual([narrower.width_in,narrower.height_in],[60,24]);
  const round={type:'round60',width_in:60,height_in:60};
  normalize(round);
  assert.deepEqual(round,{type:'round60',width_in:60,height_in:60});
});

for(const page of ['floorplan','event-workspace','portal']) {
  test(page+' offers both options and uses the shared renderer',()=>{
    const src=readFileSync(new URL('../'+page+'.html',import.meta.url),'utf8');
    assert.ok(src.includes("['serpentine84','Serpentine Table – 84 in','Tables & Seating'"));
    assert.ok(src.includes("['serpentineRing','Serpentine Ring – 4 × 84 in','Tables & Seating'"));
    assert.ok(src.includes('serpentine84:'+(page==='floorplan'?'[84,30]':'[7,2.5]')));
    for(const part of ['serpentine-table.js','serpentine-table.css','SerpentineTable.draw(',
                       'SerpentineTable.normalize(','SerpentineTable.addRing(','serpentine84:5']) {
      assert.ok(src.includes(part),part);
    }
    assert.ok(!src.includes('M5 18 C34'));
  });
}
