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

/* The lab gives a curve as points joined by straight lines, which show as facets on a large logo (#49). `curved` draws the
   same path with real curves: cubics through or within NEAR of the points, in the direction the curve has at each end of a
   piece, so they join without a kink. A corner stays one: the letters' are right angles, where the points of the tightest
   round the settings allow turn by half that. A segment of LONG or more is a
   straight line. Lengths are in cap heights */
const NEAR=1e-4,FLAT=5e-5,LONG=0.1,TURN=Math.cos(65*Math.PI/180);
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1],len=a=>Math.sqrt(dot(a,a)),unit=a=>{const l=len(a);return [a[0]/l,a[1]/l];};
const along=(a,d,k)=>[a[0]+d[0]*k,a[1]+d[1]*k];
const bezier=([a,b,c,d],t)=>{const u=1-t;return [0,1].map(i=>u*u*u*a[i]+3*u*u*t*b[i]+3*u*t*t*c[i]+t*t*t*d[i]);};
/* the cubics along the points p, which leave in direction a and arrive in direction b: one, its handles the least
   squares', where it is NEAR enough; else two, cut at the point `way` (the direction there) that it misses most */
function fit(p,a,b,way){const n=p.length-1,A=p[0],D=p[n],far=len(sub(D,A));
  let at=[0];for(let i=1;i<=n;i++)at.push(at[i-1]+len(sub(p[i],p[i-1])));at=at.map(v=>v/at[n]);
  /* no handle reaches past the box of the two ends, so a curve never passes a round's top or side, where one always ends */
  const most=v=>Math.min(...[0,1].map(i=>v[i]?Math.abs((D[i]-A[i])/v[i]):Infinity));
  let c,miss,worst;
  for(let round=0;round<8;round++){
    let aa=0,ab=0,bb=0,xa=0,xb=0;
    for(let i=1;i<n;i++){const t=at[i],u=1-t,f=3*u*u*t,g=3*u*t*t,q=u*u*(1+2*t),r=t*t*(1+2*u),e=[0,1].map(k=>p[i][k]-q*A[k]-r*D[k]);
      aa+=f*f;ab-=f*g*dot(a,b);bb+=g*g;xa+=f*dot(e,a);xb-=g*dot(e,b);}
    const det=aa*bb-ab*ab;let h=far/3,k=far/3;
    if(n>2&&det>1e-12){const H=(xa*bb-xb*ab)/det,K=(xb*aa-xa*ab)/det;if(H>far/50&&K>far/50&&H<2*far&&K<2*far){h=H;k=K;}}
    c=[A,along(A,a,Math.min(h,most(a))),along(D,b,-Math.min(k,most(b))),D];miss=0;worst=0;
    /* each point's nearest place on the curve, by a step of Newton's, for the next round */
    at=at.map((t,i)=>{const e=sub(bezier(c,t),p[i]),d=1e-4,v=sub(bezier(c,t+d),bezier(c,t-d)).map(x=>x/(2*d));
      const m=len(e);if(m>miss){miss=m;worst=i;}return i&&i<n?Math.min(1,Math.max(0,t-dot(e,v)/dot(v,v))):t;});
    if(miss<=NEAR)return [c];}
  if(n<2)return [c];
  const m=Math.min(n-1,Math.max(1,worst));
  return [...fit(p.slice(0,m+1),a,way[m],way.slice(0,m+1)),...fit(p.slice(m),way[m],b,way.slice(m))];}
