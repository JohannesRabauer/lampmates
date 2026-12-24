export const COMMON = `#version 300 es
precision highp float; precision highp int;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
vec3 film(float x){ return .5+.5*cos(6.28318*(x+vec3(0.,.33,.67))); }
`;
export const QUAD_VS = `#version 300 es
in vec2 a; out vec2 uv; void main(){ uv=a*.5+.5; gl_Position=vec4(a,0.,1.); }`;

const SDF = `
uniform sampler2D uSdf; uniform vec2 uSize; uniform vec4 uCam; // cam.xy, half extents
float sdf(vec2 p){ return (texture(uSdf,p/uSize).r-.5)*6.; }
vec2 grad(vec2 p){ float e=.12; vec2 g=vec2(sdf(p+vec2(e,0))-sdf(p-vec2(e,0)),sdf(p+vec2(0,e))-sdf(p-vec2(0,e))); return g/(length(g)+1e-4); }
`;

export const LIGHT_FS = COMMON + SDF + `
in vec2 uv; out vec4 o; uniform int uN; uniform vec4 uL[12]; uniform vec3 uC[12]; uniform int uSteps;
void main(){
  vec2 p=uCam.xy+(uv*2.-1.)*uCam.zw; float d=sdf(p), att=1.;
  if(d<.12){ vec2 n=grad(p); p+=n*(.14-d); att=exp(min(d,0.)*2.4); }
  vec3 c=vec3(0.);
  if(att>.02) for(int i=0;i<uN;i++){
    vec2 v=uL[i].xy-p; float l=length(v), r=uL[i].z; if(l>r) continue;
    float f=1.-l/r; f*=f; vec2 dir=v/(l+1e-4); float t=.1, sh=1.;
    for(int k=0;k<uSteps;k++){ if(t>l) break; float s=sdf(p+dir*t); sh=min(sh,.25+s*5./(t*.35+.4)); if(sh<.02) break; t+=clamp(s,.12,1.6); }
    c+=uC[i]*f*clamp(sh,0.,1.);
  }
  o=vec4(c*att,1.);
}`;

