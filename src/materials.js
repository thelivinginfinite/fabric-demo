import * as THREE from 'three'
import { asset } from './assets.js'

const fabric = `
  varying vec3 cloth;
  float hem(float distance, float width){
    float aa = max(.00012, fwidth(distance)*.55);
    return 1. - smoothstep(width-aa, width+aa, abs(distance));
  }
  float hash21(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
    q += dot(q,q.yzx + 33.33);
    return fract((q.x + q.y)*q.z);
  }
  float noise2(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
               mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
  }
`

// The shirt panel is part of the continuous torso so the shoulder openings
// can follow the deltoids. All measurements are in the original bind pose.
const top = `
  float x=abs(cloth.x), y=cloth.y, z=cloth.z;
  float front=smoothstep(.064,.123,z);
  float neck = mix(1.389,1.354,front) + pow(x/.081,2.)*.106;
  float strap=mix(.105,.126,front) + .086*(1.-smoothstep(1.262,1.397,y));
  float edge=min(min(neck-y,y-1.168),strap-x);
  float jersey = smoothstep(-.001,.001,edge);
  vec3 dye=mix(vec3(.004,.033,.051),vec3(.005,.093,.119),smoothstep(1.193,1.201,y));
  dye *= 1. - .31 * hem(edge-.004,.002) - .22*hem(y-1.202,.001);
  dye *= 1. - .24 * hem(x-.142+.35*(y-1.19),.0015);
  dye += .031 * hem(edge-.007,.0008);
  // Small reflective chevrons at center chest
  float mark = hem(abs(y-1.322+.45*x)-.004,.0018)*step(x,.014)*front;
  dye = mix(dye,vec3(.72,.95,1.),mark);
  vec3 skin = mix(vec3(.59,.32,.19), diffuseColor.rgb * vec3(.91,.75,.66),smoothstep(.25,.95,diffuseColor.a));
  skin *= 1. - .18*hem(edge,.004);
  skin *= .74+.26*smoothstep(1.061,1.09,y+step(.24,x));
  diffuseColor.rgb=mix(skin,dye,jersey);
  if(face>0. && y>1.525 && z>.15){
    float cheek=length(vec2((x-.043)*39.,(y-1.608)*71.));
    float lips=length(vec2(x*46.,(y-1.566)*139.));
    diffuseColor.rgb=mix(skin,vec3(.73,.28,.25),.25*(1.-smoothstep(.1,1.,cheek)));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.083,.104),.61*(1.-smoothstep(.53,1.,lips)));
    diffuseColor.rgb=mix(skin,diffuseColor.rgb,smoothstep(1.525,1.555,y));
  }
  if(face==3.)diffuseColor.rgb*=mix(vec3(.68,.58,.62),vec3(1.),jersey);
  if(armor>0.){
    vec3 plate=armor<1.5?vec3(.64,.7,.76):armor<2.5?vec3(.067,.027,.118):vec3(.012,.19,.153);
    float trim=hem(y-1.185-x*.35,.004)+hem(edge-.007,.003)+hem(y-1.224-x*.4,.002);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(plate,vec3(.93,.57,.19),min(trim,1.)),jersey);
  }
  diffuseColor.a=1.;
`