function curved(path){const shut=path[path.length-1][0]==='closePath';
  const p=[];for(const [f,x,y] of path)if(f!=='closePath'&&!(p.length&&len(sub([x,y],p[p.length-1]))<1e-9))p.push([x,y]);
  if(shut&&len(sub(p[0],p[p.length-1]))>1e-9)p.push(p[0]);
  const n=p.length-1;if(n<2||path.some(([f])=>f!=='moveTo'&&f!=='lineTo'&&f!=='closePath'))return path;
  /* the flats exactly flat: at a round's top or side, the points beside it within FLAT of its line go onto it. Edges that run
     all but together, as two strokes' do at a joint, leave a faint streak inside the ink in Chromium; edges that run as one do not */
  const q=k=>shut?(k+n)%n:k;
  for(let e=0;e<n;e++)for(const c of [0,1]){const off=k=>p[q(k)]?p[q(k)][c]-p[e][c]:NaN;if(!(off(e-1)*off(e+1)>=0))continue;
    for(const d of [1,-1])for(let k=e+d;Math.abs(k-e)<n&&Math.abs(off(k))<FLAT;k+=d)p[q(k)]=p[q(k)].map((v,i)=>i===c?p[e][c]:v);}
  if(shut)p[n]=p[0];
  const h=[],u=[];for(let i=0;i<n;i++){const d=sub(p[i+1],p[i]);h.push(len(d));u.push(unit(d));}
  /* the direction at each point, or none at a corner or an end: a straight line's beside one, level or upright at the top, the
     bottom and the sides of a round, elsewhere that of the parabola through the point and its neighbours */
  const way=p.map((q,i)=>{const o=(i+n-1)%n,k=i%n;if(!shut&&(i===0||i===n)||dot(u[o],u[k])<TURN)return null;
    if(h[o]>=LONG||h[k]>=LONG)return h[o]>=h[k]?u[o]:u[k];
    const d=[0,1].map(c=>u[o][c]*h[k]+u[k][c]*h[o]);
    return u[o][1]*u[k][1]<=0?[Math.sign(d[0]),0]:u[o][0]*u[k][0]<=0?[0,Math.sign(d[1])]:unit(d);});
  const out=[['moveTo',...p[0]]];
  for(let i=0;i<n;){if(h[i]>=LONG){out.push(['lineTo',...p[++i]]);continue;}
    /* on to the next corner, straight line or extreme */
    let j=i+1;while(j<n&&way[j]&&way[j][0]&&way[j][1]&&h[j]<LONG)j++;
    const end=(e,f)=>f>=i&&f<j?unit(along(u[e],sub(u[e],u[f]),h[e]/(h[e]+h[f]))):u[e];   /* at a free end the curve turns on as beside it */
    for(const [,c,d,e] of fit(p.slice(i,j+1),way[i]??end(i,i+1),way[j]??end(j-1,j-2),way.slice(i,j+1)))out.push(['bezierCurveTo',...c,...d,...e]);
    i=j;}
  if(shut)out.push(['closePath']);return out;}
/* the lab's pen strokes for shapes, [pen strokes, x, y] each, replayed on a canvas in one colour: all of one pen as one path,
   so that where strokes overlap, an edge they share is painted once and is no heavier there (#49) */
function replay(ctx,shapes,col){ctx.strokeStyle=col;ctx.fillStyle=col;
  const pens=new Map();
  for(const [ops,x,y] of shapes)for(const {op,path,...pen} of ops){const k=JSON.stringify([op,pen]);if(!pens.has(k))pens.set(k,{op,pen,paths:[]});pens.get(k).paths.push([path,x,y]);}
  for(const {op,pen,paths} of pens.values()){Object.assign(ctx,pen);ctx.beginPath();
    for(const [path,x,y] of paths){ctx.save();ctx.translate(x,y);for(const [f,...a] of path)ctx[f](...a);ctx.restore();}
    ctx[op]();}}
/* adds to the path a wave of steam as one outline, to be filled (#49): a sine of `cyc` cycles from its foot [x, y] up by h, amp to either side, w wide at its
   foot and `tip` of that at its top, thinning evenly, with round ends. The outline is that of a pen as wide as the wave is
   at each place, so it leaves the middle line at the angle at which the wave thins */
const wavePoint=([x,y],{h,amp,cyc},t)=>[x+amp*Math.sin(t*cyc*2*Math.PI),y+t*h];
const waveHalf=({w,tip},t)=>w*(1-(1-tip)*t)/2;
function waveOutline(ctx,at,wave){const {h,amp,cyc,w,tip}=wave,turn=cyc*2*Math.PI,n=Math.max(12,Math.ceil(cyc*24)),d=1e-4;
  /* the unit normals of the outline at t, on the right going up (side 1) and on the left (-1) */
  const normal=(t,side)=>{const v=[amp*turn*Math.cos(t*turn),h],l=len(v),k=w*(1-tip)/2/l,m=side*Math.sqrt(Math.max(0,1-k*k));
    return [(k*v[0]+m*v[1])/l,(k*v[1]-m*v[0])/l];};
  const edge=(t,side)=>along(wavePoint(at,wave,t),normal(t,side),waveHalf(wave,t));
  const speed=(t,side)=>sub(edge(t+d,side),edge(t-d,side)).map(v=>v/(2*d));
  const curve=(a,da,b,db)=>ctx.bezierCurveTo(a[0]+da[0]/3,a[1]+da[1]/3,b[0]-db[0]/3,b[1]-db[1]/3,...b);
  const run=(side,from,to)=>{const s=(to-from)/n,way=t=>speed(t,side).map(v=>v*s);
    for(let i=0;i<n;i++){const a=from+s*i,b=from+s*(i+1);curve(edge(a,side),way(a),edge(b,side),way(b));}};
  /* a round end, from one normal over the end to the other, in two halves, turning to the left as the outline does */
  const cap=(t,side)=>{const c=wavePoint(at,wave,t),r=waveHalf(wave,t),a=normal(t,side),b=normal(t,-side),up=[amp*turn*Math.cos(t*turn),h];
    const m=unit(up).map(v=>v*(t?1:-1)),left=([x,y],k)=>[-y*k,x*k];
    for(const [p,q] of [[a,m],[m,b]]){const c2=Math.sqrt((1+dot(p,q))/2),k=4*r*Math.sqrt((1-c2)/(1+c2));curve(along(c,p,r),left(p,k),along(c,q,r),left(q,k));}};
  ctx.moveTo(...edge(0,1));run(1,0,1);cap(1,1);run(-1,1,0);cap(0,-1);ctx.closePath();}