export const SCENE_FS = COMMON + SDF + `
in vec2 uv; out vec4 o; uniform float uT; uniform int uTheme; uniform sampler2D uLight; uniform sampler2D uTile; uniform float uBeat; uniform vec3 uAmb;
uniform sampler2D uOil;
float blobs(vec2 q,float seed){ // slow metaballs inside a lamp
  float f=0.; for(int i=0;i<4;i++){ float k=float(i)+seed*7.; float ph=uT*(.10+.05*hash(vec2(k,1.)))+hash(vec2(k,2.))*6.28;
    vec2 c=vec2(sin(ph*1.7+k)*.22, sin(ph)*.95); float r=.20+.12*hash(vec2(k,3.)); f+=r*r/(dot(q-c,q-c)+.004); } return f; }
vec3 pal(float s){ return s<.25?vec3(1.,.36,.12):s<.5?vec3(.95,.16,.5):s<.75?vec3(.42,.22,1.):vec3(.08,.75,.72); }
vec3 lamps(vec2 p,float par,float cell,float dim){
  vec2 w=p-uCam.xy*(1.-par); vec2 id=vec2(floor(w.x/cell),0.); vec2 q=vec2(mod(w.x,cell)-cell*.5, w.y-uCam.y*par*.0-7.-3.*hash(id+3.)); float s=hash(id+9.1);
  float hgt=2.6+1.6*hash(id+5.), wd=.62*mix(1.,.62,smoothstep(-hgt,hgt,q.y)); if(hash(id+77.)<.25) return vec3(0.);
  float e=abs(q.x)-wd*1.25; float body=smoothstep(.10,-.10,e)*smoothstep(0.,-.9,abs(q.y)-hgt);
  float f=blobs(vec2(q.x/1.3,q.y/hgt),s); vec3 c=pal(s);
  vec3 col=c*(.16+.10*smoothstep(1.,-1.,q.y/hgt))+c*1.5*smoothstep(.8,1.7,f)*(.55+.45*smoothstep(1.,-1.,q.y/hgt));
  col=col*body+c*.10*exp(-max(max(e,abs(q.y)-hgt),0.)*1.1); return col*dim;
}
vec3 back(vec2 p){
  vec2 v=uv*2.-1.; vec3 c;
  if(uTheme==4){ // inside the lamp
    float g=smoothstep(-1.2,1.1,v.y); c=mix(vec3(1.15,.34,.10),vec3(.30,.05,.33),g); vec2 q=p*.12; c*=.55+.6*fbm(q+vec2(uT*.03,-uT*.06)); c+=vec3(1.,.55,.2)*exp(-(v.y+1.1)*2.4)*.8; return c*.62; }
  vec2 far=p-uCam.xy*.82;
  if(uTheme==0){ c=mix(vec3(.10,.035,.05),vec3(.035,.018,.06),smoothstep(-1.,1.,v.y)); float sh=mod(far.y,3.4); c+=vec3(.12,.05,.025)*smoothstep(.16,.0,abs(sh-.1)); 
    vec2 b=vec2(mod(far.x,.9)-.45,sh-.2); float id=hash(floor(vec2(far.x/.9,far.y/3.4))); float ht=1.1+id; float wd=mix(.27,.09,smoothstep(ht*.6,ht*.75,b.y)); float bt=smoothstep(.04,-.04,max(abs(b.x)-wd,max(b.y-ht,-b.y))); vec3 bc=film(id*1.7)*vec3(.8,.5,.45); c+=bt*bc*(.05+.10*smoothstep(.1,.0,abs(b.x+.12)))*step(.25,id); }
  else if(uTheme==1){ c=mix(vec3(.02,.05,.06),vec3(.045,.02,.035),smoothstep(-1.,1.,v.y)); vec2 b=far*vec2(1.,2.); b.x+=mod(floor(b.y),2.)*.5; vec2 f=abs(fract(b)-.5); float br=smoothstep(.5,.42,max(f.x,f.y)); c*=.7+.5*br*(.6+.6*hash(floor(b)));
    float pp=abs(mod(far.y+1.5,5.)-2.5); float pipe=smoothstep(.36,.3,pp); c=mix(c,vec3(.10,.055,.035)*(.4+1.6*smoothstep(.3,.0,abs(pp-.1))),pipe); }
  else if(uTheme==2){ c=mix(vec3(.05,.015,.09),vec3(.02,.012,.05),smoothstep(-1.,1.,v.y)); vec2 g=vec2(atan(far.x-uCam.x*.0-3.,12.-far.y)*9.+uT*.25, length(far-vec2(3.,12.))*.7); vec2 f=fract(g)-.5; float sp=smoothstep(.22,.05,length(f*vec2(1.,.8))); c+=sp*film(hash(floor(g))+uT*.05)*.14*(.5+uBeat*.8);
    vec2 t=vec2(far.x,far.y)*.8; vec2 ft=abs(fract(t)-.5); c+=film(hash(floor(t))+floor(uT*.9)*.37)*.03*smoothstep(.48,.4,max(ft.x,ft.y)); }
  else { c=mix(vec3(.13,.05,.13),vec3(.012,.016,.05),smoothstep(-.7,.9,v.y)); vec2 s=far*2.2; float st=hash(floor(s)); c+=step(.965,st)*smoothstep(.22,.0,length(fract(s)-.5))*(.35+.35*sin(uT*2.+st*90.));
    vec2 m=v*vec2(uCam.z/uCam.w,1.)-vec2(.9,.55); c+=vec3(1.,.85,.62)*(smoothstep(.17,.155,length(m))*.75+.10*exp(-length(m)*3.));
    for(int k=0;k<2;k++){ float par=k==0?.7:.5; vec2 q=p-uCam.xy*par; float bx=floor(q.x/(2.6+float(k))); float ht=(k==0?6.5:4.)+4.*hash(vec2(bx,float(k)+2.)); if(q.y<ht){ c=mix(vec3(.035,.02,.06),vec3(.018,.012,.035),float(k)); vec2 wq=q*vec2(2.4,1.7); vec2 wf=abs(fract(wq)-.5); c+=step(.72,hash(floor(wq)+float(k)))*smoothstep(.34,.28,max(wf.x,wf.y))*vec3(.40,.22,.08)*(k==0?.35:.6); } } }
  c*=uTheme==3?1.25:1.75; if(uTheme<3) c+=lamps(p,.35,7.,.24)+lamps(p,.6,11.,.40);
  return c;
}
void main(){
  vec2 p=uCam.xy+(uv*2.-1.)*uCam.zw; float d=sdf(p); vec3 L=texture(uLight,uv).rgb;
  vec3 c=back(p); vec3 lit=L+uAmb; float px=uCam.w*2./float(textureSize(uLight,0).y)*.6;
  c*=.62+.38*smoothstep(0.,1.6,d); c+=c*L*1.6+L*.035;
  vec2 ouv=p/uSize; float oil=texture(uOil,ouv).r;
  if(uTheme==4&&d>0.){ float gl=smoothstep(.55,.15,abs(p.x-9.+3.6-(p.y-1.)*.105))*smoothstep(1.5,4.,p.y)*smoothstep(15.5,12.,p.y); c+=vec3(1.,.8,.7)*gl*.07; }
  if(oil>.5){ float wv=sin(p.x*2.+uT*1.6)*.06+sin(p.x*5.-uT*2.3)*.03; float up=uTheme==4?1.:texture(uOil,(p+vec2(0.,.16+wv))/uSize).r; vec3 oc=mix(vec3(1.0,.42,.10),vec3(.7,.10,.42),.5+.5*sin(p.x*.25+uT*.2)); float f=fbm(p*.5+vec2(uT*.1,-uT*.25)); c=c*.55+oc*(.07+.16*f+.35*L); c+=oc*step(up,.5)*.9; float bu=hash(floor(p*2.+vec2(0.,-uT*1.2))); c+=oc*step(.97,bu)*smoothstep(.3,.0,length(fract(p*2.+vec2(0.,-uT*1.2))-.5))*.6; }
  if(uTheme==4&&d<px){
    float ax=abs(p.x-9.), e=-d; vec2 v=uv*2.-1.; vec3 s=mix(vec3(.085,.028,.055),vec3(.03,.012,.045),smoothstep(-1.,1.,v.y)); s+=vec3(1.,.32,.12)*.20*exp(-max(e-.3,0.)*.42)*(.8+.2*sin(uT*.6)); s+=vec3(.5,.12,.5)*.10*exp(-abs(p.y-14.)*.2)*exp(-e*.3);
    float fl=smoothstep(.0,-.35,p.y+2.2)*step(ax,40.); s+=vec3(.20,.07,.04)*fl*exp(-ax*.13);
    float bw=5.35+max(0.,1.-p.y)*.55, base=max(ax-bw,max(p.y-1.,-p.y-2.2)); float cw=3.62-(p.y-16.)*.42, cap=max(ax-cw,max(16.-p.y,p.y-18.3)); float br=min(base,cap);
    vec3 bc=vec3(.62,.36,.12)*(.25+.9*pow(.5+.5*cos((p.x-9.)*.55+.7),3.)+.7*pow(max(0.,1.-abs(p.x-6.4)*.8),3.)); bc*=.8+.2*smoothstep(.02,.10,abs(fract(p.y*.9)-.5)); bc+=vec3(1.,.45,.15)*.4*exp(-abs(min(abs(p.y-1.),abs(p.y-16.)))*3.);
    s=mix(s,bc,smoothstep(px,-px,br)); if(p.y>1.&&p.y<16.){ s=mix(s,vec3(1.,.62,.42),smoothstep(.16,.02,e)*.75); s=mix(s,vec3(1.,.85,.75),smoothstep(.05,.0,abs(e-.13))*.35); }
    c=mix(c,s,smoothstep(px,-px,d));
  } else if(d<px){
    vec2 n=grad(p); int m=int(texelFetch(uTile,ivec2(clamp(p-n*.02,vec2(0.),uSize-1.)),0).r*255.+.5); vec3 s; float e=-d;
    if(m==2){ float st=smoothstep(.06,.0,abs(fract((p.x+p.y)*.33+.1)-.5)-.07); s=vec3(.05,.12,.16)+vec3(.12,.2,.24)*st*.5; s+=vec3(.35,.8,1.)*smoothstep(.12,.02,e)*.55; s=s*(.6+lit)+back(p)*.35; }
    else {
      if(uTheme==0){ float gr=fbm(vec2(p.x*.55,p.y*5.)+fbm(p*.7)*2.); s=mix(vec3(.13,.052,.025),vec3(.30,.13,.055),gr); s*=.85+.3*step(.06,abs(fract(p.y*.5)-.5)); }
      else if(uTheme==1){ vec2 b=p*vec2(1.,2.); b.x+=mod(floor(b.y),2.)*.5; vec2 f=abs(fract(b)-.5); s=mix(vec3(.05,.045,.05),mix(vec3(.17,.075,.06),vec3(.10,.09,.12),hash(floor(b))),smoothstep(.5,.44,max(f.x,f.y))); s*=.7+.6*fbm(p*3.); }
      else if(uTheme==2){ vec2 f=abs(fract(p)-.5); float cell=hash(floor(p)); float near=exp(-e*.75); vec3 g=film(cell*.6+floor(uT*1.8+cell*4.)*.21); s=vec3(.035,.03,.06)+g*near*(.26+.45*uBeat*step(.55,hash(floor(p)+floor(uT*1.8))))*smoothstep(.49,.40,max(f.x,f.y)); }
      else if(uTheme==3){ s=mix(vec3(.075,.07,.10),vec3(.13,.115,.15),fbm(p*2.2)); vec2 f=abs(fract(p*.5)-.5); s*=.75+.25*smoothstep(.5,.47,max(f.x,f.y)); }
      else { s=mix(vec3(.45,.24,.08),vec3(.20,.09,.05),smoothstep(0.,2.,e)); s*=.7+.5*sin(p.y*14.+p.x*.6)*.2+.3; }
      s*=.42+lit*3.1; s+=L*smoothstep(.14,.0,e)*.55*(.6+.4*max(n.y,0.)); s+=uAmb*smoothstep(.12,.0,e)*(.35+max(n.y,0.));
      s*=mix(1.,.35,smoothstep(.2,2.6,e));
    }
    c=mix(c,s,smoothstep(px,-px,d));
  }
  o=vec4(c,1.);
}`;

