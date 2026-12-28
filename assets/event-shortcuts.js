// Only fetch the event's public upload URL. Never generate a QR from the
// planner's workspace URL, invitation URL or client access token.
(function(){
  async function bindPhoto(element,id) {
    const endpoint='/.netlify/functions/guest-photo-gallery?event_id='+encodeURIComponent(id);
    const status=element.querySelector('[data-qr-status]');
    const controls=element.querySelector('[data-qr-actions]');
    const frame=element.querySelector('[data-qr-image]');
    let canvas;
    async function load(enable=false) {
      controls.replaceChildren();
      element.setAttribute('aria-busy','true');
      status.textContent=enable?'Turning on uploads…':'Loading your photo code…';
      try {
        const r=await fetch(endpoint+(enable?'':'&qr_only=1'),enable?{
          method:'PATCH',headers:{'content-type':'application/json'},
          body:JSON.stringify({action:'settings',enabled:true})
        }:{cache:'no-store'});
        const result=await r.json();
        if(!r.ok || !result.public_url || !result.gallery || (enable&&!result.gallery.enabled))throw Error();
        const url=new URL(result.public_url);
        if(!['https:','http:'].includes(url.protocol) || url.pathname!=='/guest-photo-upload.html' || !url.searchParams.get('token'))throw Error();
        canvas=CSGuestQR.canvas(result.public_url);
        canvas.setAttribute('role','img');
        canvas.setAttribute('aria-label','Scan to upload guest photos');
        frame.replaceChildren(canvas);
        const on=result.gallery.enabled;
        element.dataset.enabled=String(on);
        status.textContent=on?'Uploads are on. Guests can scan this code with their phone camera.':'Uploads are off. Turn them on before guests scan. This code stays the same.';
        if(!on)add('Turn on uploads',()=>load(true));
        add('Download QR',()=>{
          const a=document.createElement('a');
          a.download='guest-photo-qr.png';
          a.href=canvas.toDataURL('image/png');
          a.click();
        });
        add('Copy upload link',async e=>{
          try{
            await navigator.clipboard.writeText(result.public_url);
            e.currentTarget?.blur();
            e.target.textContent='Link copied';
          }catch{window.prompt('Copy the guest photo upload link',result.public_url)}
        });
      } catch {
        status.textContent=enable?'Could not confirm uploads are on. Refresh the code to check.':'Could not load the photo code. Check your connection or open the gallery.';
        add('Refresh code',()=>load());
      } finally {element.removeAttribute('aria-busy')}
    }
    function add(label,fn){
      const btn=document.createElement('button');
      btn.type='button';btn.textContent=label;btn.onclick=fn;
      controls.append(btn);
    }
    await load();
  }
  window.CSEventPhotos={bindPhoto};
})();
