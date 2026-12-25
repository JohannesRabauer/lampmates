/** Shapes for everything that moves or can be touched. p is in tiles from the middle of the quad, q in -1..1. */
export const PROP_HELP = `
float seg(vec2 p,vec2 a,vec2 b){ vec2 u=p-a,v=b-a; return length(u-v*clamp(dot(u,v)/dot(v,v),0.,1.)); }
float blink(float s){ return 1.-.92*smoothstep(.93,.96,sin(uT*1.1+s*7.)*.5+.5); }
vec3 steel(vec3 b,float u,vec3 L){ return b*(.30+.85*pow(max(0.,1.-abs(u+.25)),1.5)+.25*pow(max(0.,1.-abs(u-.55)*2.),2.))*(.45+L*1.5); }
vec3 brass(float u,vec3 L){ return steel(vec3(.95,.60,.24),u,L)+vec3(1.,.8,.5)*pow(max(0.,1.-abs(u+.3)*3.),3.)*.18*(1.+L); }
void put(inout vec3 c,inout float a,vec3 n,float m){ c=mix(c,n,m); a=max(a,m); }
`;
export const PROP_KINDS = `
  else if(kind==10){ // switch: a glass button in a brass seat, the lights show how much weight it wants
    float on=par.x, s=par.y>40.?3.:par.y>20.?2.:1.; float hw=sz.x-.06; vec3 g=col.rgb;
    float b=box(p-vec2(0.,-.13+.0-.17*on),vec2(hw-.30,.20),.16); vec3 gc=mix(g*.55,g*1.5,on)*(.55+.7*smoothstep(-.4,.15,p.y+.17*on))+.55*smoothstep(.07,.0,abs(p.y+.02+.17*on-.03*cos(p.x*2.)))*step(abs(p.x),hw-.55); put(c,a,gc+L*.15,aa(b));
    float st=max(abs(p.x)-(hw-.10*(p.y+.5)*2.),max(-p.y-.5,p.y+.20)); put(c,a,brass(p.x/hw,L)*(.75+1.2*smoothstep(.06,.0,abs(p.y+.23))),aa(st));
    float x=p.x/.34; float k=floor(x+s*.5); vec2 r=vec2(fract(x+s*.5)-.5,(p.y+.37)/.34); if(k>=0.&&k<s){ float dd=length(r); put(c,a,vec3(.05,.03,.04),aa(dd-.32)*aa(st)); put(c,a,g*(.35+1.5*on)+.2,aa(dd-.23)*aa(st)); }
    vec2 rv=vec2(abs(abs(p.x)-hw+.16),p.y+.36); put(c,a,vec3(.9,.7,.4)*(.4+L),aa(length(rv)-.045)*aa(st));
    e=g*(.10+.05*sin(uT*3.)+on*.35)*pow(max(0.,1.-length(q*vec2(.8,1.))),1.5); }
  else if(kind==11){ // barrier: a glass tube of coloured wax between brass ends
    vec2 g=sz.y>sz.x?p:p.yx; vec2 S=sz.y>sz.x?sz:sz.yx; float op=par.x; float d=box(g,S,.16); a=aa(d); float u=g.x/S.x, up=S.y-abs(g.y);
    c=steel(vec3(.23,.20,.28),u,L); c*=.75+.35*smoothstep(.05,.0,abs(abs(fract(g.y)-.5)-.42));
    float tb=box(g,vec2(S.x*.52,S.y-.42),.2); float z=g.x/(S.x*.52); vec3 w=vec3(.02,.015,.03)+col.rgb*.16; float m=0.; for(int i=0;i<5;i++){ float k=float(i); float yy=mod(k*1.7+uT*(.25+.07*k)*(1.-op*.8),S.y*2.)-S.y; vec2 v=(g-vec2(.09*sin(uT*.8+k*2.),yy))*vec2(1.5,1.); m+=.045/(dot(v,v)+.012); }
    w+=col.rgb*(smoothstep(.7,1.3,m)*(1.25-.75*op)+.18*m*(1.-op*.6))+vec3(1.)*.10*smoothstep(1.2,1.9,m); w+=.42*smoothstep(.16,.0,abs(z+.55)); w*=.55+.45*sqrt(max(0.,1.-z*z)); c=mix(c,w,aa(tb)); c+=vec3(.9,.7,.4)*smoothstep(.05,.0,abs(tb))*.30;
    float cp=smoothstep(.40,.36,up); c=mix(c,brass(u,L)*(.8+.6*step(.5,fract(up*7.))),cp);
    vec2 h=vec2(abs(g.x),g.y); float lk=box(h,vec2(S.x*.92,.30),.12); c=mix(c,brass(u,L),aa(lk)); c=mix(c,mix(col.rgb*1.3,vec3(.35,1.,.5)*1.3,op),aa(length(g)-.15)); c=mix(c,vec3(.05),aa(length(g)-.055));
    e=col.rgb*.22*(1.-op*.7)*a; }
  else if(kind==29){ // moving platform, dressed for the room it is in
    float th=par.y, on=par.x; vec2 b=vec2(sz.x-.06,.30); float d=box(p,b,.10); a=aa(d); float u=p.y/.30; 
    if(th<.5){ c=vec3(.40,.20,.10)*(.55+.5*noise(vec2(p.x*1.3,p.y*11.)+wp.yy*0.))*(.45+L*1.7); c*=1.-.6*smoothstep(.03,.0,abs(abs(fract(p.x*.55)-.5)-.48)); }
    else if(th<1.5){ c=steel(vec3(.42,.36,.34),u,L); float hz=step(.5,fract((p.x+p.y)*1.7)); c=mix(c,mix(vec3(.05,.04,.04),vec3(.95,.62,.10),hz)*(.35+L),step(abs(p.y+.02),.13)); }
    else if(th<2.5){ float ce=floor(p.x*2.); vec2 f=abs(vec2(fract(p.x*2.),fract(p.y*1.7+.5))-.5); c=vec3(.05,.04,.08)+film(ce*.17+floor(uT*2.)*.23)*(.30+.75*uBeat)*smoothstep(.5,.40,max(f.x,f.y)); }
    else { c=steel(vec3(.40,.42,.52),u,L); c*=.8+.3*step(.12,abs(fract(p.x*1.2)-.5)); }
    c=mix(c,brass(p.x*.6,L)*1.15,smoothstep(.09,.07,.30-p.y)+smoothstep(.10,.08,sz.x-.06-abs(p.x)));
    if(th>2.5){ float sn=.30+.07*noise(vec2(wp.x*2.,1.))+.05; put(c,a,vec3(.80,.90,1.)*(.55+L*.7),aa(max(abs(p.x)-b.x,abs(p.y-sn+.03)-.075))); }
    vec2 l=vec2(abs(p.x)-sz.x*.62,p.y+.36); put(c,a,brass(l.x*4.,L),aa(box(l,vec2(.17,.08),.03))); put(c,a,mix(vec3(.25,.18,.16),vec3(1.8,1.2,.55),on),aa(length(l+vec2(0.,.07))-.115));
    float cone=smoothstep(.55,.0,abs(l.x)/(.35+max(0.,-l.y)))*step(l.y,-.05)*smoothstep(-.85,-.05,l.y); e=vec3(1.,.62,.28)*cone*.38*on; }
  else if(kind==50){ // rail behind a platform; par.x = how far the chain has run, along +-y
    float x=abs(p.x); a=aa(x-.13)*.85; c=steel(vec3(.16,.13,.17),p.x/.13,L); float r=fract(p.y*2.2-par.x*2.2); vec2 k=vec2(p.x,(r-.5)/2.2); float ln=abs(box(k,vec2(.075,.17),.07))-.026; c=mix(c,vec3(.80,.55,.28)*(.35+L*1.3),aa(ln)); float en=min(length(p-vec2(0.,sz.y-.2)),length(p+vec2(0.,sz.y-.2)))-.2; put(c,a,brass(p.x*3.,L),aa(en)); put(c,a,vec3(.08),aa(en+.13)); }
  else if(kind==54){ // cogwheel, par.x = turn
    float an=atan(q.y,q.x)+par.x, r=length(q); float d=r-.80-.10*smoothstep(-.3,.3,cos(an*9.)); a=aa(d*sz.x); c=brass(q.x*.8+q.y*.3,L); c*=1.-.6*aa((abs(r-.52)-.15)*sz.x)*smoothstep(.15,.3,abs(sin(an*2.))); c=mix(c,vec3(.10,.07,.07),aa((r-.14)*sz.x)); }
  else if(kind==23){ // beam on an axle
    float d=box(p,sz,.16); a=aa(d); float u=p.y/sz.y; c=vec3(.36,.18,.10)*(.6+.5*noise(vec2(p.x*1.1,p.y*13.)))*(.45+L*1.7)*(1.-.35*u*u); float en=sz.x-abs(p.x); c=mix(c,brass(u,L)*(.85+.4*step(.5,fract(en*6.))),smoothstep(.55,.52,en)); c+=brass(u,L)*smoothstep(.07,.03,sz.y-abs(p.y))*.8;
    float r=length(p); c=mix(c,brass(p.x*2.2,L)*1.1,aa(r-min(sz.y*.95,.42))); c=mix(c,vec3(.12,.05,.05)+col.rgb*.8,aa(r-.17)); c+=.5*aa(length(p-vec2(-.05,.06))-.045); }
  else if(kind==14){ // frost sprite: a grumpy lump of ice with a crown of icicles
    float s=par.x, dir=par.y, st=uT*7.+s*3.; float hop=abs(sin(st)); vec2 P=p-vec2(0.,-.10+hop*.16); float sq=1.+.13*(hop-.5); P=vec2(P.x*sq,P.y/sq); P.x-=.05*P.y*dir;
    float an=atan(P.y,P.x), r=length(P*vec2(1.,1.06)); float up=smoothstep(-.15,.45,sin(an)); float sp=.27*pow(abs(cos(an*4.5+.08*sin(uT*2.+s))),5.)*up; float d=r-.44-sp; float body=aa(d);
    vec2 f=vec2(abs(p.x)-.20,p.y+.60-.10*max(0.,sin(st+(p.x>0.?1.6:0.)))); put(c,a,vec3(.22,.45,.75)*(.7+.5*L),aa(length(f*vec2(1.,1.7))-.15));
    float fa=hash(floor(vec2(P.x*3.1+P.y*1.9,P.y*3.3-P.x*1.4)+s)); float z=sqrt(max(0.,1.-r*r*3.2)); vec3 ice=mix(vec3(.10,.30,.68),vec3(.66,.92,1.),.30+.45*z*fa+.35*smoothstep(-.4,.6,P.y+P.x*.3)); ice+=vec3(.7,.95,1.)*(.55*smoothstep(.07,.0,-d)+.55*pow(up*smoothstep(.40,.66,r),1.5)); ice*=.70+.35*L; ice+=vec3(.25,.65,1.)*.5*exp(-r*r*14.)*(1.+.4*sin(uT*4.+s)); put(c,a,ice,body);
    c+=.75*aa(length((P-vec2(-.20,.22))*vec2(1.,1.6))-.06)*body;
    vec2 ey=vec2(abs(P.x-dir*.08)-.165,P.y-.03); float bl=blink(s); float w=length(ey*vec2(1.,1.05/max(bl,.08)))-.125; w=max(w,(ey.y-.045)-ey.x*.65); c=mix(c,vec3(.98,1.,1.),aa(w)); c=mix(c,vec3(.02,.06,.22),aa(max(length(ey-vec2(dir*.045*sign(P.x-dir*.08),-.015))-.062,w))); c=mix(c,vec3(.05,.16,.42),aa(seg(ey,vec2(-.13,.02),vec2(.13,.17))-.03));
    float mx=P.x-dir*.08; float mo=max(abs(P.y+.20+.25*mx*mx)-.075,abs(mx)-.19); c=mix(c,vec3(.02,.05,.18),aa(mo)); float tz=abs(fract(mx*8.)-.5); c=mix(c,vec3(.95,1.,1.),aa(max(mo+.01,-(P.y+.155+.25*mx*mx)+(-tz*.13))));
    e=vec3(.18,.50,.95)*.38*pow(max(0.,1.-length(q)),1.6)+vec3(.6,.85,1.)*.25*smoothstep(.06,.0,length(fract(p*1.6+vec2(uT*.13+s,uT*.31))-.5)-.02)*smoothstep(1.,.6,length(q)); }
  else if(kind==15){ // night moth: fur, feathery feelers and wings with eyes on them
    float s=par.x, mad=par.y; float fl=sin(uT*17.+s*5.); float wx=.60+.40*fl; vec2 v=vec2(abs(p.x),p.y-.04*fl); vec2 w=vec2(v.x/max(wx,.22),v.y-.10-.12*fl*v.x);
    float d1=length((w-vec2(.50,.16))*vec2(1.,1.25)*mat2(.94,-.34,.34,.94))-.42+.05*cos(atan(w.y-.16,w.x-.5)*6.); float d2=length((w-vec2(.36,-.26))*vec2(1.,1.05))-.27+.03*cos(w.y*26.); d1*=wx; d2*=wx;
    vec3 wc=mix(vec3(.30,.20,.52),vec3(.72,.55,.95),smoothstep(.1,.95,w.x)); wc*=.72+.28*cos(w.x*26.-w.y*9.); wc*=.55+.55*L+.25*wx; put(c,a,wc*.8,aa(d2)*.96); c=mix(c,vec3(.95,.72,.35),aa(abs(d2+.05)-.018)*aa(d2)); put(c,a,wc,aa(d1)*.96); c=mix(c,vec3(.98,.78,.40),aa(abs(d1+.055)-.022)*aa(d1));
    float es=length((w-vec2(.56,.17))*vec2(wx,1.)); c=mix(c,vec3(.98,.82,.45),aa(es-.15)*aa(d1)); c=mix(c,mix(vec3(.15,.35,.75),vec3(.85,.10,.20),mad),aa(es-.105)*aa(d1)); c=mix(c,vec3(.02,.01,.06),aa(es-.055)*aa(d1)); 
    float fz=.03*sin(atan(p.y,p.x)*19.+uT*3.); float bd=length((p-vec2(0.,-.10))*vec2(2.3,1.))-.36+fz*.8; vec3 fur=mix(vec3(.42,.32,.52),vec3(.92,.80,.78),step(.5,fract(p.y*5.5+.2)))*(.6+.6*L)*(.65+.5*noise(p*24.)); put(c,a,fur,aa(bd*.6)); float hd=length(p-vec2(0.,.27))-.205+fz; put(c,a,vec3(.86,.74,.78)*(.6+.55*L)*(.7+.45*noise(p*22.)),aa(hd));
    vec2 an=vec2(v.x-.07,v.y-.44); float cu=an.x-.16*smoothstep(0.,.34,an.y)-.30*an.y*an.y; float at=max(abs(cu)-.020-.05*smoothstep(.05,.2,an.y)*step(.45,fract(an.y*24.)),max(-an.y,an.y-.33)); put(c,a,vec3(.95,.80,.55)*(.7+.5*L),aa(at));
    vec2 ey=vec2(abs(p.x)-.105,p.y-.29); float ee=length(ey*vec2(1.,1./blink(s)))-.098; c=mix(c,mix(vec3(.10,.05,.16),vec3(.55,.02,.08),mad),aa(ee)); c=mix(c,mix(vec3(1.,.85,.4),vec3(1.,.35,.25),mad)*1.5,aa(length(ey-vec2(.0,-.01))-.05)*aa(ee)); c+=vec3(1.)*aa(length(ey-vec2(-.03,.04))-.024)*.9; c=mix(c,vec3(.12,.05,.12),aa(abs(p.y-.16-.6*p.x*p.x*(1.-2.*mad)*1.)-.014)*step(abs(p.x),.08));
    e=mix(vec3(.45,.35,.85),vec3(1.,.25,.3),mad)*.28*pow(max(0.,1.-length(q)),1.8); }
  else if(kind==18){ // the goal: a big lava lamp. p.y = -2.4 is the floor. par.x = who is near, par.y = finale
    float near=par.x, fin=par.y, y=p.y; float lit=max(.20+.05*sin(uT*1.7)+near*.34,fin); vec3 warm=vec3(1.,.46,.12);
    float bw=mix(1.22,.68,smoothstep(-2.4,-1.35,y)); bw-=.10*smoothstep(-2.25,-2.2,y)*smoothstep(-2.05,-2.1,y)*0.; float ba=max(abs(p.x)-bw,max(y+1.32,-y-2.4)); float cw=mix(.56,.16,smoothstep(1.45,2.28,y)); float ca=max(abs(p.x)-cw,max(1.45-y,y-2.28)); ca=min(ca,length(p-vec2(0.,2.31))-.10);
    float u=clamp((y+1.35)/2.85,0.,1.); float gw=mix(.64,.92,smoothstep(0.,.30,u))*mix(1.,.56,smoothstep(.32,1.,u)); float gl=max(abs(p.x)-gw,max(-y-1.38,y-1.5)); float x=p.x/gw;
    vec3 lo=mix(vec3(.34,.09,.10),vec3(1.,.40,.10),lit), hi=mix(vec3(.16,.07,.34),vec3(.62,.14,.85),lit); vec3 liq=mix(lo,hi,smoothstep(.02,.95,u+.05*sin(p.x*3.+uT)))*(.35+.75*sqrt(max(0.,1.-x*x))); liq+=warm*exp(-u*4.)*(.25+.30*sin(uT*2.3)*.2+lit*1.1);
    float m=0.; for(int i=0;i<4;i++){ float k=float(i); vec2 cc=vec2(.26*sin(uT*.5+k*2.3)*(1.-.5*u),mix(-1.1,-.95+1.9*(.5+.5*sin(uT*(.22+.07*k)+k*1.9)),.25+.75*lit)); vec2 vv=(p-cc)*vec2(1.05,.92); m+=(.034+.012*mod(k,2.))/(dot(vv,vv)+.01); }
    vec3 wx=mix(vec3(.62,.30,.42),mix(vec3(1.,.62,.16),vec3(1.,.26,.50),smoothstep(-1.2,1.1,y)),.15+.85*lit); liq=mix(liq,wx*(.55+.8*lit+.35*smoothstep(1.,3.,m)),smoothstep(.62,.85,m)*(1.-.8*smoothstep(.2,.8,fin))); 
    liq+=vec3(1.,.95,.9)*(.36*smoothstep(.10,.0,abs(x+.70))*smoothstep(0.,.12,u)*smoothstep(1.,.75,u)+.16*smoothstep(.07,.0,abs(x-.80))); liq+=mix(vec3(.5,.45,.7),vec3(1.,.75,.5),lit)*pow(abs(x),7.)*.45; put(c,a,liq,aa(gl)*(.93+.05*lit)); 
    vec3 br=brass(p.x/max(bw,.1),L)*1.15; br*=1.-.45*smoothstep(.035,.0,abs(abs(y+1.80)-.36)); br+=brass(p.x,L)*.7*smoothstep(.05,.0,abs(y+1.40)); put(c,a,br,aa(ba)); put(c,a,brass(p.x/max(cw,.08),L)*(1.15-.4*smoothstep(.03,.0,abs(y-1.62))),aa(ca));
    float an=atan(y+1.84,p.x), rr=length(vec2(p.x,y+1.84)); float star=rr-.17-.12*pow(abs(cos(an*2.5+1.57)),2.); c=mix(c,mix(vec3(.20,.09,.06),vec3(2.,1.2,.45),.12+.88*lit),aa(star)*aa(ba)); for(int k=-1;k<=1;k+=2){ vec2 v=vec2(p.x-.62*float(k),y+1.84); c=mix(c,mix(vec3(.16,.08,.08),vec3(1.6,.9,.4),max(fin,step(.5,near*2.-(k>0?1.:0.)))),aa(length(v)-.075)*aa(ba)); }
    float R=length(p*vec2(.62,.42)); e=mix(vec3(1.,.40,.20),vec3(1.,.60,.35),lit)*pow(max(0.,1.-R),2.)*(.16+.05*sin(uT*2.)+.35*near+.9*fin); }
  else if(kind==48){ // Lumi the light bulb; par.x = 1 while caged, par.y = how bright
    float br=par.y; vec2 v=p-vec2(0.,.10+.03*sin(uT*2.2)); float gl=length(v)-.36; gl=min(gl,box(v+vec2(0.,.34),vec2(.17,.14),.06)); vec3 g=mix(vec3(.55,.42,.32),vec3(1.7,1.15,.50),br)*(.65+.35*smoothstep(.45,.0,length(v))); put(c,a,g,aa(gl)); put(c,a,steel(vec3(.7,.65,.6),v.x/.17,L)*(.7+.5*step(.5,fract(v.y*11.))),aa(box(v+vec2(0.,.52),vec2(.15,.12),.04)));
    vec2 ey=vec2(abs(v.x)-.12,v.y-.02); c=mix(c,vec3(.25,.08,.05),aa(length(ey*vec2(1.,.75/blink(3.)))-.045)); c=mix(c,vec3(.25,.08,.05),aa(abs(v.y+.13-(par.x>.5?-1.6:1.6)*(v.x*v.x)+(par.x>.5?0.:.02))-.016)*step(abs(v.x),.10)); c=mix(c,vec3(1.,.45,.30),aa(length(vec2(abs(v.x)-.21,v.y+.07)*vec2(1.,1.5))-.05)*.6);
    if(par.x>.5){ float cg=max(abs(abs(fract(p.x*3.4)-.5)-.5)/3.4-.026,box(p,vec2(.66,.72),.25)); cg=min(cg,abs(box(p,vec2(.66,.72),.25))-.04); cg=min(cg,abs(length(p-vec2(0.,.82))-.10)-.03); put(c,a,vec3(.40,.50,.62)*(.5+L),aa(cg)); }
    e=vec3(1.,.62,.25)*pow(max(0.,1.-length(q)),2.)*(.15+br*.75); }
  else if(kind==51){ // the ice machine. body 2.8 x 2; par.x = lid open, par.y = temper
    p/=1.28; float op=par.x, rg=par.y; float d=box(p-vec2(0.,-.12),vec2(1.38,.88),.30); 
    vec2 hp=p-vec2(-1.2,.72); float an=op*.62; vec2 lp=mat2(cos(an),-sin(an),sin(an),cos(an))*hp-vec2(1.2,.14); float ld=box(lp,vec2(1.36,.17),.13);
    vec3 hot=mix(vec3(.12,.07,.10),vec3(2.4,.85,.18),op); float in_=max(abs(p.x)-1.05,abs(p.y-.80)-.16-.18*op); put(c,a,hot*(.7+.3*sin(p.x*14.+uT*9.)),aa(in_)*step(.02,op));
    for(int k=-1;k<=1;k+=2) put(c,a,vec3(.10,.08,.12)*(1.+L),aa(box(p-vec2(.92*float(k),-.95),vec2(.22,.14),.06)));
    vec3 en=mix(vec3(.30,.72,.70),vec3(.95,.36,.34),rg*.55); vec3 bc=en*(.42+.30*p.y+.25*smoothstep(1.4,.0,abs(p.x+.5))+L*.95); bc+=.45*smoothstep(.09,.0,abs(p.x+1.13))*smoothstep(.7,.3,abs(p.y+.1)); bc=mix(bc,vec3(.92,.94,.96)*(.35+L*1.2+.3*step(.5,fract(p.y*9.))),smoothstep(.05,.03,abs(p.y-.52))); put(c,a,bc,aa(d));
    vec2 wv=p-vec2(0.,-.42); float wi=box(wv,vec2(.96,.31),.12); c=mix(c,vec3(.80,.85,.88)*(.4+L),aa(wi-.07)*aa(d)); vec2 ic=vec2(wv.x*3.1+floor(wv.y*3.1+.0)*.37,wv.y*3.1); vec2 fc=abs(fract(ic)-.5); vec3 tee=mix(vec3(.03,.07,.15),vec3(.72,.92,1.)*(.55+.5*hash(floor(ic)))*(1.-.4*op),smoothstep(.46,.36,max(fc.x,fc.y))); float jaw=abs(wv.y)-.03-.05*op-.04*sin(uT*5.)*rg; tee=mix(vec3(.02,.03,.08),tee,smoothstep(0.,.04,jaw)); c=mix(c,tee,aa(wi)*aa(d));
    vec2 ey=vec2(abs(p.x)-.48,p.y-.20); float bl=mix(blink(1.),1.,op); float w=length(ey*vec2(1.,1.15/bl))-.235; if(op<.5) w=max(w,ey.y-.07+ey.x*-.5*1.); c=mix(c,vec3(1.,.99,.94),aa(w)); vec2 pu=ey-vec2(col.a*.09*sign(p.x),-.03); if(op>.5){ float sw=length(ey); c=mix(c,vec3(.08,.05,.15),aa(abs(fract(sw*9.-atan(ey.y,ey.x)*.159-uT*1.5)-.5)*.11-.022)*aa(w)); } else c=mix(c,mix(vec3(.05,.08,.18),vec3(.7,.05,.05),rg),aa(max(length(pu)-.105,w))); c=mix(c,en*.32,aa(seg(ey,vec2(-.22,.02),vec2(.22,.24))-.045)*(1.-op)*aa(d));
    put(c,a,mix(en*1.05,vec3(.95),.15)*(.45+L*.95+.35*smoothstep(-.1,.15,lp.y)),aa(ld)); put(c,a,vec3(.95,.96,.98)*(.5+L*.8),aa(box(lp-vec2(.0,.20),vec2(.28,.06),.05)));
    e=mix(vec3(.25,.55,.8)*.10,vec3(1.,.42,.12)*.65,op)*pow(max(0.,1.-length((p-vec2(0.,.5*op))/vec2(2.1,1.9))),1.6); }
  else if(kind==52){ // the vacuum cleaner. body 3.4 x 1.5; par.x = crashed, abs(par.y)-1 = temper, sign = facing
    p/=1.266; float op=par.x, f=sign(par.y), rg=abs(par.y)-1.; vec2 P=vec2(p.x*f,p.y); float shk=.02*sin(uT*50.)*(1.-op); P.y+=shk;
    for(int k=-1;k<=1;k+=2){ vec2 v=P-vec2(1.02*float(k),-.56); float r=length(v); put(c,a,vec3(.06,.05,.08)*(1.+L),aa(r-.22)); float sa=atan(v.y,v.x)-uT*9.*(1.-op); put(c,a,vec3(.75,.55,.30)*(.5+L),aa(r-.12)*step(.0,cos(sa*3.))); }
    float d=min(box(P-vec2(0.,-.12),vec2(1.62,.48),.32),max(length((P-vec2(-.15,.05))*vec2(.62,1.))-.72,-P.y)); vec3 bc=mix(vec3(.34,.16,.46),vec3(.62,.10,.18),rg*.6); bc=bc*(.40+.55*smoothstep(-.5,.7,P.y)+L*1.1); bc+=vec3(.9,.75,1.)*.38*smoothstep(.06,.0,abs(length((P-vec2(-.15,.05))*vec2(.62,1.))-.58))*step(.2,P.y)*smoothstep(.6,-.4,P.x); put(c,a,bc,aa(d)); 
    c=mix(c,film(p.x*.35+uT*.6)*(.55+.9*uBeat)*(1.-op*.8),smoothstep(.05,.03,abs(P.y+.22))*aa(d)); 
    float nz=max(abs(P.y+.38)-.13-.24*smoothstep(1.45,2.25,P.x),max(1.35-P.x,P.x-2.22)); put(c,a,steel(vec3(.55,.52,.62),(P.y+.38)/.35,L),aa(nz)); put(c,a,vec3(.03,.02,.05),aa(max(abs(P.x-2.16)-.07,abs(P.y+.38)-.29))); float bri=max(abs(P.x-1.95)-.30,abs(P.y+.72)-.07-.03*sin(P.x*60.+uT*30.)); put(c,a,vec3(.85,.65,.30)*(.5+L*.8),aa(bri));
    float vs=box(P-vec2(.62,.20),vec2(.66,.24),.20); c=mix(c,vec3(.03,.02,.06),aa(vs)); vec2 ey=vec2(abs(P.x-.66)-.27,P.y-.20); vec3 led=mix(mix(vec3(.4,1.,.9),vec3(1.,.25,.2),clamp(rg*.4+.15,0.,1.)),vec3(1.,.8,.3),op)*1.7; float eg=op>.5?min(seg(ey,vec2(-.09,-.09),vec2(.09,.09)),seg(ey,vec2(-.09,.09),vec2(.09,-.09)))-.028:max(length(ey*vec2(1.,1./blink(5.)))-.135,ey.y-.03-ey.x*.45*-1.); c=mix(c,led,aa(eg)*aa(vs+.03)); c+=.20*aa(max(vs+.05,abs(P.x-.25+P.y*.5)-.05));
    vec2 lp=P-vec2(-.55,.70); float an=op*.9; vec2 hp=lp-vec2(-.5,0.); hp=mat2(cos(an),-sin(an),sin(an),cos(an))*hp; float ld=box(hp-vec2(.5,.02),vec2(.55,.08),.07); put(c,a,vec3(2.4,.85,.18)*(.8+.2*sin(uT*11.)),aa(max(length((lp+vec2(0.,.06))*vec2(.8,1.6))-.40,-lp.y-.12))*step(.05,op)); put(c,a,vec3(.88,.80,.62)*(.45+L),aa(ld));
    e=mix(vec3(.6,.3,1.)*.12,vec3(1.,.42,.12)*.55,op)*pow(max(0.,1.-length(q)),1.5); }
  else if(kind==62){ // the air conditioner. body 4.4 x 1.8; par.x = hot underneath, par.y = temper
    float op=par.x, rg=par.y; for(int k=-2;k<=2;k++){ float w=.42+.16*sin(float(k)*2.7); vec2 v=p-vec2(float(k)*.82+.1,-.86); put(c,a,mix(vec3(.45,.75,1.),vec3(.95,1.,1.),-v.y/w)*(.45+L),aa(max(abs(v.x)-.15*(1.+v.y/w),max(v.y,-v.y-w)))*(1.-op)); }
    put(c,a,vec3(2.6,.95,.2)*(.75+.25*sin(p.x*9.+uT*11.)),aa(box(p-vec2(0.,-.92),vec2(1.45,.20),.12))*op);
    put(c,a,vec3(.30,.32,.40)*(.5+L),aa(box(p-vec2(0.,.98),vec2(1.7,.12),.06))); float d=box(p-vec2(0.,.04),vec2(2.2,.86),.30); vec3 en=mix(vec3(.80,.80,.74),vec3(.95,.45,.40),rg*.6); vec3 bc=en*(.36+.26*p.y+L*1.05); bc+=.30*smoothstep(.08,.0,abs(p.y-.72))*step(abs(p.x),1.9); bc*=.92+.08*step(.05,abs(p.y-.52)); put(c,a,bc,aa(d));
    float gr=box(p-vec2(0.,-.50),vec2(1.75,.22),.12); vec3 sl=mix(vec3(.05,.07,.12),en*(.30+L*.6),smoothstep(.30,.42,abs(fract((p.y-.03*sin(uT*3.))*8.)-.5))); sl=mix(sl,vec3(2.2,.8,.2),op*.75*smoothstep(.4,.2,abs(fract(p.y*8.)-.5))); c=mix(c,sl,aa(gr)*aa(d));
    vec2 ey=vec2(abs(p.x)-.62,p.y-.16); float bl=mix(blink(3.),1.,op); float w=length(ey*vec2(1.,1.1/bl))-.25; if(op<.5) w=max(w,ey.y-.09-ey.x*.45); c=mix(c,vec3(.98,.99,1.),aa(w)); vec2 pu=ey-vec2(0.,-.06+.05*op); c=mix(c,mix(vec3(.05,.10,.22),vec3(.7,.05,.05),rg),aa(max(length(pu)-(.11+.05*op),w))); c=mix(c,en*.28,aa(seg(ey,vec2(-.24,.0),vec2(.24,.22))-.05)*(1.-op)*aa(d));
    vec2 th=p-vec2(1.72,.30); c=mix(c,vec3(.04,.05,.08),aa(box(th,vec2(.24,.16),.05))); c=mix(c,mix(vec3(.4,.9,1.),vec3(1.,.4,.2),op)*1.5,aa(box(th-vec2(-.24*(1.-mix(.35,1.,op)),0.),vec2(.18*mix(.35,1.,op),.06),.03)));
    e=mix(vec3(.35,.65,.9)*.10,vec3(1.,.42,.12)*.5,op)*pow(max(0.,1.-length((p-vec2(0.,-.6*op))/vec2(2.9,2.))),1.6); }
  else if(kind==53){ // pulled-in air, towards -x
    float x=(q.x+1.)*.5; float w=abs(q.y)/(.25+.75*x); float ln=0.; for(int i=0;i<4;i++){ float k=float(i); float yy=(k-1.5)*.45*(.25+.75*x)+.05*sin(x*9.+k*2.); float ph=fract(x*1.3+uT*1.9+k*.37); ln+=smoothstep(.055,.0,abs(q.y-yy))*smoothstep(.0,.25,ph)*smoothstep(.75,.4,ph); } e=vec3(.75,.65,1.)*ln*.55*smoothstep(1.,.65,x)*smoothstep(0.,.06,x)*smoothstep(1.1,.8,w); }
  else if(kind==55){ // flying ice cube
    float d=box(p,vec2(.38),.10); a=aa(d); c=mix(vec3(.22,.52,.85),vec3(.85,.98,1.),smoothstep(-.4,.4,p.y+p.x*.4)); c*=.65+.4*L; c+=.5*smoothstep(.06,.0,-d); c+=.6*aa(seg(p,vec2(-.2,.05),vec2(-.05,.22))-.035); vec2 ey=vec2(abs(p.x)-.13,p.y+.02); c=mix(c,vec3(.03,.08,.25),aa(max(length(ey)-.07,ey.y-ey.x*.5-.02))); c=mix(c,vec3(.03,.08,.25),aa(abs(p.y+.17+p.x*p.x)-.02)*step(abs(p.x),.11)); e=vec3(.3,.7,1.)*.25*pow(max(0.,1.-length(q)),1.5); }
  else if(kind==56){ // cable on the back wall, along x; par.x = on
    float y=abs(p.y); a=aa(y-.07)*.80; c=steel(vec3(.22,.17,.20),p.y/.07,L); float r=fract(p.x*.42-uT*.9); float gl=mix(.16,.45+1.5*smoothstep(.75,1.,r),par.x); c=mix(c,col.rgb*gl,aa(y-.030)); e=col.rgb*par.x*.16*smoothstep(1.,.0,abs(q.y)); }
  else if(kind==57){ // mirrorball helmet
    float r=length(q); float d=max(r-.95,-q.y-.10); a=aa(d*sz.x); float z=sqrt(max(0.,1.-r*r)); vec2 g=vec2(atan(q.x,z)*3.,asin(clamp(q.y,-1.,1.))*4.); vec2 f=abs(fract(g)-.5); c=vec3(.42,.44,.52)*(.4+.8*z)+film(hash(floor(g))+uT*.15)*(.25+.9*pow(.5+.5*sin(hash(floor(g))*40.+uT*3.),8.)); c*=smoothstep(.5,.40,max(f.x,f.y)); c=mix(c,brass(q.x,L),smoothstep(.07,.05,abs(q.y+.04))); }
  else if(kind==58){ // moustache
    vec2 v=vec2(abs(q.x),q.y); float cy=.18-.95*v.x+1.35*v.x*v.x; float th=.34*(1.-v.x)*smoothstep(-.1,.35,v.x+.25)+.03; float d=max(abs(v.y-cy+.02)-th,v.x-.98); a=aa(d*sz.y); c=vec3(.20,.09,.05)*(1.+.7*sin(q.x*30.+q.y*14.)*.3)*(.7+L*.7)+.09*smoothstep(.0,.3,v.y-cy); }
  else if(kind==59){ // bow tie
    vec2 v=vec2(abs(q.x),q.y); float d=max(abs(v.y)-.18-.62*v.x,v.x-.94); a=aa(d*sz.y); c=vec3(.92,.12,.28)*(.55+.35*v.y+L*.5); vec2 dt=fract(q*vec2(5.,3.2))-.5; c=mix(c,vec3(1.,.93,.80),aa((length(dt)-.20)*.1)); float k=box(q,vec2(.17,.34),.12); if(k<.02){ c=vec3(.70,.06,.20)*(.75+L*.5+.4*q.y); a=max(a,aa(k*sz.y)); } }
  else if(kind==60){ // star eye
    float an=atan(q.x,q.y+.03); float r=length(q); float st=abs(fract(an/6.2832*5.+.5)-.5)*2.; float d=r-mix(.98,.46,pow(st,.75)); a=aa(d*sz.x); c=mix(vec3(1.,.62,.05),vec3(1.,.95,.45),smoothstep(-.6,.6,q.y))*1.1; c=mix(c,vec3(.45,.20,.02),aa((-d-.12)*sz.x)*0.); c+=.8*aa((length(q-vec2(-.16,.22))-.12)*sz.x); c=mix(c,vec3(.25,.08,.02),aa((abs(d+.08)-.09)*sz.x)*.95); }
  else if(kind==61){ // bunny ears
    vec2 v=vec2(abs(q.x)-.42-.10*q.y,q.y); float d=length(v*vec2(3.1,1.05))-.92; a=aa(d*.25); c=vec3(.98,.93,.95)*(.62+L*.5+.15*q.y); c=mix(c,vec3(1.,.55,.68),aa((length((v+vec2(0.,.08))*vec2(5.4,1.35))-.85)*.2)); }
`;