export const PROP_VS = `#version 300 es
precision highp float; in vec2 a; in vec4 i0; in vec4 i1; in vec4 i2; uniform vec4 uCam;
out vec2 q; out vec4 col; flat out vec2 par; flat out int kind; flat out vec2 sz; out vec2 suv; out vec2 wp;
void main(){ float pad=1.12; vec2 l=a*pad*i0.zw; float c=cos(i1.x),s=sin(i1.x); vec2 w=i0.xy+vec2(l.x*c-l.y*s,l.x*s+l.y*c); q=a*pad; sz=i0.zw; col=i2; par=i1.zw; kind=int(i1.y+.5); wp=w;
 vec2 n=(w-uCam.xy)/uCam.zw; suv=n*.5+.5; gl_Position=vec4(n,0.,1.); }`;

export const PROP_FS = COMMON + `
in vec2 q; in vec4 col; flat in vec2 par; flat in int kind; flat in vec2 sz; in vec2 suv; in vec2 wp; out vec4 o; uniform float uT; uniform sampler2D uLight; uniform float uBeat; uniform vec4 uCam; uniform vec3 uAmb;
float box(vec2 p,vec2 b,float r){ vec2 d=abs(p)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
float aa(float d){ float w=fwidth(d)+1e-4; return smoothstep(w,-w,d); }
void main(){
  vec2 p=q*sz; vec3 L=texture(uLight,suv).rgb+uAmb; vec3 c=col.rgb; float a=0., add=0.; vec3 e=vec3(0.);
  if(kind==0){ a=aa(length(q)-1.); }
  else if(kind==1){ a=aa(box(p,sz,min(par.x,min(sz.x,sz.y)))); c*=.4+L*1.6; }
  else if(kind==2){ float d=length(q); e=c*pow(max(0.,1.-d),2.2); }
  else if(kind==3){ // cold crystals
    float x=q.x*1.5; float f=1e9; for(int i=-1;i<=1;i++){ float k=float(i); float h=.75+.25*sin(k*7.+par.x*3.1); vec2 v=vec2(x-k*.95-.1*sin(par.x+k),q.y+1.); f=min(f,max(abs(v.x)*(1.9)+v.y*.5-h,-v.y)); }
    a=aa(f*.4); float g=smoothstep(-.9,.9,q.y); c=mix(vec3(.10,.28,.55),vec3(.75,.95,1.),g*g)+.25*step(0.,sin(x*4.+q.y*3.)); c*=.55+.35*L; e=vec3(.10,.28,.45)*.5*a*(.7+.3*sin(uT*2.+par.x)); }
  else if(kind==4){ float d=box(p,sz,.12); a=aa(d); c=vec3(.05,.045,.06)*(1.+L*2.); float r=length(q)-uBeat*.05; c=mix(c,vec3(.10,.09,.12)*(1.+L*2.)*(1.+.6*q.y),aa(r-.82)); c=mix(c,vec3(.02),aa(r-.66)); c+=vec3(1.,.35,.6)*smoothstep(.10,.0,abs(r-.74))*(.35+uBeat); c=mix(c,vec3(.13)+.1*q.y,aa(length(q)-.26)); }
  else if(kind==5){ float d=length(q); float ang=atan(q.y,q.x)+uT*1.2; float st=.32+.16*cos(ang*4.); a=aa(d-st); c=mix(c,vec3(1.,.97,.85),smoothstep(st,.0,d)); c*=1.35; e=col.rgb*pow(max(0.,1.-d),3.)*.7; }
  else if(kind==6){ float d=length(q); float an=atan(q.y,q.x)+uT*2.; a=aa(d-.86); c=vec3(.03)+.05*sin(d*70.)*.5+.30*pow(abs(cos(an)),14.); c=mix(c,film(par.x*.31+.05)*1.1,aa(d-.36)); c=mix(c,vec3(.02),aa(d-.07)); e=film(par.x*.31)*pow(max(0.,1.-d*.8),2.)*.35; }
  else if(kind==7){ // warm bulb on a stand
    vec2 b=p-vec2(0.,.12); float d=min(length(b)-.42,box(b+vec2(0.,.5),vec2(.17,.2),.05)); a=max(aa(d),aa(box(p+vec2(0.,.86),vec2(.42,.12),.05))); float on=par.x; float gl=aa(length(b)-.42);
    c=mix(vec3(.32,.20,.09)*(.5+L),mix(vec3(.10,.09,.12)+L*.12,vec3(1.6,1.05,.45),on),gl); float w=smoothstep(.05,.02,abs(b.y+.05-.10*sin(b.x*22.))+step(.2,abs(b.x))); c+=gl*w*vec3(1.,.5,.12)*(.35+on*2.); e=vec3(1.,.55,.18)*pow(max(0.,1.-length(q)),2.)*(.10+on*.8); }
  else if(kind==8||kind==9){ float d=box(p,sz-.02,.08); a=aa(d); float n=noise(wp*3.5); vec3 b=kind==8?vec3(.38,.20,.13):vec3(.20,.17,.32); c=b*(.5+L*1.7)*(.7+.6*n); float cr=smoothstep(.05,.0,abs(noise(wp*2.3+7.)-.5)); c*=1.-.75*cr; c+=smoothstep(.10,.0,-d)*.10*(1.+L*2.); if(kind==9){ c+=vec3(.55,.35,1.)*smoothstep(.05,.0,abs(noise(wp*1.6+3.)-.5))*(.35+.25*sin(uT*3.)); } }
  else if(kind==10){ float on=par.x; float d=box(p,sz,.08); a=aa(d); c=mix(col.rgb*.5,col.rgb*1.5,on)*(.45+.55*smoothstep(-1.,1.,q.y))+L*.12; float s=par.y>40.?3.:par.y>20.?2.:1.; float x=q.x*1.8*3.; float k=floor(x+s*.5); vec2 g=vec2(fract(x+s*.5)-.5,q.y); if(k>=0.&&k<s) c=mix(c,vec3(.02),aa(length(g*vec2(.9,1.))-.34)); e=col.rgb*(.08+on*.35)*max(0.,1.-length(q)); }
  else if(kind==11){ float d=box(p,sz,.10); a=aa(d)*.92; vec2 g=sz.x>sz.y?p.xy:p.yx; float z=abs(fract(g.x*1.1+uT*.25*(1.-par.x))-.5); c=vec3(.035,.03,.055)+L*.06; c+=col.rgb*smoothstep(.14,.08,abs(g.y))*smoothstep(.36,.30,z)*(par.x>.5?.5:1.25); c+=col.rgb*smoothstep(.09,.0,-d)*.7; }
  else if(kind==12){ float d=box(p,sz,.07); a=aa(d); c=vec3(.085,.08,.10)*(.6+L*2.2); float rim=smoothstep(.17,.13,-d); c=mix(c,vec3(.42,.42,.47)*(.35+L*1.5),rim*step(.03,-d)); vec2 k=abs(p)-sz+.17; c=mix(c,vec3(.6)*(.4+L),aa(length(k)-.11)); c+=(1.-rim)*vec3(.9,.3,.1)*aa(abs(length(p)-min(sz.x,sz.y)*.35)-.045)*.7; }
  else if(kind==13){ float d=length(q); a=aa(d-1.); float z=sqrt(max(0.,1.-d*d)); vec3 n=vec3(q,z); vec2 g=vec2(atan(n.x,n.z)*3.8,asin(clamp(n.y,-1.,1.))*4.6); vec2 f=abs(fract(g)-.5); float h=hash(floor(g)+floor(par.x*.0)); float sp=pow(.5+.5*sin(h*40.+uT*3.),10.); c=vec3(.30,.31,.37)*(.3+.9*z)+film(h+uT*.12)*(.18+sp*1.4)+L*.35; c*=smoothstep(.5,.42,max(f.x,f.y)); e=vec3(.4,.45,.6)*.05; }
  else if(kind==14){ float w=.05*sin(uT*8.+par.x); vec2 s=sz*vec2(.84+w,.84-w); float d=box(p-vec2(0.,-sz.y*.1),s,.16); a=aa(d)*.95; c=mix(vec3(.16,.42,.72),vec3(.80,.97,1.),smoothstep(-1.,1.,q.y+q.x*.3)); c*=.65+.3*L; c+=.4*smoothstep(.07,.0,-d); vec2 v=vec2(abs(q.x-par.y*.12)-.32,q.y-.05); c=mix(c,vec3(.02,.04,.12),aa(max(length(v*vec2(1.,.8))-.15,v.y-.10+v.x*.7))); c=mix(c,vec3(.02,.04,.12),aa(abs(q.y+.38-.10*cos(q.x*5.))-.05)*step(abs(q.x),.3)); e=vec3(.2,.5,.8)*.12*a; }
  else if(kind==15){ float fl=.55+.45*abs(sin(uT*22.+par.x)); vec2 v=vec2(abs(q.x),q.y); float w=length((v-vec2(.45*fl,.18))/vec2(.5*fl,.5))-1.; float w2=length((v-vec2(.32*fl,-.32))/vec2(.32*fl,.32))-1.; float b=length(q/vec2(.16,.55))-1.; a=max(max(aa(w),aa(w2))*.85,aa(b)); c=mix(vec3(.72,.82,1.)*(.55+.3*sin(length(q)*18.)),vec3(.25,.28,.45),aa(b)); vec2 y=vec2(abs(q.x)-.08,q.y-.35); c=mix(c,vec3(1.,.2,.3)*1.5,aa(length(y)-.07)); e=vec3(.4,.55,1.)*pow(max(0.,1.-length(q)),2.)*.35; }
  else if(kind==16){ // cold cone, tip at -x
    float x=(q.x+1.)*.5; float y=abs(q.y)/max(x,.001); float f=smoothstep(1.,.75,y)*step(0.,x)*step(x,1.); e=vec3(.50,.75,1.)*f*(1.-x*.75)*(.30+.06*sin(uT*30.)+.12*noise(wp*1.4+vec2(uT,0.)))*col.a; }
  else if(kind==17){ float d=box(p,sz,.22); a=aa(d); float rage=par.y; c=vec3(.62,.66,.72)*(.35+.25*q.y+L*.8); c*=.85+.15*step(.08,fract(p.x*2.2)); vec2 lp=vec2(p.x,p.y+sz.y*.62); float led=aa(box(lp,vec2(sz.x*.86,.19),.09)); vec2 g=abs(fract(vec2(p.x*3.4,p.y*3.4))-.5); c=mix(c,vec3(.75,.92,1.)*(1.3-.8*par.x)*(1.-.5*smoothstep(.3,.5,max(g.x,g.y))),led);
    vec2 ey=vec2(abs(p.x)-.85,p.y-.12); float bl=length(ey*vec2(1.,1.25))-.34; float br=ey.y+ey.x*-.55-.16+rage*.02; c=mix(c,vec3(.02,.03,.07),aa(bl)); c=mix(c,mix(vec3(.6,.9,1.),vec3(1.,.25,.2),rage*.2)*1.6,aa(max(length(ey-vec2(0.,-.02))-.15,br))); c=mix(c,vec3(.02,.03,.07),aa(max(abs(p.y+.34+.05*cos(p.x*6.))-.04,abs(p.x)-.6))); }
  else if(kind==18){ // the goal: an empty lava lamp
    float hgt=sz.y; float y=q.y; float wd=mix(.62,.36,smoothstep(-.6,.8,y)); float gl=max(abs(q.x)-wd,abs(y-.05)-.66); float base=max(abs(q.x)-mix(.8,.5,smoothstep(-1.,-.55,y)),max(y+.58,-y-1.)); float cap=max(abs(q.x)-mix(.42,.22,smoothstep(.65,.95,y)),max(.66-y,y-.95)); a=max(aa(gl*.7)*.55,max(aa(base*.7),aa(cap*.7))); float met=max(aa(base*.7),aa(cap*.7)); c=vec3(.55,.34,.13)*(.4+L*1.2)*(1.+.8*pow(max(0.,1.-abs(q.x+.25)*3.),2.)); vec3 liq=mix(vec3(1.,.42,.10),vec3(.55,.12,.75),smoothstep(-.6,.7,y)); float bf=0.; for(int i=0;i<3;i++){ float k=float(i); vec2 cc=vec2(.14*sin(uT*.7+k*2.),-.1+.5*sin(uT*(.35+.1*k)+k*2.1)); bf+=.028/(dot((q-cc)*vec2(.9,1.),(q-cc)*vec2(.9,1.))+.004);} vec3 inside=liq*(.35+.25*par.x)+liq*1.5*smoothstep(.8,1.2,bf)*(.4+.6*par.x); inside+=.35*smoothstep(.05,.0,abs(q.x+wd*.65)); c=mix(inside,c,met); e=liq*pow(max(0.,1.-length(q*vec2(.9,.8))),2.)*(.25+.45*par.x); }
  else if(kind==19){ float x=p.x*2.5; float id=floor(x); float sp=1.5+hash(vec2(id,2.)); float y=fract((q.y*.5+.5)*sz.y*.12*2.-uT*sp*.5*sign(par.x+.001)+hash(vec2(id,5.))); float f=smoothstep(.5,.1,abs(fract(x)-.5))*smoothstep(0.,.5,y)*smoothstep(1.,.6,y)*smoothstep(1.05,.7,abs(q.y)); e=vec3(1.,.6,.35)*f*.13*col.a; }
  else if(kind==22){ float d=length(q); a=aa(d-1.)*.16; c=col.rgb; e=col.rgb*smoothstep(.12,.0,abs(d-.92))*.8+vec3(1.)*aa(length(q-vec2(-.4,.45))-.13)*.7+film(d+q.y+uT*.3)*.12*aa(d-1.); }
  else if(kind==23){ float d=box(p,sz,.14); a=aa(d); c=vec3(.42,.27,.10)*(.4+L*1.6)*(1.+.7*q.y); c=mix(c,vec3(.07,.05,.06),aa(length(p)-.17)); c+=col.rgb*smoothstep(.06,.02,abs(abs(p.y)-sz.y*.45))*.45; }
  else if(kind==24){ float d=length(q); e=col.rgb*col.a*smoothstep(par.x,.0,abs(d-.9)); }
  else if(kind==26){ float d=length(q); e=c*(smoothstep(.05,.0,abs(d-.95))*.9+.13*smoothstep(1.,.5,d)*(1.+uBeat))*col.a; }
  else if(kind==27){ // eye
    float lid=par.x; vec2 v=q/vec2(1.,max(lid,.06)); float d=length(v)-1.; a=aa(d*min(sz.x,sz.y)*8.); c=vec3(1.,.985,.95)*(.86+.14*q.y); vec2 lk=vec2(cos(par.y),sin(par.y))*.34*col.a; float pu=length((q-lk)*vec2(1.,1.))-.52; c=mix(c,col.rgb*.10,aa(pu)); c=mix(c,vec3(1.),aa(length(q-lk-vec2(-.18,.22))-.17)); a*=1.; o=vec4(c*a,a); return; }
  else if(kind==28){ float y=q.y-par.x*(q.x*q.x*1.1-.5); float d=par.y>.5?length(q*vec2(1.6,1.))-.8:max(abs(y)-.28,abs(q.x)-.8); a=aa(d); c=col.rgb*.10; }
  else if(kind==29){ // vinyl platform
    float d=box(p,sz,.12); a=aa(d); c=vec3(.03)+.04*sin(p.x*26.+uT*par.x*9.)+L*.12; c+=col.rgb*smoothstep(.05,.0,abs(p.y-sz.y+.06))*.9; }
  else if(kind==40){ // flower
    float r=length(q), an=atan(q.y,q.x); float d=r-(.62+.30*cos(an*5.+.3)); a=aa(d*.6); c=mix(vec3(1.,.55,.75),vec3(1.,.95,.98),smoothstep(.2,.8,r)); c=mix(c,vec3(1.,.72,.12),aa(r-.27)); c*=.75+L*.5; }
  else if(kind==41){ // party hat with a pompom
    float y=(q.y+1.)*.5; float w=.80*(1.-y*1.12); float d=max(abs(q.x)-w,-q.y-1.); a=aa(d*.6); float st=step(.5,fract((q.y+q.x*.45)*2.1)); c=mix(vec3(1.,.25,.5),vec3(1.,.88,.35),st); c*=(.8+.25*q.x)*(.75+L*.5); float pm=length((q-vec2(0.,.80))*vec2(1.,1.15))-.22-.03*sin(atan(q.y-.80,q.x)*9.); float pa=aa(pm*.7); c=mix(c,vec3(.45,.95,1.)*(.8+L*.4),pa); a=max(a,pa); }
  else if(kind==42){ // top hat
    float cr=max(abs(q.x)-(.58+.07*q.y),abs(q.y-.12)-.86); float br=length(vec2(q.x*.98,(q.y+.80)*4.6))-.98; float d=min(cr,br*.4); a=aa(d); c=vec3(.10,.075,.13)*(1.+L*1.3)+.10*smoothstep(.25,.0,abs(q.x+.30)); c=mix(c,vec3(.95,.2,.45)*(.7+L*.5),step(abs(q.y+.46),.15)*step(cr,0.)); c+=.09*smoothstep(.10,.0,-d); }
  else if(kind==43){ // headphones: the band runs over the top, the cups sit at the sides
    float r=length(q*vec2(1.,1.)); float band=max(abs(r-.86)-.055,-q.y-.02); vec2 cp=vec2(abs(q.x)-.86,q.y+.10); float cup=box(cp,vec2(.13,.27),.11); a=max(aa(band),aa(cup)); c=vec3(.13,.12,.17)*(1.+L*1.4)+.08*q.y; c=mix(c,mix(vec3(.2,.95,1.),vec3(1.,.3,.8),uBeat)*(1.+uBeat*.6),aa(box(cp,vec2(.05,.16),.05))); }
  else if(kind==44){ // crown
    float z=abs(fract(q.x*1.5+.5)-.5)*2.; float top=.80-z*1.05; float d=max(max(abs(q.x)-(.86+.10*q.y),-q.y-.85),q.y-top); a=aa(d*.55); c=vec3(1.,.74,.20)*(.62+.30*q.y+L*.6)+.35*smoothstep(.16,.0,abs(q.x+.36+q.y*.1)); c=mix(c,vec3(1.,.95,.7),step(abs(q.y+.70),.06)*.6); vec2 g=vec2(fract(q.x*1.5+.5)-.5,q.y+.34); c=mix(c,film(floor(q.x*1.5+.5)*.33+.1)*1.2,aa(length(g*vec2(.67,1.))-.13)); }
  else if(kind==46){ // sunglasses
    vec2 v=vec2(abs(q.x)-.50,q.y); float d=max(box(v,vec2(.43,.78),.36),-1.); d=min(d,box(q-vec2(0.,.38),vec2(.95,.13),.1)); a=aa(d); c=mix(vec3(.04,.03,.07),col.rgb*.75,smoothstep(.5,-1.1,q.y)*.7); c+=vec3(.9)*smoothstep(.07,.0,abs(v.x*1.2+v.y*.35+.05))*step(abs(v.y),.55)*.55; c+=.25*smoothstep(.06,.0,-d); }
  else if(kind==47){ // heart eye
    vec2 v=vec2(abs(q.x),q.y+.12); v.y-=.62*sqrt(max(v.x,0.))*1.05; float d=length(v*vec2(1.,1.05))-.78; a=aa(d*.7); c=mix(vec3(1.,.94,.9),vec3(1.,.08,.28)*(.95+.25*q.y),aa((d+.17)*.7)); c=mix(c,vec3(1.),aa(length(q-vec2(-.36,.36))-.14)); }
  a*=(kind==2||kind==16||kind==19||kind==24||kind==26)?0.:1.; if(kind==0||kind==5||kind==1) a*=col.a;
  o=vec4(c*a+e,a);
}`;

