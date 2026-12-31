import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setImmediate as settle} from 'node:timers/promises';
import vm from 'node:vm';

const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const layoutScript = source('assets/inspiration-layout.js');
const item = {id:'pin', x:3, y:4, width:22, height:28, rotation:0, z_index:1, lock_version:1};

// Drive the actual pointer listeners. The card and the resize handle capture
// their own events, so pointermove and pointerup go to the same target.
function element() {
  const listeners = new Map();
  return {
    dataset:{moodId:item.id}, classList:{toggle(){}}, setPointerCapture(){},
    querySelectorAll:()=>[], querySelector:()=>null, closest:()=>null,
    setAttribute(name,value){ this[name] = value; },
    addEventListener(name,fn){ listeners.set(name,fn); },
    removeEventListener(name){ listeners.delete(name); },
    drag(dx,dy,finish='pointerup') {
      const event = {pointerId:1, button:0, isPrimary:true, target:this, preventDefault(){}, stopPropagation(){}};
      listeners.get('pointerdown')({...event, type:'pointerdown', clientX:0, clientY:0});
      for (const type of ['pointermove',finish]) {
        listeners.get(type)({...event, type, clientX:dx, clientY:dy});
      }
    }
  };
}

function openBoard(page, {delayFirst, staleReply=false, row=item}={}) {
  const client = page === 'portal.html';
  const html = source(page);
  assert.match(html, /<script\b[^>]*src=["'][^"']*assets\/inspiration-layout\.js/);
  const start = html.indexOf('function scSpecial(');
  const end = html.indexOf(client ? 'function clientStartFloorClickMode(' : 'function adminPhysicalDims(', start);
  assert.ok(start >= 0 && end > start, 'Cannot locate the inspiration handlers in ' + page);
  const card = element(), handle = element(), status = {textContent:''};
  card.querySelector = selector => selector === '.mood-resize' ? handle : null;
  const host = {querySelectorAll:()=>[card], getBoundingClientRect:()=>({width:1000,height:1000})};
  const elements = client ? {'#inspiration':host,'#clientMoodSaveState':status}
    : {'#adminMoodBoard':host,'#adminMoodSaveState':status};
  const query = selector => elements[selector] ?? null;
  const requests = [], messages = [], stored = {...row};
  const layout = {items:{[row.id]:{x:row.x,y:row.y,w:row.width,h:row.height,r:row.rotation,z:row.z_index}}};
  const portal = {designItems:[{...row}], inspiration_board_layout:layout};
  const context = vm.createContext({
    URL, location:{href:"https://example.test/"+page+"?id=event-1"},
    structuredClone, host, $:query, document:{querySelector:query,getElementById:id=>query('#'+id)},
    id:'event-1', esc:String, escapeHtml:String, labelize:String,
    SC_BOARD_TITLE:'__SC_BOARD_LAYOUT__', SC_FLOOR_TITLE:'__SC_FLOOR_PLAN__',
    data:{designItems:portal.designItems,booking:{portal_data:portal}}, state:{portal},
    toast:message=>messages.push(message),
    async api(action,body) {
      const request = structuredClone(body);
      requests.push(request);
      assert.equal(action,'design-update');
      assert.equal(request.id,stored.id);
      if (requests.length === 1) await delayFirst;
      if (request.lock_version !== stored.lock_version) throw new Error('Version conflict');
      // Even a new version is insufficient if the echoed geometry is stale.
      if (!staleReply) Object.assign(stored,request);
      stored.lock_version++;
      return {ok:true, item:{...stored}};
    }
  });
  vm.runInContext('window=globalThis',context);
  vm.runInContext(layoutScript,context);
  if (!client) {
    vm.runInContext(html.slice(html.indexOf('function designPanel('),html.indexOf('function floorPlanPanel(')),context);
  }
  vm.runInContext(html.slice(start,end),context);
  const render = () => vm.runInContext(client ? 'renderMoodBoardClient()' : 'host.innerHTML=designPanel(); bindAdminMoodBoard()',context);
  render();
  return {card,handle,host,render,status,stored,requests,messages};
}

for (const page of ['event-workspace.html','portal.html']) {
  test(page + ' keeps a move, then resize, then second move across reload', async () => {
    const {card,handle,host,render,stored,status} = openBoard(page);
    card.drag(100,100);
    await settle();
    assert.deepEqual([stored.x,stored.y],[13,14]);
    handle.drag(100,50);
    await settle();
    assert.deepEqual([stored.width,stored.height],[32,33]);
    card.drag(-100,50);
    await settle();
    assert.match(status.textContent,/saved/i);
    const expected = /left:3%;top:19%;width:32%;height:33%/;
    render();
    assert.match(host.innerHTML,expected);
    assert.match(openBoard(page,{row:stored}).host.innerHTML,expected);
  });

  test(page + ' queues rapid edits with the last acknowledged version', async () => {
    let release;
    const delayFirst = new Promise(resolve=>{ release=resolve; });
    const {card,handle,requests,stored,messages} = openBoard(page,{delayFirst});
    card.drag(100,100);
    await settle();
    handle.drag(50,100);
    await settle();
    assert.equal(requests.length,1);
    assert.equal(messages.length,0);
    release();
    await settle();
    assert.deepEqual(requests.map(r=>r.lock_version),[1,2]);
    assert.deepEqual([stored.x,stored.y,stored.width,stored.height],[13,14,27,38]);
    assert.equal(messages.filter(m=>/saved/i.test(m)).length,1);
  });

  test(page + ' rejects a successful response containing stale geometry', async () => {
    const {card,status,messages,requests} = openBoard(page,{staleReply:true});
    card.drag(100,100);
    await settle();
    assert.equal(requests.length,1);
    assert.ok(!messages.includes('Dream board position saved'));
    assert.match(status.textContent,/fail|error|retry|reload|could not|unable/i);
  });

  test(page + ' leaves a concurrent edit intact after a version conflict', async () => {
    const {card,status,stored,requests} = openBoard(page);
    Object.assign(stored,{x:25,lock_version:2});
    card.drag(100,100);
    await settle();
    assert.deepEqual(requests.map(r=>r.lock_version),[1]);
    assert.equal(stored.x,25);
    assert.match(status.textContent,/fail|conflict|reload/i);
  });

  test(page + ' rolls back interrupted drags and resizes without saving', async () => {
    const {card,handle,requests,messages} = openBoard(page);
    card.drag(100,100,'pointercancel');
    handle.drag(50,50,'lostpointercapture');
    await settle();
    assert.match(card.style,/left:3%;top:4%;width:22%;height:28%/);
    assert.equal(requests.length,0);
    assert.equal(messages.length,0);
  });
}