const pants = `
  uniform vec2 wet;
  uniform float clock;
  uniform vec2 draining;
  uniform bool overlay;
  uniform float fit;
  uniform vec2 core;
  uniform sampler2D seams;

  // False-colour inspection of the product underneath the opaque pants.
  // The front and back of the core fill from separate application points.
  vec3 protection(vec3 textile,vec3 p, float thread) {
    float x=abs(p.x),y=p.y,z=p.z;
    float back=1.-smoothstep(.02,.15,z);
    float top=fit<1.5?.982:(fit<2.5?1.031:1.051);
    float shape=min(top-y,y-.775-(1.-.55*back)*.118*smoothstep(.025,.171,x));
    float padWidth=.045+.019*smoothstep(.82,.93,y);
    float padEnd=mix(.935,.966,back)-y-.03*pow(x/.073, 4.);
    float liner=min(min(padWidth-x,padEnd),y-.797);
    if(fit==1.)shape=liner;
    if(fit==0.)shape-=.045*smoothstep(.046,.147,x)*(1.-smoothstep(.876,.91,y));
    vec3 tint=mix(vec3(.184,.456,.58),vec3(.56,.771,.843),step(.5,fit));
    float crease=.5+.5*sin(510.*x+154.*z+4.*sin(y*91.));
    if(fit>=2.)tint*=.83+.17*crease;
    if(fit!=1.){
      tint*=.65+.35*smoothstep(.017,.022,top-y);
      tint*=1.-.21*hem(top-y-.024,.0018);
    }
    if(fit==3.){
      float tab=smoothstep(.079,.085,x)*smoothstep(.114,.124,z);
      tab*=hem(y-.946,.019)+hem(y-.994,.017);
      tint=mix(tint,vec3(.052,.31,.48),tab);
    }
    float channel=hem(liner-.009,.0025)+.6*hem(liner-.015,.0012);
    vec3 panel=vec3(.6,.85,.898)*(1.-channel*.23);
    tint=mix(tint,panel,smoothstep(-.001,.001,liner));
    float variation=(noise2(vec2(x*37.,y*43.))-.5)*.014;
    float liquid=length(vec3(p.x,y-.831,z-.14)*vec3(1.,.79,.6))+variation;
    float heavy=length(vec3(p.x,y-.831,z-.046)*vec3(1.,.79,.6))+variation;
    float urine=1.-smoothstep(-.025,.005,liquid-.133*sqrt(core.x));
    float stool=1.-smoothstep(-.021,.004,heavy-.135*sqrt(core.y));
    tint=mix(tint,vec3(.72,.505,.132),urine*.88);
    tint=mix(tint,vec3(.25,.098,.043),stool*.89);
    tint*=.956+.084*thread;
    tint=mix(tint,vec3(.013,.35,.425),hem(shape-.004,.0027));
    return mix(textile,tint,smoothstep(-.002,.002,shape));
  }
  // Each channel has its own outer wicking edge, inner stain, and two
  // winding paths on the legs. Values are cumulative exposure in mL.
  vec3 exposure(vec3 p,float amount,float heavy,float flow){
    if (amount < .001) return vec3(0.);
    float x=abs(p.x), y=p.y;
    float side=sign(p.x);
    float f=1.-exp(-amount*.055);
    float radius=.017+.083*sqrt(f)+.038*(1.-exp(-amount*.005));
    float z=p.z-.09;
    vec2 uv=vec2(p.x+z*.37,y-z*.67);
    float fuzz=(noise2(uv*34.)-.5)*.024 + (noise2(uv*104.)-.5)*.010
       +(noise2(uv*550.)-.5)*.004;
    float front=mix(1.,-1.,heavy);
    float bias=front*.012+.011*sin(y*39.);
    float d=length(vec3((p.x-bias)*1.06,(y-.818)*.93,(z-front*.041)*.89)) + fuzz;
    float size = radius-d;
    float reach = min(.745, (.018+sqrt(amount)*mix(.063,.033,heavy)) * (1.-side*.15));
    float del=clamp((.815-y)/.7,0.,1.);
    float width=.006+.025*f*(1.-del);
    float taper=smoothstep(-.02,.04,y+reach-.817);
    float along=clamp((.811-y)/.019,0.,33.99);
    int row=int(heavy)*2+(side<0.?0:1);
    vec3 a=texelFetch(seams,ivec2(int(along),row),0).xyz;
    vec3 b=texelFetch(seams,ivec2(int(along)+1,row),0).xyz;
    vec3 delta=p-mix(a,b,fract(along));
    float tr=length(delta.xz);
    float stream=(width*1.58-tr+fuzz*.53);
    float fine=.009*f-length(delta.xz+vec2(.015*side,.021*front))+fuzz*.4;
    float trails=max(stream,fine)*(1.-heavy*.09);
    float track=min(min(trails,.84-y),y+reach-.792-tr*.75+fuzz);
    float mask=max(size,track);
    float edge=smoothstep(-.009,.004,mask)*smoothstep(0.,.52,amount);
    float grain = noise2(uv*47.)*.24 + noise2(uv*18.)*.33;
    float stain=smoothstep(-.002,.044,mask)*smoothstep(0.,6.,amount)*(.51+grain);
    float pulse=sin(78.*y+clock*16.+side*2.)*.5+.5;
    float film=1.-smoothstep(.001,.006,tr-.003*pulse);
    float glint=film*taper*(.36+pulse*.64)*smoothstep(0.,6.,flow)*step(y,.822);
    return vec3(edge,stain,glint);
  }
`
const pantsColor = `
  float x=abs(cloth.x),y=cloth.y,z=cloth.z;
  float leg = .095+(.94-y)*.11;
  float sideSeam=z-.1-.039*sin(y*7.)+.045*(1.-smoothstep(.33,.67,y));
  float seam=(hem(sideSeam,.0014)+hem(sideSeam-.004,.0006))*smoothstep(leg-.013,leg+.01,x);
  float band=y-.994-.012*cos(x*16.);
  float rear=(1.-smoothstep(.06,.115,z));
  float panel=y-.918-.36*x;
  float shade = 1. - .118*seam - .138*hem(band,.0013)-.068*hem(band+.004,.001)
    -.055*step(0.,band)-.145*hem(y-.117,.0014)
    -.14*rear*hem(panel,.0013)-.10*hem(x,.0015)*smoothstep(.806,.844,y)*(1.-step(0.,band));
  shade *= 1.-.21*(1.-smoothstep(.008,.093,x))*smoothstep(.56,.8,y)*(1.-smoothstep(.82,.91,y));
  float thread=noise2(vec2(x+y,z-y)*760.);
  float stretch=sin(y*155.+sin(x*37.)+sin(z*22.))*.013;
  shade *= 1.+stretch*(1.-smoothstep(.02,.082,abs(y-.512)));
  diffuseColor.rgb=vec3(.734,.77,.816)*shade*(.968+.056*thread);
  vec3 water=exposure(cloth,wet.x,0.,draining.x);
  vec3 matter=exposure(cloth,wet.y,1.,draining.y);
  float soaked=max(water.x,matter.x);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.67,.644,.489),water.x);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.9,.786,.445),water.y);
  diffuseColor.rgb*=1.-.14*water.x*(1.-smoothstep(.1,.34,water.y));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.345,.193,.081)*shade,matter.x*.77);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.119,.052,.021)*shade*(.72+.56*thread),matter.y*.99);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.49,.308,.077),.48*water.z);
  diffuseColor.rgb+=vec3(.29,.244,.136)*pow(water.z+matter.z*.63,4.);
  if(overlay)diffuseColor.rgb=protection(diffuseColor.rgb,cloth,thread);
`