export const WAX_VS = `#version 300 es
precision highp float; in vec2 pos; in vec4 d; in vec3 m; uniform vec4 uCam; out vec4 vd; out vec3 vm; void main(){ vd=d; vm=m; gl_Position=vec4((pos-uCam.xy)/uCam.zw,0.,1.); }`;
// d = coverage, dome, material uv; m = owner, sticky/slick/heavy code, warmth
export const WAX_FS = COMMON + `
in vec4 vd; in vec3 vm; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform float uT; uniform vec3 uPal[10]; uniform vec2 uRain;
vec3 ramp(vec3 a,vec3 b,vec3 c,vec3 d,float x){ x=clamp(x,0.,1.)*3.; return x<1.?mix(a,b,x):x<2.?mix(b,c,x-1.):mix(c,d,x-2.); }
void main(){
  float cov=vd.x, ow=vm.x; vec2 u=vd.zw; vec2 s=u*1.35+vec2(ow*9.,0.);
  vec2 w=vec2(fbm(s+vec2(0.,uT*.17)),fbm(s+vec2(5.2,1.3-uT*.13)));
  float f=fbm(s*1.1+3.4*w+vec2(uT*.11,-uT*.09)); float g=fbm(s*1.7+2.6*w.yx-uT*.07);
  float x=smoothstep(.22,.74,f+.22*sin(uT*.5+u.y*1.7+ow*2.)); 
  float ac=smoothstep(.52,.72,g); vec3 rb=clamp(film(f*1.5+g*.8+u.y*.25+uT*.09)*1.15-.03,0.,1.);
  vec3 A=mix(mix(ramp(uPal[0],uPal[1],uPal[2],uPal[3],x),uPal[4],ac*.85),rb,uRain.x);
  vec3 B=mix(mix(ramp(uPal[5],uPal[6],uPal[7],uPal[8],x),uPal[9],ac*.8),rb,uRain.y);
  float k=smoothstep(.36,.64,ow+(f-.5)*1.3*smoothstep(0.,.45,min(ow,1.-ow)+.12*step(.02,ow)*step(ow,.98))); vec3 c=mix(A,B,k);
  float vein=pow(.5+.5*sin(f*26.+uT*.7),7.); c+=c*vein*.55+film(f*2.+g+uT*.08)*vein*.13;
  c*=mix(.42,1.,vm.z); o0=vec4(cov,vd.y*cov,vm.y*cov,vm.z*cov); o1=vec4(c*cov,k*cov);
}`;

