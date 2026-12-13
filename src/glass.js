// Moving pane: bead coordinates live on the glass, refraction samples the exterior pass.
export const glassVertex = `
varying vec2 pane;
void main(){
  pane = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`

export const glassFragment = `
uniform sampler2D outside;
uniform vec2 resolution;
uniform float clock, breath, opening;
varying vec2 pane;
vec3 rnd(vec2 p) {
  vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.xxy+v.yzz)*v.zyx);
}
vec3 bead(vec2 p, float scale, float speed){
  vec2 q=p*scale;
  q.y+=clock*speed;
  vec2 cell=floor(q);
  vec3 h=rnd(cell);
  vec2 d=fract(q)-.5;
  d-=(h.xy-.5)*.68;
  d.x+=sin(7.*d.y+h.z*16.+clock*.74)*.012;
  d.y*=speed>0.? .58:.88;
  float size=.022+.112*pow(h.z,4.);
  float l=length(d)/size;
  float w=(1.-smoothstep(.75,1.05,l))*smoothstep(.22,.87,h.z);
  return vec3(d/size*w,w);
}
void main(){
  vec2 uv=gl_FragCoord.xy/resolution;
  vec2 p=pane*vec2(2.46,.94);
  vec3 a=bead(p,29.,0.)+.71*bead(p,58.,0.)+bead(p,10.,.82);
  float stream=sin(p.x*48.+.6*sin(p.y*8.+p.x*8.)+.26*sin(p.y*22.));
  float thin=pow(abs(stream),170.)*.06*smoothstep(.38,1.,sin(p.x*110.+clock*.5));
  vec2 off=a.xy*.013+vec2(thin*.028,0.);
  vec3 bg=texture2D(outside,uv+off).rgb;
  float shine=smoothstep(.14,.58,-a.y+.16*a.x)*.48;
  float wet=min(1.,a.z);
  float veil=breath*(1.-smoothstep(.04,.44,length((uv-vec2(.45,.48))*vec2(1.5,1.))));
  vec3 col=bg*(.92-.43*wet-veil*.38)+vec3(.002,.009,.011);
  col+=vec3(.29,.55,.61)*(shine+thin)*(.16+sqrt(bg.g)*2.16);
  col+=vec3(.16,.26,.27)*veil*.4;
  vec2 g=(p-vec2(1.74,.028+opening*.94))*vec2(1.,1.18);
  float dial=exp(-abs(length(g)-.23)*140.)*(.5+.42*sin(83.*atan(g.y,g.x)));
  col+=vec3(.072,.03,.006)*dial;
  float edge=1.-pane.y;
  col*=.68+.32*smoothstep(0.,.012,edge);
  col+=vec3(.22,.45,.48)*(1.-smoothstep(.0003,.0025,abs(edge-.002)));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`
