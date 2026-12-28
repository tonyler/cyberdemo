// Development aid only: contact sheet of the canvas at given beats. Not part of the site.
window.sheet=(bs,c=4,ms=1100)=>{window.done=0;const S=document.createElement('canvas');document.getElementById('sheet')?.remove();S.id='sheet';const w=innerWidth,h=innerHeight;S.width=w;S.height=h;
const g=S.getContext('2d'),cv=document.getElementById('stage'),r=Math.ceil(bs.length/c),cw=w/c,ch=cw*h/w;window.fps=[];
(async()=>{for(let i=0;i<bs.length;i++){scrollTo({top:bs[i]/16*(document.documentElement.scrollHeight-innerHeight),behavior:'instant'});const t0=performance.now();let n=0;
await new Promise(f=>{const k=()=>{n++;if(performance.now()-t0>ms)requestAnimationFrame(()=>{g.drawImage(cv,(i%c)*cw,(i/c|0)*ch,cw-2,ch-2);f()});else requestAnimationFrame(k)};k()});fps.push(Math.round(n/ms*1000))}
S.style.cssText='position:fixed;inset:0;z-index:99;width:100%;height:100%;background:#c33';document.body.append(S);window.done=1})()}