function fillWaves(ctx,feet,wave,col){ctx.fillStyle=col;ctx.beginPath();for(const at of feet)waveOutline(ctx,at,wave);ctx.fill();}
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
  pt(x,y){const[u,v]=this.tp(x,y);this.pts.push([u,v]);return +u.toFixed(3)+' '+ +v.toFixed(3);}
  beginPath(){this.d='';this.pts=[];}
  moveTo(x,y){this.d+='M'+this.pt(x,y);}
  lineTo(x,y){this.d+='L'+this.pt(x,y);}
  /* the ends and, for the box, the places where the curve runs level or upright */
  bezierCurveTo(...c){const a=this.pts[this.pts.length-1],[b,e,f]=[0,2,4].map(i=>this.tp(c[i],c[i+1]));
    this.d+='C'+this.pt(c[0],c[1])+' '+this.pt(c[2],c[3])+' '+this.pt(c[4],c[5]);this.pts.length-=3;
    for(const k of [0,1]){const A=f[k]-a[k]+3*(b[k]-e[k]),B=2*(a[k]-2*b[k]+e[k]),C=b[k]-a[k],q=Math.sqrt(Math.max(0,B*B-4*A*C));
      for(const t of Math.abs(A)<1e-12?[-C/B]:[(-B+q)/(2*A),(-B-q)/(2*A)])if(t>0&&t<1)this.pts.push(bezier([a,b,e,f],t));}
    this.pts.push(f);}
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
const P={...S,...L},[s,a,n,...us]=lab.map(g=>({...g,pen:g.pen.map(o=>o.op==='stroke'?{...o,path:curved(o.path)}:o)})),LETTER={s,a,n};
const other=o=>make(S,{...L,...o},lab);   /* the same logo with some steam settings changed: the shapes stay */
const adv=g=>g.w+2*P.logoSpacing;
/* a logo u's strokes as point lists, each segment cut to pieces no longer than w/2 (its ink: discs of radius w/2) */
function uInk(g){const step=P.weight/2;return g.d.concat(g.c).map(l=>{const out=[l[0]];
  for(let j=1;j<l.length;j++){const [x0,y0]=l[j-1],[x1,y1]=l[j],n=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/step));
    for(let m=1;m<=n;m++)out.push([x0+(x1-x0)*m/n,y0+(y1-y0)*m/n]);}return out;});}
/* the waves' shape, theirs all; a tapering one ends at 0.377 of its foot's width */
const wave={h:P.logoSteamHeight,amp:P.logoSteamAmp,cyc:P.logoSteamCycles,w:P.weight*P.logoSteamWeight,tip:P.logoSteamEnd==='taper'?1-0.65*23/24:1};
/* its swing is held where its first bend, the heaviest, would come tighter than the pen there, whose edge would fold: the
   curvature at a swing's end is amp × turn² / h², turn its angle from foot to top. The logo's own swing is 0.81 of that hold */
wave.amp=Math.min(wave.amp,0.95*(wave.h/(wave.cyc*2*Math.PI))**2/waveHalf(wave,0.25/wave.cyc));
/* a wave's ink as discs, close enough to stand for it: [x, y, radius] */
const waveInk=at=>Array.from({length:97},(_,i)=>[...wavePoint(at,wave,i/96),waveHalf(wave,i/96)]);
/* how far the waves start above the x-height: the gap plus a stroke weight, but never so low that the wave's ink would
   enter the u's rim (its ink top is the x-height) */