export const COMP_FS = COMMON + `
in vec2 uv; out vec4 o; uniform sampler2D uScene; uniform sampler2D uW0; uniform sampler2D uW1; uniform sampler2D uLight; uniform vec2 uPx; uniform vec4 uCam; uniform float uT;
float ht(vec2 u){ vec4 w=texture(uW0,u); float t=clamp(w.y/max(w.x,.02),0.,1.); float c=smoothstep(.34,.62,w.x); float q=1.-t; return sqrt(max(0.,1.-q*q))*c; }
void main(){
  vec4 w=texture(uW0,uv); vec3 sc=texture(uScene,uv).rgb;
  if(w.x<.02){ o=vec4(sc,1.); return; }
  float aaw=fwidth(w.x)*.8+.01, m=smoothstep(.5-aaw,.5+aaw,w.x);
  vec2 e=uPx*1.6; float h=ht(uv); vec2 g=vec2(ht(uv+vec2(e.x,0.))-ht(uv-vec2(e.x,0.)),ht(uv+vec2(0.,e.y))-ht(uv-vec2(0.,e.y))); g/=(2.*1.6*uCam.w*2.*uPx.y);
  float st=w.z/max(w.x,.02), warm=clamp(w.w/max(w.x,.02),0.,1.); vec4 w1=texture(uW1,uv); vec3 al=w1.rgb/max(w.x,.02);
  float sticky=smoothstep(.5,1.,st)*(1.-smoothstep(1.5,2.,st)), slick=smoothstep(1.5,2.,st)*(1.-smoothstep(2.5,3.,st)), heavy=smoothstep(2.5,3.,st);
  vec2 wp=uCam.xy+(uv*2.-1.)*uCam.zw; if(sticky>0.) g+=sticky*.55*(vec2(noise(wp*9.+uT),noise(wp*9.+40.-uT))-.5);
  vec3 n=normalize(vec3(-g*.85,1.)); float fr=pow(1.-n.z,1.6); vec3 L=texture(uLight,uv).rgb;
  vec3 ref=texture(uScene,uv-n.xy*.03).rgb;
  // lit from below like a lamp: hot core, glowing belly
  float belly=.5-.5*n.y; vec3 c=al*(.50+.62*belly+.30*h)*mix(.55,1.12,warm); c+=al*al*belly*.55*warm; c=mix(c,c*vec3(.45,.42,.55),heavy*.62); c+=ref*(1.-h)*.22;
  vec3 irid=film(n.x*.55+n.y*.75+h*.7+uT*.07+w1.a*.4); c+=irid*(fr*.75+.05+slick*.32*(1.-h*.5)); c=mix(c,vec3(dot(c,vec3(.33)))*vec3(.75,.92,1.15),(1.-warm)*.5);
  vec3 l1=normalize(vec3(-.45,.75,.62)), l2=normalize(vec3(.55,.35,.7)); float gl=mix(60.,22.,heavy);
  c+=vec3(1.,.96,.9)*(pow(max(dot(n,l1),0.),gl)*1.15+pow(max(dot(n,l2),0.),gl*2.4)*.55)*(1.+slick*.8); c+=L*(.10+.3*fr);
  c+=al*smoothstep(.62,.5,w.x)*.35;
  o=vec4(mix(sc+al*.0,c,m),1.);
}`;