export async function makeMaterials() {
  const loader = new THREE.TextureLoader()
  const maps = {}
  await Promise.all(
    ['Top', 'Hair', 'Brow', 'Lash', 'Eyes', 'Shoes'].map(async (name) => {
      const map = await loader.loadAsync(asset('athlete/' + name + '.webp'))
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = 4
      maps[name] = map
    }),
  )
  const uniforms = {
    face: {value:0},
    armor: {value:0},
    wet: { value: new THREE.Vector2() },
    clock: { value: 0 },
    draining: { value: new THREE.Vector2() },
    padding: { value: 0 },
    core: { value: new THREE.Vector2() },
    fit: { value: 0 },
    overlay: { value: false },
    seams: { value: null },
  }
  function surface(map, roughness, options = {}) {
    return new THREE.MeshStandardMaterial({ map: maps[map] || null, roughness, ...options })
  }
  const materials = {
    Top: surface('Top', 0.56),
    Pants: surface(null, 0.75, { side: THREE.DoubleSide }),
    Shoes: surface('Shoes', 0.66, { side: THREE.DoubleSide }),
    Brow: surface('Brow', 0.9, { alphaTest: 0.18, side: THREE.DoubleSide }),
    Lash: surface('Lash', 0.9, { alphaTest: 0.35, side: THREE.DoubleSide }),
    Eyes: surface('Eyes', 0.27),
    Hair: surface('Hair', 0.53, { alphaTest: 0.12, side: THREE.DoubleSide }),
  }
  for (const m of ['Top', 'Pants']) {
    const lower = m === 'Pants'
    materials[m].customProgramCacheKey = () => m
    materials[m].onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms)
      s.vertexShader =
        'varying vec3 cloth; uniform float padding;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          cloth=position;
          ${
            lower
              ? `float pad=(1.-smoothstep(.035,.154,abs(position.x)))*(1.-smoothstep(.046,.155,abs(position.y-.866)));
          transformed += normal*padding*pad;`
              : ''
          }
        `,
        )
      s.fragmentShader =
        fabric +
        (lower ? pants : 'uniform float face; uniform float armor;\n') +
        s.fragmentShader.replace('#include <color_fragment>', lower ? pantsColor : top).replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          ${lower ? 'roughnessFactor=mix(.76,.26,soaked)-.11*water.z;' : 'roughnessFactor=mix(.54,armor>0.?.29:.7,jersey);'}
        `,
        )
    }
  }
  materials.Eyes.onBeforeCompile = s => {
    s.uniforms.face=uniforms.face
    s.vertexShader='varying vec3 eyePos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n eyePos=position;')
    s.fragmentShader='varying vec3 eyePos; uniform float face;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      if(face>0.){
        vec2 q=vec2(abs(eyePos.x)-.032,eyePos.y-1.635)/vec2(.0084,.0096);
        float r=length(q);
        vec3 iris=face<1.5?vec3(.031,.41,.68):face<2.5?vec3(.61,.25,.029):vec3(.37,.081,.65);
        iris*=smoothstep(.34,.49,r)*(1.-smoothstep(.75,.98,r))*(1.-smoothstep(-.4,.68,q.y));
        diffuseColor.rgb=mix(iris,vec3(.76,.74,.7),smoothstep(.97,1.08,r));
        q.x*=sign(eyePos.x);
        diffuseColor.rgb+=vec3(1.-smoothstep(.12,.22,length(q-vec2(-.24,.27))));
      }
    `)
  }
  materials.Hair.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      `
      float strand = pow(dot(diffuseColor.rgb,vec3(.37,.43,.2)),.39);
      diffuseColor.rgb=vec3(.076,.085,.107)+vec3(1.06,1.13,1.21)*strand;
    `,
    )
  }
  materials.Shoes.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      `
      diffuseColor.rgb=mix(vec3(.014,.056,.065),vec3(.7,.765,.80),
        smoothstep(.024,.44,dot(diffuseColor.rgb,vec3(.29,.48,.23))));
    `,
    )
  }
  return { materials, uniforms }
}
