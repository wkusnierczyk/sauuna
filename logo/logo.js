/* The Sauuna logo's drawing code. Copyright 2026 Wacław Kuśnierczyk. All rights reserved; not under the OFL or MIT.

   The logo is the wordmark "sauuna": its s, a and n are the font's, its two u's and their steam its own. The letters'
   shapes, the arcs and the pen come from the glyph lab (design/mocks/glyphs.html), the one source of shapes, as plain
   data through its window.sauunaLab.shapes (from another page, by message: logo.html): nothing of them is copied here.

     const lab = shapes(glyphSettings, SauunaLogo.parts(glyphSettings, logoSettings));   the lab's answer
     const logo = SauunaLogo(glyphSettings, logoSettings, lab);
     logo.draw(ctx, W, H, ink, heat);  logo.svg();  await logo.png(2048);  logo.favicon(canvas);

   A classic script, not a module, so logo.html works opened from disk (file://). logo.html is its page, with the
   controls; tools/logo.mjs writes the files of logo/ with it, tools/specimen.mjs the product page's. The settings are
   take-a-logo.json's, by the same names. Lengths are in cap heights, y up from the baseline. */
const SauunaLogo=(()=>{
const LETTERS=['s','a','n'];
/* the logo's u as a shape for the lab to stroke: width, stem or cup, handle; `base` is the width of the cup alone */
const cupW=P=>P.width*0.92*P.logoCup;
function logoU(P,mirror){const X=P.xheight,w=P.weight,base=cupW(P),hw=P.logoHandle==='on'?w*2.4+X*0.06:0;
  const L=w/2,R=base-w/2,B=w/2,T=X-w/2,cx=(L+R)/2,rx=(R-L)/2,strokes=[];
  if(P.logoBowl==='cup'){const ry=(T-B)*0.72;strokes.push([[L,T],{arc:[cx,B+ry,rx,ry,180,360]},[R,T]]);}
  else{const ry=(T-B)*0.5;strokes.push([[L,T],{arc:[cx,B+ry,rx,ry,180,360,[3]]}],[[R,T],[R,B]],{joint:[cx,B+ry,rx,ry,3]});}
  if(hw)strokes.push([{arc:[R,B+(T-B)*0.56,hw-w/2,(T-B)*0.33,90,-90]}]);
  return {w:base+hw,strokes,mirror};}
/* what the drawing needs of the lab, to pass to its shapes(): the letters, then the two u's */
const parts=(S,L)=>{const P={...S,...L};return [...LETTERS,logoU(P,false),logoU(P,P.logoFlip==='on')];};

/* the default colours are the product page's light-mode ink and heat; variants pass their own */
const INK='#1e1a16',HEAT='#d2541a';
/* the favicon's colourings, ground and ink; the page's is heat (owner, 2026-12-25) */
const FAVICON={heat:['#fff','#d2541a'],orange:['#000','#FF8A3D'],ink:['#fff','#1e1a16']};

/* `count` waves side by side around cx, each a sine of `cyc` cycles, from y 0 up to h */
function wavePaths(cx,count,h,amp,cyc,spread){
  const out=[];for(let i=0;i<count;i++){const x0=cx+(i-(count-1)/2)*spread,pts=[];
    for(let k=0;k<=24;k++){const t=k/24;pts.push([x0+amp*Math.sin(t*cyc*2*Math.PI),t*h]);}out.push(pts);}return out;}
/* the lab's pen strokes for a shape, replayed on a canvas in one colour */
function replay(ctx,ops,col){ctx.strokeStyle=col;ctx.fillStyle=col;
  for(const {op,path,...pen} of ops){Object.assign(ctx,pen);ctx.beginPath();for(const [f,...a] of path)ctx[f](...a);ctx[op]();}}
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};

/* Records the few canvas calls the wordmark uses as SVG paths; points are transformed, so the SVG has no transforms. */
class SvgCtx{
  constructor(){this.m=[1,0,0,1,0,0];this.st=[];this.out=[];this.d='';this.lineWidth=1;this.strokeStyle='#000';this.fillStyle='#000';this.lineCap='butt';this.lineJoin='miter';this.miterLimit=10;this.box=[1e9,1e9,-1e9,-1e9];}
  setTransform(a,b,c,d,e,f){this.m=[a,b,c,d,e,f];}
  save(){this.st.push({m:[...this.m],lw:this.lineWidth,ss:this.strokeStyle,fs:this.fillStyle,lc:this.lineCap,lj:this.lineJoin});}
  restore(){const t=this.st.pop();if(!t)return;this.m=t.m;this.lineWidth=t.lw;this.strokeStyle=t.ss;this.fillStyle=t.fs;this.lineCap=t.lc;this.lineJoin=t.lj;}
  translate(x,y){const[a,b,c,d,e,f]=this.m;this.m=[a,b,c,d,e+a*x+c*y,f+b*x+d*y];}
  scale(x,y){const[a,b,c,d,e,f]=this.m;this.m=[a*x,b*x,c*y,d*y,e,f];}
  k(){return Math.hypot(this.m[0],this.m[1]);}
  tp(x,y){const[a,b,c,d,e,f]=this.m;return[a*x+c*y+e,b*x+d*y+f];}
  pt(x,y){const[u,v]=this.tp(x,y);this.pts.push([u,v]);return u.toFixed(2)+' '+v.toFixed(2);}
  beginPath(){this.d='';this.pts=[];}
  moveTo(x,y){this.d+='M'+this.pt(x,y);}
  lineTo(x,y){this.d+='L'+this.pt(x,y);}
  closePath(){this.d+='Z';}
  arc(x,y,r,a0,a1){const n=32;for(let i=0;i<=n;i++){const a=a0+(Math.min(a1,a0+2*Math.PI)-a0)*i/n;this.d+=(i||!this.d?(i?'L':'M'):'L')+this.pt(x+r*Math.cos(a),y+r*Math.sin(a));}}
  rect(x,y,w,h){this.moveTo(x,y);this.lineTo(x+w,y);this.lineTo(x+w,y+h);this.lineTo(x,y+h);this.closePath();}
  grow(pad){for(const[u,v]of this.pts){this.box[0]=Math.min(this.box[0],u-pad);this.box[1]=Math.min(this.box[1],v-pad);this.box[2]=Math.max(this.box[2],u+pad);this.box[3]=Math.max(this.box[3],v+pad);}}
  stroke(){const w=this.lineWidth*this.k();this.grow(w/2);this.out.push(`<path d="${this.d}" fill="none" stroke="${this.strokeStyle}" stroke-width="${w.toFixed(2)}" stroke-linecap="${this.lineCap}" stroke-linejoin="${this.lineJoin}"/>`);}
  fill(){this.grow(0);this.out.push(`<path d="${this.d}" fill="${this.fillStyle}"/>`);}
  clearRect(){}
  svg(margin=8){const[x0,y0,x1,y1]=this.box,x=x0-margin,y=y0-margin,w=x1-x0+2*margin,h=y1-y0+2*margin;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" width="${Math.round(w)}" height="${Math.round(h)}" role="img" aria-label="sauuna">\n<title>sauuna</title>\n${this.out.join('\n')}\n</svg>\n`;}
}

function make(S,L,lab){
const P={...S,...L},[s,a,n,...us]=lab,LETTER={s,a,n};
const other=o=>make(S,{...L,...o},lab);   /* the same logo with some steam settings changed: the shapes stay */
const adv=g=>g.w+2*P.logoSpacing;
function strokeSteam(ctx,lines,w){
  for(const l of lines){
    if(P.logoSteamEnd!=='taper'){ctx.lineWidth=w;ctx.beginPath();l.forEach(([a,b],k)=>k?ctx.lineTo(a,b):ctx.moveTo(a,b));ctx.stroke();continue;}
    for(let k=0;k<l.length-1;k++){ctx.lineWidth=w*(1-0.65*k/(l.length-1));ctx.beginPath();ctx.moveTo(...l[k]);ctx.lineTo(...l[k+1]);ctx.stroke();}}}
/* a logo u's strokes as point lists, each segment cut to pieces no longer than w/2 (its ink: discs of radius w/2) */
function uInk(g){const step=P.weight/2;return g.d.concat(g.c).map(l=>{const out=[l[0]];
  for(let j=1;j<l.length;j++){const [x0,y0]=l[j-1],[x1,y1]=l[j],n=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/step));
    for(let m=1;m<=n;m++)out.push([x0+(x1-x0)*m/n,y0+(y1-y0)*m/n]);}return out;});}
/* half the ink width at point k of n of a wave drawn by strokeSteam: the widest piece that meets it */
const steamHalf=(sw,n,k)=>P.logoSteamEnd!=='taper'?sw/2:sw*(1-0.65*Math.max(0,k-1)/(n-1))/2;
/* how far the waves start above the x-height: the gap plus a stroke weight, but never so low that the wave's ink would
   enter the u's rim (its ink top is the x-height) */
const steamLift=()=>Math.max(P.weight*P.logoSteamWeight/2,P.logoSteamGap+P.weight);
/* the layout of a word that holds the two u's, in its own units (x from the first glyph's origin, y up from the
   baseline): the glyphs, their x and lift, and the waves as point lists, with their stroke weight */
function layout(word){
  const i0=word.indexOf('uu'),gs=[...word].map((ch,i)=>i===i0?us[0]:i===i0+1?us[1]:LETTER[ch]);
  const cup=cupW(P),cxOf=i=>i===i0+1&&P.logoFlip==='on'?gs[i].w-cup/2:cup/2;   /* the middle of a u's cup */
  const pull=P.logoOverlap*(cup+2*P.logoSpacing);
  const total=gs.reduce((a,g)=>a+adv(g),0)-pull;
  const dyOf=i=>i===i0?P.logoRise*P.xheight:i===i0+1?-P.logoRise*P.xheight:0;
  const y0=P.xheight+steamLift(),h=P.logoSteamHeight,amp=P.logoSteamAmp,sw=P.weight*P.logoSteamWeight;
  const xs=[];let x=0;gs.forEach((g,i)=>{if(i===i0+1)x-=pull;xs.push(x+P.logoSpacing);x+=adv(g);});
  const waves=[];
  /* shared over both u's: one wave more than per u, at least two */
  if(P.logoWaves>0){
    const ca=xs[i0]+cxOf(i0),cb=xs[i0+1]+cxOf(i0+1),top=Math.max(dyOf(i0),dyOf(i0+1));
    const paths=P.logoSteam==='shared'
      ?wavePaths((ca+cb)/2,Math.max(2,P.logoWaves+1),h,amp,P.logoSteamCycles,Math.max(cup*0.5,Math.abs(cb-ca)/2))
      :[i0,i0+1].flatMap(i=>wavePaths(xs[i]+cxOf(i),P.logoWaves,h,amp,P.logoSteamCycles,cup*0.42));
    /* aligned: every wave at the height of the higher u; attached: each at its own u's height */
    for(const w of paths){const x0=w[0][0];let dy=P.logoSteamLevel==='aligned'?top:Math.abs(x0-ca)<=Math.abs(x0-cb)?dyOf(i0):dyOf(i0+1);
      /* below a gap of 0, a wave also stays out of both u's ink, the other u's too where it passes over it: every
         stroke of the u (stems, bowl, handle), sampled at most w/2 apart, a disc of radius w/2 at each sample, and
         each point of the wave a disc as wide as the widest piece that meets it; never higher than at a gap of 0, so
         the slider moves the waves steadily (where they already touch at 0, they come no closer) */
      if(P.logoSteamGap<0){let need=0;const hw=P.weight/2;
        for(const i of [i0,i0+1])for(const l of uInk(gs[i]))for(const [ux,uy] of l){const cx=xs[i]+ux,cy=uy+dyOf(i);
          w.forEach(([x,y],k)=>{const R=hw+steamHalf(sw,w.length,k),dx=Math.abs(x-cx);
            if(dx<R)need=Math.max(need,cy+Math.sqrt(R*R-dx*dx)-(y+y0+dy));});}
        dy+=Math.min(need,Math.max(sw/2,P.weight)-steamLift());}
      waves.push(w.map(([x,y])=>[x,y+y0+dy]));}}
  return {gs,xs,dyOf,total,waves,sw};
}
/* the wordmark centred on cx, baseline at base, cap height `cap` px unless it must shrink to maxW */
function wordmark(ctx,cx0,base,cap,maxW,col,steamCol,word='sauuna'){
  const {gs,xs,dyOf,total,waves,sw}=layout(word),sc=Math.min(cap,maxW/total),ox=cx0-total*sc/2;
  ctx.save();ctx.translate(ox,base);ctx.scale(sc,-sc);
  gs.forEach((g,i)=>{ctx.save();ctx.translate(xs[i],dyOf(i));replay(ctx,g.pen,col);ctx.restore();});
  if(waves.length){ctx.strokeStyle=steamCol;ctx.lineCap='round';for(const w of waves)strokeSteam(ctx,[w],sw);}
  ctx.restore();
}
/* where the logo sits in a W × H picture: its middle, its baseline, the cap height and the most width it may take */
function place(W,H){const tall=P.xheight*(1+P.logoRise)+steamLift()+P.logoSteamHeight+0.1;
  return [W/2,H*0.9-P.logoRise*P.xheight*H*0.7/tall,H*0.78/tall,W*0.92];}
function draw(ctx,W,H,col,steamCol,word='sauuna'){
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);
  wordmark(ctx,...place(W,H),col,steamCol,word);
}
/* the favicon, on a square canvas, in two shapes: 'waves', the logo's waves alone (three in Take A), their ink box
   fitted to the square, and 'uu', the two u's with no waves. The product page's is the defaults, the waves in the
   logo's heat on white (owner, 2026-12-25); the others are for comparison */