const steamLift=()=>Math.max(P.weight*P.logoSteamWeight/2,P.logoSteamGap+P.weight);
/* the layout of a word that holds the two u's, in its own units (x from the first glyph's origin, y up from the
   baseline): the glyphs, their x and lift, and the waves' feet, [x, y] of their middle lines */
function layout(word){
  const i0=word.indexOf('uu'),gs=[...word].map((ch,i)=>i===i0?us[0]:i===i0+1?us[1]:LETTER[ch]);
  const cup=cupW(P),cxOf=i=>i===i0+1&&P.logoFlip==='on'?gs[i].w-cup/2:cup/2;   /* the middle of a u's cup */
  const pull=P.logoOverlap*(cup+2*P.logoSpacing);
  const total=gs.reduce((a,g)=>a+adv(g),0)-pull;
  const dyOf=i=>i===i0?P.logoRise*P.xheight:i===i0+1?-P.logoRise*P.xheight:0;
  const y0=P.xheight+steamLift();
  const xs=[];let x=0;gs.forEach((g,i)=>{if(i===i0+1)x-=pull;xs.push(x+P.logoSpacing);x+=adv(g);});
  const waves=[];
  /* shared over both u's: one wave more than per u, at least two */
  if(P.logoWaves>0){
    const ca=xs[i0]+cxOf(i0),cb=xs[i0+1]+cxOf(i0+1),top=Math.max(dyOf(i0),dyOf(i0+1));
    /* `count` waves side by side around cx */
    const row=(cx,count,spread)=>Array.from({length:count},(_,i)=>cx+(i-(count-1)/2)*spread);
    const feet=P.logoSteam==='shared'?row((ca+cb)/2,Math.max(2,P.logoWaves+1),Math.max(cup*0.5,Math.abs(cb-ca)/2)):[i0,i0+1].flatMap(i=>row(xs[i]+cxOf(i),P.logoWaves,cup*0.42));
    /* aligned: every wave at the height of the higher u; attached: each at its own u's height */
    for(const x0 of feet){let dy=P.logoSteamLevel==='aligned'?top:Math.abs(x0-ca)<=Math.abs(x0-cb)?dyOf(i0):dyOf(i0+1);
      /* below a gap of 0, a wave also stays out of both u's ink, the other u's too where it passes over it: every
         stroke of the u (stems, bowl, handle), sampled at most w/2 apart, a disc of radius w/2 at each sample; the
         wave as waveInk's discs; never higher than at a gap of 0, so
         the slider moves the waves steadily (where they already touch at 0, they come no closer) */
      if(P.logoSteamGap<0){let need=0;const hw=P.weight/2,ink=waveInk([x0,y0+dy]);
        for(const i of [i0,i0+1])for(const l of uInk(gs[i]))for(const [ux,uy] of l){const cx=xs[i]+ux,cy=uy+dyOf(i);
          for(const [x,y,r] of ink){const R=hw+r,dx=Math.abs(x-cx);if(dx<R)need=Math.max(need,cy+Math.sqrt(R*R-dx*dx)-y);}}
        dy+=Math.min(need,Math.max(wave.w/2,P.weight)-steamLift());}
      waves.push([x0,y0+dy]);}}
  return {gs,xs,dyOf,total,waves};
}
/* the wordmark centred on cx, baseline at base, cap height `cap` px unless it must shrink to maxW */
function wordmark(ctx,cx0,base,cap,maxW,col,steamCol,word='sauuna'){
  const {gs,xs,dyOf,total,waves}=layout(word),sc=Math.min(cap,maxW/total),ox=cx0-total*sc/2;
  ctx.save();ctx.translate(ox,base);ctx.scale(sc,-sc);
  replay(ctx,gs.map((g,i)=>[g.pen,xs[i],dyOf(i)]),col);
  if(waves.length)fillWaves(ctx,waves,wave,steamCol);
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
       anti-aliasing) */
    const {waves}=(P.logoWaves>0?api:other({logoWaves:1})).layout('uu');
    let x0=1/0,y0=1/0,x1=-1/0,y1=-1/0;
    for(const at of waves)for(const [x,y,r] of waveInk(at)){x0=Math.min(x0,x-r);x1=Math.max(x1,x+r);y0=Math.min(y0,y-r);y1=Math.max(y1,y+r);}
    const k=S*0.84/Math.max(x1-x0,y1-y0);
    t.translate(S/2,S/2);t.scale(k,-k);t.translate(-(x0+x1)/2,-(y0+y1)/2);
    fillWaves(t,waves,wave,ink);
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
