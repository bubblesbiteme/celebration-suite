// One queue per open board. Snapshot the gesture now, but read the row version
// only once the preceding save has returned. The server owns the version.
(function (root) {
  'use strict';
  const fields = ['x', 'y', 'width', 'height', 'rotation', 'z_index'];
  const geometry = p => ({x:p.x, y:p.y, width:p.w, height:p.h, rotation:p.r ?? 0, z_index:p.z ?? 1});
  const position = row => ({x:+row.x, y:+row.y, w:+row.width, h:+row.height, r:+row.rotation, z:+row.z_index});

  function verify(result, payload) {
    const row = result?.item;
    // Coordinates in tenant_inspiration_items are stored to three decimal places.
    if (result?.ok !== true || !row || String(row.id) !== String(payload.id) ||
        Number(row.lock_version) !== payload.lock_version + 1 ||
        fields.some(k => k in payload && (row[k] == null || !Number.isFinite(+row[k]) ||
          !Number.isFinite(+payload[k]) || Math.abs(+row[k] - payload[k]) > 0.000501))) {
      throw new Error('Could not confirm this change. Reload to check the saved layout.');
    }
    return row;
  }

  function create({findItem, write, onSaved, status, notify}) {
    let saveChain = Promise.resolve(), pending = 0, editing = false, revision = 0, confirmed = false;
    const drafts = new Map();
    function show(text) {
      const el = status();
      if (el) el.textContent = text;
    }
    function updateStatus() {
      if (editing) show('Editing…');
      else if (pending) show('Saving…');
      else if (drafts.size) show('Save failed. Retry the edit or reload to see the saved layout.');
      else show(confirmed ? 'Saved' : '');
    }
    function save(id, changes, message) {
      const snapshot = {...changes};
      drafts.set(id, snapshot);
      revision++;
      pending++;
      updateStatus();
      saveChain = saveChain.then(async () => {
        let saved = false;
        try {
          const item = findItem(id);
          if (!item) throw new Error('Image unavailable. Reload the board.');
          const payload = {...snapshot, id, lock_version:Number(item.lock_version) || 1};
          const row = verify(await write(payload), payload);
          onSaved(row);
          if (drafts.get(id) === snapshot) drafts.delete(id);
          confirmed = saved = true;
        } catch (error) {
          notify(error.message, true);
        } finally {
          pending--;
          updateStatus();
        }
        if (saved && !pending && !editing && !drafts.size && message) notify(message);
        return saved;
      });
      return saveChain;
    }
    root.addEventListener?.('beforeunload', e => {
      if (pending || editing) { e.preventDefault(); e.returnValue = ''; }
    });
    return {
      save, updateStatus,
      get revision() { return revision; },
      get busy() { return editing || pending > 0; },
      get unsaved() { return drafts.size > 0; },
      flush: () => saveChain,
      reset() { drafts.clear(); confirmed = false; updateStatus(); },
      begin() { editing = true; revision++; updateStatus(); },
      end() { editing = false; updateStatus(); },
      // Keep a queued or failed gesture visible when switching tabs.
      restore(layout) {
        for (const [id, changes] of drafts) {
          if (layout.items[id]) Object.assign(layout.items[id], position(changes));
        }
      }
    };
  }

  function board({items, portal, write, status, notify}) {
    const findItem = id => items()?.find(x => String(x.id) === String(id));
    return create({findItem, write, status, notify, onSaved(row) {
      const item = findItem(row.id);
      if (!item) return;
      Object.assign(item, row);
      const pd = portal();
      if (pd) {
        const layout = pd.inspiration_board_layout || (pd.inspiration_board_layout = {});
        if (!layout.items) layout.items = {};
        layout.items[row.id] = position(row);
      }
    }});
  }

  // The workspace and portal use identical cards. Keep each live position
  // bound to the card until the next render, even while a request is running.
  function bind(host, layout, saves, {selectId, style, enlarge, bindActions}) {
    const cards = [...host.querySelectorAll('.mood-card')];
    const select = card => {
      cards.forEach(c => c.classList.toggle('selected', c === card));
      selectId(card?.dataset.moodId || null);
    };
    const layers = () => Object.values(layout.items).map(v => Number(v.z) || 0);
    saves.updateStatus();
    for (const card of cards) {
      const id = String(card.dataset.moodId), p = layout.items[id];
      if (!p) continue;
      const draw = () => card.setAttribute('style', style(p));
      const save = message => saves.save(id, geometry(p), message);
      card.ondblclick = e => {
        if (e.target.closest('button,select')) return;
        const img = card.querySelector('img');
        if (img) enlarge(img.src, img.alt);
      };
      card.onclick = e => { if (!e.target.closest('button,select')) select(card); };
      bindActions?.(card);
      function transform(button, change, message) {
        button?.addEventListener('click', e => {
          e.stopPropagation();
          change();
          select(card);
          draw();
          save(message);
        });
      }
      card.querySelectorAll('[data-mood-rotate]').forEach(button =>
        transform(button, () => { p.r += Number(button.dataset.moodRotate); }, 'Rotation saved'));
      transform(card.querySelector('[data-mood-front]'), () => { p.z = Math.max(...layers(), 0) + 1; }, 'Layer order saved');
      transform(card.querySelector('[data-mood-back]'), () => { p.z = Math.min(...layers(), 1) - 1; }, 'Layer order saved');

      function gesture(target, resize) {
        target?.addEventListener('pointerdown', e => {
          if (e.isPrimary === false || (e.button != null && e.button !== 0)) return;
          if (!resize && e.target.closest('button,select,.mood-resize')) return;
          e.preventDefault();
          e.stopPropagation();
          select(card);
          target.setPointerCapture(e.pointerId);
          const rect = host.getBoundingClientRect(), start = {...p};
          saves.begin();
          function move(ev) {
            if (ev.pointerId !== e.pointerId) return;
            const dx = (ev.clientX - e.clientX) / rect.width * 100;
            const dy = (ev.clientY - e.clientY) / rect.height * 100;
            if (resize) {
              p.w = Math.max(10, Math.min(55, start.w + dx));
              p.h = Math.max(10, Math.min(60, start.h + dy));
            } else {
              p.x = Math.max(0, Math.min(100 - p.w, start.x + dx));
              p.y = Math.max(0, Math.min(100 - p.h, start.y + dy));
            }
            draw();
          }
          function finish(ev) {
            if (ev.pointerId !== e.pointerId) return;
            target.removeEventListener('pointermove', move);
            for (const name of ['pointerup','pointercancel','lostpointercapture']) target.removeEventListener(name, finish);
            if (ev.type === 'pointercancel' || ev.type === 'lostpointercapture') {
              Object.assign(p, start);
              draw();
            } else if (p.x !== start.x || p.y !== start.y || p.w !== start.w || p.h !== start.h) {
              save(resize ? 'Image size saved' : 'Dream board position saved');
            }
            saves.end();
          }
          target.addEventListener('pointermove', move);
          for (const name of ['pointerup','pointercancel','lostpointercapture']) target.addEventListener(name, finish);
        });
      }
      gesture(card.querySelector('.mood-resize'), true);
      gesture(card, false);
    }
    host.onclick = e => { if (e.target === host) select(null); };
  }
  root.InspirationLayout = {create, board, bind};
})(typeof window === 'undefined' ? globalThis : window);