function favicon(cv,scheme='heat',shape='waves'){const [bg,ink]=FAVICON[scheme],ctx=cv.getContext('2d'),W=cv.width;ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle=bg;ctx.fillRect(0,0,W,W);
  const S=W*4,tmp=canvas(S,S),t=tmp.getContext('2d');
  if(shape==='waves'){
    /* the waves' ink box from their geometry, not from pixels (so no wave is clipped, and the fit does not hang on
       anti-aliasing): each point widened by half the widest piece that meets it (strokeSteam's taper) */
    const {waves,sw}=(P.logoWaves>0?api:other({logoWaves:1})).layout('uu');
    let x0=1/0,y0=1/0,x1=-1/0,y1=-1/0;
    for(const w of waves)w.forEach(([x,y],k)=>{const r=steamHalf(sw,w.length,k);x0=Math.min(x0,x-r);x1=Math.max(x1,x+r);y0=Math.min(y0,y-r);y1=Math.max(y1,y+r);});
    const k=S*0.84/Math.max(x1-x0,y1-y0);
    t.translate(S/2,S/2);t.scale(k,-k);t.translate(-(x0+x1)/2,-(y0+y1)/2);t.strokeStyle=ink;t.lineCap='round';
    for(const w of waves)strokeSteam(t,[w],sw);
  }else other({logoWaves:0,logoSteamHeight:0,logoSteamGap:-1}).draw(t,S,S,ink,ink,'uu');
  ctx.imageSmoothingEnabled=true;ctx.drawImage(tmp,0,0,W,W);}
