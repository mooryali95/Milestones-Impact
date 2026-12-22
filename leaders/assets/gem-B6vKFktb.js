const m=`precision highp float;
uniform vec2 uR; uniform float uA, uP, uG, uT, uTilt;
const float PI=3.14159265;
vec3 N[32]; float Dd[32]; float K[32];
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
void build(){
for(int t=0;t<4;t++){ float ft=float(t);
float el = t==0?-0.83:t==1?-0.44:t==2?0.40:0.79;
float d  = t==0?0.715:t==1?0.845:t==2?0.850:0.705;
float off= (t==0||t==3)?0.0:PI/8.0;
for(int k=0;k<8;k++){ float a=float(k)*PI/4.0+off; int i=t*8+k;
vec3 n=vec3(cos(a)*cos(el),sin(el),sin(a)*cos(el));
float ord=mod(float(k)*3.0,8.0); float key=(ft*8.0+ord+0.5)/32.0;
if(i<32){ for(int j=0;j<32;j++){ if(j==i){N[j]=n;Dd[j]=d;K[j]=key;} } } } } }
vec3 env(vec3 d){
float y=d.y; vec3 c=mix(vec3(.006,.022,.030),vec3(.045,.135,.155),smoothstep(-.7,1.,y));
c+=vec3(1.25,1.16,1.0)*smoothstep(.86,.97,dot(d,normalize(vec3(.62,.62,.48))))*1.7;
c+=vec3(.55,.80,.86)*smoothstep(.90,.985,dot(d,normalize(vec3(-.85,.25,.46))))*1.1;
float s=smoothstep(.10,.0,abs(d.x*.8+d.y*.45-.28))*smoothstep(-.1,.5,d.z); c+=vec3(1.0,.93,.80)*s*.55;
float s2=smoothstep(.07,.0,abs(d.x*.7-d.y*.6+.42)); c+=vec3(.85,.55,.22)*s2*.50;
c+=vec3(.9,.62,.28)*smoothstep(.93,1.,dot(d,normalize(vec3(.1,-.95,.3))))*.8;
return c; }
float hitOut(vec3 o,vec3 d,out int id,out float e){ float tn=-1e9,tf=1e9; id=-1; float t2=-1e9;
for(int i=0;i<32;i++){ float dn=dot(d,N[i]),t=(Dd[i]-dot(o,N[i]))/dn; if(dn<0.){ if(t>tn){t2=tn;tn=t;id=i;} else if(t>t2)t2=t; } else tf=min(tf,t);} e=min(tn-t2,(tf-tn)); return tn<tf?tn:-1.; }
void face(int id,out vec3 n,out float lit){ n=vec3(0.);lit=0.; for(int i=0;i<32;i++) if(i==id){ n=N[i]; lit=smoothstep(K[i]-.035,K[i]+.01,uP);} }
float hitIn(vec3 o,vec3 d,out int id){ float tf=1e9;id=0; for(int i=0;i<32;i++){ float dn=dot(d,N[i]); if(dn>1e-4){ float t=(Dd[i]-dot(o,N[i]))/dn; if(t<tf){tf=t;id=i;} } } return tf; }
vec4 shade(vec2 p){
vec3 ro=vec3(0.,0.,5.2), rd=normalize(vec3(p*.268,-1.));
ro.yz=rot(uTilt)*ro.yz; rd.yz=rot(uTilt)*rd.yz; vec3 Lro=ro; mat2 R=rot(uA); ro.xz=R*ro.xz; vec3 rd0=rd; rd.xz=R*rd.xz;
mat2 B=rot(-uA); int id; float e; float t=hitOut(ro,rd,id,e); if(t<0.) return vec4(0.);
vec3 n; float lit; face(id,n,lit); vec3 q=ro+rd*t; float ci=-dot(rd,n);
float F=.10+.90*pow(1.-ci,5.); vec3 r=reflect(rd,n); r.xz=B*r.xz; vec3 er=env(r);
vec3 gold=vec3(1.0,.70,.30), glass=vec3(0.);
vec3 T=vec3(1.); float gw=0.; vec3 d=refract(rd,n,1./1.75), o=q-n*.0005;
for(int b=0;b<5;b++){ int f; float s=hitIn(o,d,f); vec3 m; float l; face(f,m,l); gw+=(1.-gw)*l*(b==0?.75:.3);
vec3 abso=mix(vec3(.80,.36,.28),vec3(.05,.42,1.30),max(l*.75,lit)); T*=exp(-abso*s*.62); vec3 h=o+d*s;
vec3 x=refract(d,-m,1.75); float c=dot(d,m);
if(dot(x,x)>0.){ float f0=.075+.925*pow(1.-max(0.,sqrt(max(0.,1.-1.75*1.75*(1.-c*c)))),5.); vec3 xx=x; xx.xz=B*xx.xz; glass+=T*(1.-f0)*env(xx)*1.55; T*=f0; }
glass+=T*gold*l*.055*float(b<3); d=reflect(d,m); o=h+d*.0005; T*=.97; }
vec3 nb=n; nb.xz=B*nb.xz;
float lg=dot(glass,vec3(.3,.5,.2)); glass=mix(glass,lg*vec3(1.55,.98,.42),gw*.55); vec3 gg=pow(vec3(lg*1.25),vec3(1.35))*vec3(2.9,1.52,.34)+vec3(.10,.038,.004);
float lr=dot(er,vec3(.3,.5,.2)); vec3 gm=vec3(1.25,.74,.21)*(lr*1.25+.015)+vec3(1.2,.86,.42)*pow(max(0.,dot(nb,normalize(vec3(.45,.6,.66)))),6.)*.95;
vec3 col=mix(glass+er*F, gg*.72+gm*.62, lit);
float line=smoothstep(.0095,.001,e); col+=mix(vec3(.70,.66,.52),vec3(1.,.84,.52),lit)*line*.42;
col*=1.+uG*.5; col=col/(1.+col*.42); col=pow(col,vec3(.4545*1.06)); return vec4(col,1.); }
void main(){ build(); vec4 c=vec4(0.); vec2 f=gl_FragCoord.xy;
for(int i=0;i<2;i++)for(int j=0;j<2;j++){ vec2 p=(2.*(f+vec2(float(i),float(j))*.5-.25)-uR)/uR.y; c+=shade(p); }
c/=4.; gl_FragColor=vec4(c.rgb,c.a); }`,g="attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";function h(o,c=!1){const t=o.getContext("webgl",{alpha:!0,premultipliedAlpha:!0,preserveDrawingBuffer:c,failIfMajorPerformanceCaveat:!c});if(!t)return null;const f=t.getExtension("WEBGL_debug_renderer_info");if(!c&&/swiftshader|llvmpipe|software|basic render/i.test(String(t.getParameter(f?f.UNMASKED_RENDERER_WEBGL:t.RENDERER))))return null;const r=t.createProgram();for(const[e,l]of[[t.VERTEX_SHADER,g],[t.FRAGMENT_SHADER,m]]){const a=t.createShader(e);t.shaderSource(a,l),t.compileShader(a),t.attachShader(r,a)}if(t.linkProgram(r),!t.getProgramParameter(r,t.LINK_STATUS))return null;t.useProgram(r),t.bindBuffer(t.ARRAY_BUFFER,t.createBuffer()),t.bufferData(t.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),t.STATIC_DRAW);const n=t.getAttribLocation(r,"a");t.enableVertexAttribArray(n),t.vertexAttribPointer(n,2,t.FLOAT,!1,0,0);const i=Object.fromEntries(["uR","uA","uP","uG","uTilt"].map(e=>[e,t.getUniformLocation(r,e)])),d=e=>{t.viewport(0,0,o.width,o.height),t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT),t.uniform2f(i.uR,o.width,o.height),t.uniform1f(i.uA,e.a),t.uniform1f(i.uP,e.p),t.uniform1f(i.uG,e.g||0),t.uniform1f(i.uTilt,e.t??.16),t.drawArrays(t.TRIANGLES,0,3)};return{draw:d,cost:(e,l)=>{const a=new Uint8Array(4);o.width=o.height=200;let s=0;for(let v=0;v<2;v++){const u=performance.now();d(e),t.readPixels(0,0,1,1,t.RGBA,t.UNSIGNED_BYTE,a),s=performance.now()-u}return s*(l/200)**2},free:()=>t.getExtension("WEBGL_lose_context")?.loseContext()}}export{h as createGem};
