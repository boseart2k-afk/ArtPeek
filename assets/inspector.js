const mb=b=>b<1048576?(b/1024).toFixed(1)+' KB':(b/1048576).toFixed(1)+' MB';
function embeddedDpi(u,v){
  if(u[0]===137&&u[1]===80){for(let o=8;o+12<=u.length;){const n=v.getUint32(o),t=String.fromCharCode(...u.subarray(o+4,o+8));if(t==='pHYs'&&u[o+16]===1)return Math.round(v.getUint32(o+8)*.0254);if(t==='IDAT')break;o+=12+n;}}
  if(u[0]===255&&u[1]===216&&u[3]===224&&(u[13]===1||u[13]===2))return Math.round(v.getUint16(14)*(u[13]===2?2.54:1));
  return 0;
}
async function inspect(){
  const name=App.name(),my=job,s=$('sheet'),NA='Not available';s.hidden=false;s.textContent='Reading details…';
  const d=JSON.parse(App.details(name)),ext=name.includes('.')?name.split('.').pop().toUpperCase():NA;
  const date=t=>t?new Date(t).toLocaleString():NA,dims={},color={},doc={};
  const size=(w,h,label)=>{let a=w,b=h;while(b)[a,b]=[b,a%b];dims[label]=w+' × '+h+' px';dims['Aspect ratio']=w/a<100?w/a+':'+h/a:(w/h).toFixed(2)+':1';};
  try{
    const buf=await (await fetch('file?info'+my)).arrayBuffer(),u=new Uint8Array(buf),v=new DataView(buf);
    const sig=String.fromCharCode(...u.subarray(0,4));
    if(sig==='8BPS'){
      size(v.getUint32(18),v.getUint32(14),'Canvas');
      color['Color mode']={0:'Bitmap',1:'Grayscale',2:'Indexed',3:'RGB',4:'CMYK',7:'Multichannel',8:'Duotone',9:'Lab'}[v.getUint16(24)]||NA;
      color['Bit depth']=v.getUint16(22)+'-bit';color['Channels']=v.getUint16(12);
      const res=cur&&cur.psd.imageResources&&cur.psd.imageResources.resolutionInfo;
      dims.DPI=res?Math.round(res.horizontalResolution*(res.horizontalResolutionUnit==='PPCM'?2.54:1)):NA;
      let n=0;const walk=l=>(l||[]).forEach(x=>{if(x.children)walk(x.children);else n++;});
      if(cur){walk(cur.psd.children);doc.Layers=n||NA;}else doc.Layers=NA;
    }else if(cur&&cur.pdf){
      const pg=await cur.pdf.getPage(cur.page),b=pg.getViewport({scale:1}),meta=(await cur.pdf.getMetadata()).info||{};
      dims['Page '+cur.page+' size']=(b.width*25.4/72).toFixed(1)+' × '+(b.height*25.4/72).toFixed(1)+' mm';
      doc.Pages=cur.pdf.numPages;doc.Title=meta.Title||NA;doc.Author=meta.Author||NA;doc.Software=meta.Creator||NA;
      const c=(meta.CreationDate||'').match(/^D:(\d{4})(\d\d)(\d\d)/);doc.Created=c?c.slice(1).join('-'):NA;
    }else if(cur){
      const vector=['DXF','PLT','DST'].includes(ext);
      if(vector){if(ext==='DST')doc.Stitches=(cur.note.match(/(\d+) stitches/)||[])[1]||NA;doc.Note=cur.note.replace(/^ · /,'').trim()||NA;}
      else{size(cur.canvas.width,cur.canvas.height,ext==='CDR'||ext==='EPS'?'Preview size (not original)':ext==='SVG'?'Preview size':'Image size');
        if(ext==='PNG'||ext.startsWith('JP'))dims.DPI=embeddedDpi(u,v)||NA;}
    }else doc.Preview=NA;
  }catch(e){doc.Note='Some details could not be read';}
  if(my!==job)return;
  const groups={'File overview':{Name:name,Format:ext,Size:mb(d.size),'Modified':date(d.modified),'Last opened':date(d.opened)},'Dimensions':dims,'Color':color,'Document':doc};
  let text='';s.replaceChildren(item('← Close',()=>s.hidden=true),el('h2','File Inspector'));
  for(const [title,rows] of Object.entries(groups)){
    if(!Object.keys(rows).length)continue;
    const box=el('section');box.append(el('h4',title));text+=title+'\n';
    for(const [k,val] of Object.entries(rows)){const r=el('div');r.className='kv';r.append(el('span',k),el('span',String(val)));box.append(r);text+=k+': '+val+'\n';}
    s.append(box);
  }
  s.append(item('Copy details',()=>App.copyText(text)),item('Share file',()=>App.sendFile(name,false)),item('Open in another app',()=>App.sendFile(name,true)));
  if(cur)s.append(item('Export preview (PNG)',()=>App.share(cur.canvas.toDataURL('image/png'))));
}