/* the export, drawn in a 1280 × 420 picture and cut to its ink */
const EXPORT=[1280,420];
function svg(ink=INK,heat=HEAT){const c=new SvgCtx();draw(c,...EXPORT,ink,heat);return c.svg();}
/* the PNG, as a data URL, is the SVG rasterised, so the two always match */
function png(width=2048,ink=INK,heat=HEAT){
  return new Promise((res,rej)=>{const text=svg(ink,heat),m=text.match(/width="(\d+)" height="(\d+)"/),w=+m[1],h=+m[2],img=new Image();
    img.onload=()=>{const cv=canvas(width,Math.round(width*h/w));cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);res(cv.toDataURL('image/png'));};
    img.onerror=()=>rej(new Error('the logo\'s SVG does not decode'));
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(text);});}
/* where the wordmark lies in the exported SVG, for a page that shows the SVG in the logo's place (the lab's dials): its
   middle x, its baseline y, its cap height and its advance width, in the SVG's units; and its heat colour */
function frame(){const [x,y,cap,maxW]=place(...EXPORT),{total}=layout('sauuna'),k=Math.min(cap,maxW/total);
  return {x,y,cap:k,width:total*k,heat:HEAT};}
const api={draw,wordmark,favicon,svg,png,frame,layout};
return api;}
return Object.assign(make,{parts,INK,HEAT});
})();