export const DOWN_FS = COMMON + `in vec2 uv; out vec4 o; uniform sampler2D uA; uniform vec2 uPx; uniform float uTh; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 d=vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.); vec3 s=texture(uA,uv+d*uPx).rgb; c+=min(max(s-uTh,0.),vec3(2.)); } o=vec4(c*.25,1.); }`;
export const BLUR_FS = COMMON + `in vec2 uv; out vec4 o; uniform sampler2D uA; uniform vec2 uPx; void main(){ vec3 c=texture(uA,uv).rgb*.227; c+=(texture(uA,uv+uPx*1.384).rgb+texture(uA,uv-uPx*1.384).rgb)*.316; c+=(texture(uA,uv+uPx*3.23).rgb+texture(uA,uv-uPx*3.23).rgb)*.0703; o=vec4(c,1.); }`;
export const POST_FS = COMMON + `in vec2 uv; out vec4 o; uniform sampler2D uA; uniform sampler2D uB; uniform sampler2D uB2; uniform float uT; uniform float uCold; uniform float uFade;
void main(){ vec3 c=texture(uA,uv).rgb+texture(uB,uv).rgb*.55+texture(uB2,uv).rgb*.75; vec2 v=uv*2.-1.; float r=dot(v,v); c*=1.-.24*r; c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.6,.85,1.2),clamp(uCold,0.,.8)); c+=vec3(.3,.6,1.)*uCold*smoothstep(.7,2.,r)*.5;
 c=c/(1.+max(c-.75,0.)*.55); c=pow(c,vec3(.94)); c+=(hash(uv*971.+fract(uT))-.5)*.022; o=vec4(c*uFade,1.); }`;
