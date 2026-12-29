function cv(w,h,white){const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));if(white){const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);}return c;}
function drawLines(lines,unitCm){
  let a=1/0,b=1/0,c=-1/0,d=-1/0;
  for(const l of lines)for(const [x,y] of l.pts){a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y);}
  if(!(c>=a))throw 'nopdf';
  const s=1960/Math.max(c-a,d-b,1e-9),k=cv((c-a)*s+40,(d-b)*s+40,true),g=k.getContext('2d');g.lineWidth=2;g.lineJoin='round';
  for(const l of lines){g.strokeStyle=l.color||'#111';g.beginPath();l.pts.forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](20+(x-a)*s,20+(d-y)*s));g.stroke();}
  return {canvas:k,cmPx:unitCm/s,w:(c-a)*unitCm,h:(d-b)*unitCm};
}
function arc(x,y,r,a,b){if(b<=a)b+=360;const p=[];for(let i=0;i<=72;i++){const t=(a+(b-a)*i/72)*Math.PI/180;p.push([x+r*Math.cos(t),y+r*Math.sin(t)]);}return p;}
function dxf(text){
  const t=text.split(/\r?\n/),blocks={},top=[];let list=top,sec='',e=null,poly=null,units=0;
  for(let i=0;i+1<t.length;i+=2){
    const code=+t[i],v=t[i+1].trim();
    if(code===9&&v==='$INSUNITS'){units=+(t[i+3]||0);continue;}
    if(code===0){
      if(v==='SECTION'||v==='ENDSEC'||v==='EOF'){sec='';e=null;continue;}
      if(v==='BLOCK'){e={type:'BLOCK',v:[]};list=[];e.list=list;continue;}
      if(v==='ENDBLK'){list=top;e=null;continue;}
      if(v==='VERTEX'&&poly){e={type:'VERTEX',v:[]};poly.vs.push(e);continue;}
      if(v==='SEQEND'){poly=null;e=null;continue;}
      e={type:v,v:[],vs:[]};if(v==='POLYLINE')poly=e;if(sec==='ENTITIES'||sec==='BLOCKS')list.push(e);continue;
    }
    if(code===2&&!e&&!sec){sec=v;continue;}
    if(e){e.v.push([code,v]);if(e.type==='BLOCK'&&code===2)blocks[v]=e;}
  }
  const out=[],skipped=new Set();
  function walk(ents,f,depth){
    for(const e of ents){
      const get=(c,d=0)=>{const m=e.v.find(q=>q[0]===c);return m?+m[1]:d;},all=c=>e.v.filter(q=>q[0]===c).map(q=>+q[1]);
      const add=p=>out.push({pts:p.map(f)});
      if(e.type==='LINE')add([[get(10),get(20)],[get(11),get(21)]]);
      else if(e.type==='LWPOLYLINE'||e.type==='SPLINE'){const x=all(10),y=all(20),p=x.map((q,i)=>[q,y[i]]);if(get(70)&1&&p.length)p.push(p[0]);add(p);}
      else if(e.type==='POLYLINE'){const p=e.vs.map(q=>[+(q.v.find(r=>r[0]===10)||[0,0])[1],+(q.v.find(r=>r[0]===20)||[0,0])[1]]);if(get(70)&1&&p.length)p.push(p[0]);add(p);}
      else if(e.type==='CIRCLE')add(arc(get(10),get(20),get(40),0,360));
      else if(e.type==='ARC')add(arc(get(10),get(20),get(40),get(50),get(51)));
      else if(e.type==='INSERT'&&depth<5){
        const n=(e.v.find(q=>q[0]===2)||[])[1],bl=blocks[n];if(!bl)continue;
        const g=c=>{const m=bl.v.find(q=>q[0]===c);return m?+m[1]:0;},bx=g(10),by=g(20),sx=get(41,1),sy=get(42,1),r=get(50)*Math.PI/180,ox=get(10),oy=get(20);
        walk(bl.list,([x,y])=>{x=(x-bx)*sx;y=(y-by)*sy;return f([ox+x*Math.cos(r)-y*Math.sin(r),oy+x*Math.sin(r)+y*Math.cos(r)]);},depth+1);
      }else skipped.add(e.type);
    }
  }
  walk(top,q=>q,0);
  const u={1:2.54,4:.1,5:1,6:100}[units],r=drawLines(out,u||.1);
  r.unitless=!u;r.note=(u?'':' (no unit in file, assumed mm)')+(skipped.size?' · not drawn: '+[...skipped].join(', '):'');
  return r;
}
function plt(text){
  const lines=[];let x=0,y=0,down=false,rel=false,cur=null;
  for(const m of text.matchAll(/(PU|PD|PA|PR)([-\d.,\s]*)/g)){
    if(m[1]==='PU'){down=false;cur=null;}if(m[1]==='PD')down=true;if(m[1]==='PA')rel=false;if(m[1]==='PR')rel=true;
    const n=(m[2].match(/-?[\d.]+/g)||[]).map(Number);
    for(let i=0;i+1<n.length;i+=2){
      const nx=rel?x+n[i]:n[i],ny=rel?y+n[i+1]:n[i+1];
      if(down){if(!cur){cur={pts:[[x,y]]};lines.push(cur);}cur.pts.push([nx,ny]);}else cur=null;
      x=nx;y=ny;
    }
  }
  return drawLines(lines,.0025);
}
function dst(buf){
  const d=new Uint8Array(buf),colors=['#1d4ed8','#dc2626','#15803d','#b45309','#7e22ce','#0e7490','#111111'],lines=[];
  const val=(b,m)=>m.reduce((s,[i,bit,v])=>s+(b[i]&bit?v:0),0);
  const X=[[0,1,1],[0,2,-1],[0,4,9],[0,8,-9],[1,1,3],[1,2,-3],[1,4,27],[1,8,-27],[2,4,81],[2,8,-81]];
  const Y=[[0,128,1],[0,64,-1],[0,32,9],[0,16,-9],[1,128,3],[1,64,-3],[1,32,27],[1,16,-27],[2,32,81],[2,16,-81]];
  let x=0,y=0,n=0,col=0,cur=null;
  for(let i=512;i+2<d.length;i+=3){
    const b=d.subarray(i,i+3);if((b[2]&0xF3)===0xF3)break;
    const px=x,py=y;x+=val(b,X);y+=val(b,Y);
    if((b[2]&0xC3)===0xC3){col++;cur=null;}else if(b[2]&0x80){cur=null;}
    else{if(!cur){cur={pts:[[px,py]],color:colors[col%7]};lines.push(cur);}cur.pts.push([x,y]);n++;}
  }
  const r=drawLines(lines,.01);
  r.note=' · '+n+' stitches, '+(col+1)+' color blocks, '+r.w.toFixed(1)+' × '+r.h.toFixed(1)+' cm. Colors shown are not the real thread colors.';
  return r;
}
async function image(blob){
  const url=URL.createObjectURL(blob),im=new Image();
  try{im.src=url;await im.decode();
    const w=im.naturalWidth||1000,h=im.naturalHeight||1000,s=Math.min(1,3000/Math.max(w,h)),c=cv(w*s,h*s);
    c.getContext('2d').drawImage(im,0,0,c.width,c.height);return {canvas:c,cmPx:2.54/(72*s),note:' (assumed 72 DPI)'};
  }finally{URL.revokeObjectURL(url);}
}
function tiff(buf){
  const ifd=UTIF.decode(buf)[0];UTIF.decodeImage(buf,ifd);
  if(!ifd.width||ifd.width*ifd.height>4e7)throw 'nopdf';
  const c=cv(ifd.width,ifd.height),g=c.getContext('2d'),d=g.createImageData(c.width,c.height);d.data.set(UTIF.toRGBA8(ifd));g.putImageData(d,0,0);
  const dpi=ifd.t282?ifd.t282[0]*(ifd.t296&&ifd.t296[0]===3?2.54:1):0;
  return {canvas:c,cmPx:2.54/(dpi||72),note:dpi?'':' (assumed 72 DPI)'};
}
function dibToBlob(d){
  const v=new DataView(d.buffer,d.byteOffset,d.byteLength),hs=v.getUint32(0,true);
  if(hs<12||hs>124||d.length<hs)throw 'nopdf';
  const bits=hs>=16?v.getUint16(14,true):v.getUint16(10,true),comp=hs>=20?v.getUint32(16,true):0,used=hs>=36?v.getUint32(32,true):0;
  const pal=bits<=8?(used||(1<<bits))*(hs===12?3:4):0,masks=(hs===40&&(comp===3||comp===6))?(comp===3?12:16):0,off=14+hs+masks+pal;
  const h=new Uint8Array(14);h[0]=66;h[1]=77;new DataView(h.buffer).setUint32(2,14+d.length,true);new DataView(h.buffer).setUint32(10,off,true);
  return new Blob([h,d],{type:'image/bmp'});
}
function riffDisp(u,s,e,depth){
  const v=new DataView(u.buffer,u.byteOffset,u.byteLength);
  while(s+8<=e){
    const id=String.fromCharCode(u[s],u[s+1],u[s+2],u[s+3]),n=v.getUint32(s+4,true),b=s+8;
    if(id==='DISP'&&b+n<=e+1)return u.subarray(b+4,Math.min(b+n,e));
    if((id==='RIFF'||id==='LIST')&&depth<6){const r=riffDisp(u,b+4,Math.min(b+n,e),depth+1);if(r)return r;}
    s=b+n+(n&1);
  }
  return null;
}
async function cdr(buf){
  const v=new DataView(buf),u=new Uint8Array(buf);
  if(u[0]===0x52&&u[1]===0x49&&u[2]===0x46&&u[3]===0x46){
    const d=riffDisp(u,0,u.length,0);
    if(!d||d.length<40)throw 'nopdf';
    const r=await image(dibToBlob(d));r.cmPx=0;r.note=' · CDR preview only (old CorelDRAW format)';return r;
  }
  if(!(u[0]===0x50&&u[1]===0x4B))throw 'nopdf';
  let e=buf.byteLength-22;
  while(e>0&&v.getUint32(e,true)!==0x06054b50)e--;
  if(e<=0)throw 'nopdf';
  let o=v.getUint32(e+16,true);const found=[];
  for(let i=v.getUint16(e+10,true);i>0&&o+46<=buf.byteLength;i--){
    const n=v.getUint16(o+28,true),name=new TextDecoder().decode(u.subarray(o+46,o+46+n));
    if(/(previews?|thumbnails?)\/.*\.(png|bmp|jpe?g)$/i.test(name))found.push({name,method:v.getUint16(o+10,true),len:v.getUint32(o+20,true),at:v.getUint32(o+42,true)});
    o+=46+n+v.getUint16(o+30,true)+v.getUint16(o+32,true);
  }
  const shots=[];
  for(const f of found){
    try{
      const at=f.at+30+v.getUint16(f.at+26,true)+v.getUint16(f.at+28,true);
      let blob=new Blob([u.subarray(at,at+f.len)]);
      if(f.method===8)blob=await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      const r=await image(blob),page=f.name.split('/').pop().match(/page[ _-]?(\d+)/i);
      r.page=page?+page[1]:0;r.area=r.canvas.width*r.canvas.height;shots.push(r);
    }catch(x){}
  }
  if(!shots.length)throw 'nopdf';
  shots.sort((a,b)=>b.area-a.area);
  const pages=new Map();for(const s of shots)if(s.page&&!pages.has(s.page))pages.set(s.page,s);
  const list=[...pages.keys()].sort((a,b)=>a-b).map(k=>pages.get(k));
  // Show the sharpest image first; page previews are offered separately.
  const r=shots[0];r.cmPx=0;r.note=' · CDR preview only ('+r.canvas.width+' × '+r.canvas.height+' px), not full quality';
  r.shots=list.length>1||(list.length===1&&list[0]!==r)?[r,...list.filter(s=>s!==r)]:null;
  return r;
}
async function other(buf,name){
  const x=(name.split('.').pop()||'').toLowerCase(),text=()=>new TextDecoder().decode(buf);
  if(x==='dxf')return dxf(text());
  if(x==='plt'||x==='hpgl')return plt(text());
  if(x==='dst')return dst(buf);
  if(x==='tif'||x==='tiff')return tiff(buf);
  if(x==='cdr')return cdr(buf);
  if(x==='svg')return image(new Blob([buf],{type:'image/svg+xml'}));
  if(/^(png|jpe?g|webp|gif|bmp)$/.test(x))return image(new Blob([buf]));
  if(x==='eps'&&new DataView(buf).getUint32(0)===0xC5D0D3C6){
    const v=new DataView(buf),at=v.getUint32(20,true),n=v.getUint32(24,true);
    if(n){const r=tiff(buf.slice(at,at+n));r.cmPx=0;r.note=' · EPS preview only';return r;}
  }
  throw 'nopdf';
}
function layerView(p){
  const G={multiply:'multiply',screen:'screen',overlay:'overlay',darken:'darken',lighten:'lighten',difference:'difference','color dodge':'color-dodge','color burn':'color-burn','hard light':'hard-light','soft light':'soft-light'};
  const all=[];(function walk(l,depth,parent){for(const x of l){const n={x,depth,parent,on:!x.hidden};all.push(n);if(x.children)walk(x.children,depth+1,n);}})(p.psd.children||[],0,null);
  const paintLayers=solo=>{
    const c=cv(p.psd.width,p.psd.height),g=c.getContext('2d');
    for(const n of all){
      if(!n.x.canvas)continue;
      let on=true,alpha=1,under=false;
      for(let q=n;q;q=q.parent){on=on&&q.on;alpha*=q.x.opacity===undefined?1:q.x.opacity;if(q===solo)under=true;}
      if(solo?!under:!on)continue;
      g.globalAlpha=alpha;g.globalCompositeOperation=G[n.x.blendMode]||'source-over';g.drawImage(n.x.canvas,n.x.left||0,n.x.top||0);
    }
    paint(p,c);$('info').textContent='Layer view is approximate: effects and masks may differ.';
  };
  const box=document.createElement('div');box.append(item('Show original',()=>{paint(p,p.psd.canvas);$('info').textContent='';}));
  [...all].reverse().forEach(n=>{
    const row=el('div'),eye=el('button'),solo=el('button','Only',()=>paintLayers(n)),label=el('span',' '+(n.x.name||'Layer'));
    const set=()=>eye.textContent=n.on?'👁':'—';set();eye.onclick=()=>{n.on=!n.on;set();paintLayers();};
    row.style.cssText='display:flex;gap:8px;align-items:center;margin:4px 0 4px '+n.depth*16+'px';label.style.flex='1';
    row.append(eye,label,solo);box.append(row);
  });
  return box;
}
