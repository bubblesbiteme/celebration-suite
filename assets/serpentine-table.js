// Shared by the planning workspace, the standalone editor and the client portal.
(function (root) {
  'use strict';
  const single = 'serpentine84';
  const legacy = new Set(['serpentine', 'serpentine60']);
  const inches = (value, feet, fallback) => +value>0 ? +value : +feet>0 ? +feet*12 : fallback;

  function normalize(item) {
    const old = legacy.has(item.type);
    if (!old && item.type!==single) return;
    const width = inches(item.width_in,item.width_ft,84);
    const depth = inches(item.height_in,item.height_ft,30);
    // Only upgrade the previous stock dimensions. Once converted, even a
    // manually chosen 60-inch width is retained on all subsequent loads.
    item.width_in = old && width===60 && depth===30 ? 84 : width;
    item.height_in = depth;
    delete item.width_ft;
    delete item.height_ft;
    item.type = single;
    item.kind = 'serpentine';
    if (legacy.has(item.catalog_key)) item.catalog_key = single;
    if (old && item.label==='Serpentine Table – 60 in') item.label='Serpentine Table – '+item.width_in+' in';
  }

  // In plan view, width is the chord across the outer tips and depth is
  // the thickness of the tabletop. The footprint includes the curved rise.
  function geometry(width=84, depth=30) {
    const outer = width/Math.SQRT2;
    const inner = Math.max(outer - depth, outer * .01);
    const rise = outer-width/2;
    const height = outer-inner/Math.SQRT2;
    const inset = (outer-inner)/Math.SQRT2;
    const path = `M0 ${rise} A${outer} ${outer} 0 0 1 ${width} ${rise} L${width-inset} ${height} A${inner} ${inner} 0 0 0 ${inset} ${height} Z`;
    return {width,height,outer,inner,path,offset:outer-height/2};
  }

  // Derive scale from normalized reference points so the ring also closes
  // after a window resize, on hidden tabs and in a resized print copy.
  function scale(width,height,calibration) {
    const points=calibration?.points;
    const distance=Number(calibration?.inches ?? (calibration?.feet*12));
    if (points?.length===2 && distance>0) {
      const [a,b]=points;
      const span=Math.hypot((b.x-a.x)*width,(b.y-a.y)*height);
      if (span>0) return distance/span;
    }
    return 1;
  }

  function ring(x,y,width,height,calibration) {
    const k=scale(width,height,calibration);
    const {outer,offset}=geometry();
    const center=(pos,size)=>{
      const margin=Math.min(.5,(outer+24)/(size*k));
      return Math.max(margin,Math.min(1-margin,pos));
    };
    const cx=center(x,width),cy=center(y,height);
    return [[0,-1],[1,0],[0,1],[-1,0]].map(([dx,dy],i)=>({
      rotation:i*90,x:cx+dx*offset/(width*k),y:cy+dy*offset/(height*k)
    }));
  }

  // Create four real table records through the caller's normal constructor.
  // Only snap the center. Snapping each piece would introduce gaps at the joints.
  function addRing(items,create,x,y,width,height,calibration) {
    const labels=new Set(items.map(item=>item.label));
    let number=1;
    for (const point of ring(x,y,width,height,calibration)) {
      const item=create(single,point.x,point.y);
      while (labels.has('Table '+number)) number++;
      item.label='Table '+number++;
      item.rotation=point.rotation;
      items.push(item);
    }
  }

  function room(canvas,width,height) {
    canvas.classList.add('fp-scale-room');
    canvas.style.setProperty('--fp-room-height',(height/width*100)+'%');
  }

  function draw(el,item,width,height,calibration,count,standalone=false) {
    const k=scale(width,height,calibration);
    const g=geometry(Number(item.width_in),Number(item.height_in));
    el.style.width=g.width/(width*k)*100+'%';
    el.style.height=g.height/(height*k)*100+'%';
    const caption=document.createElement('div');
    caption.className='fp-curve-caption';
    caption.style.top=((g.outer-g.inner)/2+g.height*.035)/g.height*100+'%';
    const rotation=((Number(item.rotation)||0)%360+360)%360;
    if (rotation>90 && rotation<=270) caption.style.transform='translate(-50%,-50%) rotate(180deg)';
    caption.append(...el.childNodes);
    el.innerHTML=`<svg class="fp-shape-svg" viewBox="0 0 ${g.width} ${g.height}" preserveAspectRatio="none" aria-hidden="true"><path d="${g.path}"/></svg>`;
    el.append(caption);
    if (item.show_chairs===false || !count) return;

    const layer=document.createElement('span');
    layer.className=standalone ? 'fp-table-chair-layer' : 'fp-seat-layer';
    layer.setAttribute('aria-hidden','true');
    for (let i=0;i<count;i++) {
      const degrees=(i+.5)*90/count-45;
      const angle=degrees*Math.PI/180;
      const radius=g.outer+11;
      const chair=document.createElement('span');
      chair.className=standalone ? 'fp-table-chair' : 'fp-seat-symbol';
      chair.style.left=(50+Math.sin(angle)*radius/g.width*100)+'%';
      chair.style.top=(g.outer-Math.cos(angle)*radius)/g.height*100+'%';
      chair.style.width=18/g.width*100+'%';
      chair.style.height=18/g.height*100+'%';
      chair.style.transform=`translate(-50%,-50%) rotate(${degrees}deg)`;
      layer.append(chair);
    }
    el.append(layer);
  }

  root.SerpentineTable={normalize,geometry,scale,ring,addRing,room,draw};
})(globalThis);
