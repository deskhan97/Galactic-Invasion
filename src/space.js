// Escenario: nebulosa, planeta y estrellas (horneados en un cubemap), luces, asteroides y polvo.
import * as THREE from 'three';
import { mulberry } from './sim.js';

export const SUN = new THREE.Vector3(-0.55, 0.38, 0.74).normalize();

const NOISE = `
float h(vec3 p){p=fract(p*0.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}`;

export function bakeSky(renderer, size = 1536) {
  const target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.CubeCamera(0.1, 100, target);
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { sun: { value: SUN } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `
      varying vec3 d; uniform vec3 sun; ${NOISE}
      float stars(vec3 r, float k, float th){
        vec3 p=r*k, i=floor(p), f=fract(p)-.5; float s=h(i+3.0);
        vec3 o=(vec3(h(i+11.),h(i+23.),h(i+37.))-.5)*.6;
        return s>th ? smoothstep(.13,.0,length(f-o))*(.35+1.8*pow(h(i+51.),5.)) : 0.;
      }
      void main(){
        vec3 r=normalize(d);
        vec3 q=vec3(fbm(r*2.0+3.),fbm(r*2.0+17.),fbm(r*2.0+31.));
        float n=fbm(r*2.6+q*1.7), m=fbm(r*5.0-q*1.2+9.);
        float band=exp(-pow(dot(r,normalize(vec3(.25,.9,-.35)))*2.0+(q.x-.5)*1.4,2.0));
        float dens=smoothstep(.42,.85,n)*band;
        vec3 col=vec3(.006,.008,.014);
        col+=mix(vec3(.03,.09,.13),vec3(.42,.16,.08),smoothstep(.35,.68,q.y))*dens*1.1;
        col+=vec3(.55,.33,.18)*pow(dens,3.0)*1.5;
        col*=1.0-.75*smoothstep(.45,.7,m)*band;
        float dust=1.0-.8*smoothstep(.5,.72,m)*band;
        vec3 st=vec3(1.,.95,.88)*stars(r,60.,.93)+vec3(.8,.9,1.)*stars(r,130.,.94)*.7+vec3(1.,.85,.7)*stars(r,240.,.95)*.5*(.4+band);
        col+=st*dust*1.3;
        float sd=max(dot(r,sun),0.);
        col+=vec3(1.,.83,.6)*(pow(sd,2600.)*14.+pow(sd,220.)*.5+pow(sd,14.)*.10);
        // Planeta con atmósfera
        vec3 c=normalize(vec3(.74,-.16,.62)); float R=.36; float b=dot(r,c); float h2=1.-R*R;
        float disc=b*b-h2;
        float edge=acos(clamp(b,-1.,1.))/asin(R);
        float aa=fwidth(edge);
          if(b>0.){
          vec3 g=normalize(r-c*b);
          col+=vec3(.9,.45,.2)*exp(-max(edge-1.,0.)*26.)*smoothstep(-.3,.6,dot(g,sun))*.55*step(1.,edge+aa);
          vec3 p=(r*(b-sqrt(max(disc,0.)))-c)/R;
          float l=dot(p,sun);
          float e=p.y*4.+fbm(p*3.)*1.6;
          vec3 s=mix(vec3(.30,.17,.11),vec3(.62,.45,.31),fbm(vec3(e*1.6,p.xz*.8)));
          s=mix(s,vec3(.75,.66,.55),smoothstep(.55,.8,fbm(p*vec3(3.,9.,3.)+4.))*.6);
          float rim=pow(1.-max(dot(p,-r),0.),3.5);
          vec3 body=s*s*smoothstep(-.12,.9,l)*1.1+vec3(.9,.5,.25)*rim*smoothstep(-.3,.5,l)*.6;
          col=mix(body,col,smoothstep(1.-aa*1.5,1.,edge));
        }
        gl_FragColor=vec4(col,1.);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat));
  cam.update(renderer, scene);
  mat.dispose();
  return target.texture;
}

export function addLights(scene) {
  const sun = new THREE.DirectionalLight(0xffe3c2, 3.4);
  sun.position.copy(SUN);
  const fill = new THREE.DirectionalLight(0x5f86b0, 0.9);
  fill.position.set(0.7, -0.3, -0.8);
  scene.add(sun, fill, new THREE.HemisphereLight(0x8fa6c4, 0x3a2a20, 0.55));
}

function rockGeometry(seed) {
  const r = mulberry(seed * 97 + 5);
  const waves = Array.from({ length: 16 }, (_, i) => ({
    d: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(1.4 + i * 0.55),
    p: r() * 6.28, a: 0.17 / (1 + i * 0.42),
  }));
  const dents = Array.from({ length: 5 }, () => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize());
  const sq = new THREE.Vector3(0.8 + r() * 0.45, 0.7 + r() * 0.3, 0.8 + r() * 0.45);
  const g = new THREE.IcosahedronGeometry(1, 5);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let k = 0.92;
    for (const w of waves) k += Math.sin(v.dot(w.d) * 2 + w.p) * w.a;
    for (const c of dents) { const d = v.distanceTo(c); if (d < 0.5) k -= 0.16 * (1 - (d / 0.5) ** 2); }
    v.multiplyScalar(Math.max(0.55, Math.min(1.12, k))).multiply(sq);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function buildAsteroids(scene, asteroids) {
  const geos = [0, 1, 2, 3].map(rockGeometry);
  const make = (veins) => {
    const m = new THREE.MeshStandardMaterial({ color: 0x7d7066, roughness: 0.95, metalness: 0.08 });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; ${NOISE}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.45+1.0*fbm(vO*4.0);')
        .replace('#include <emissivemap_fragment>', veins ? `#include <emissivemap_fragment>
          float ve=abs(fbm(vO*1.7+5.)-.5); float ma=smoothstep(.5,.62,vn(vO*2.2+2.));
          totalEmissiveRadiance+=vec3(1.,.52,.14)*(1.-smoothstep(.0,.028,ve))*ma*1.5;` : '#include <emissivemap_fragment>');
    };
    m.customProgramCacheKey = () => 'rock' + veins;
    return m;
  };
  const full = make(true), empty = make(false);
  const views = asteroids.map((a) => {
    const mesh = new THREE.Mesh(geos[a.variant], full);
    mesh.position.copy(a.pos);
    mesh.rotation.set(a.spin, a.spin * 2, a.spin * 3);
    scene.add(mesh);
    return { a, mesh };
  });
  return (dt) => {
    for (const { a, mesh } of views) {
      mesh.rotation.y += (dt * 0.6) / a.radius;
      mesh.scale.setScalar(a.radius * (0.72 + 0.28 * (a.res / a.max)));
      if (a.res <= 0) mesh.material = empty;
    }
  };
}

// Polvo que envuelve a la cámara para dar sensación de movimiento.
export function buildDust(scene) {
  const n = 900, box = 700;
  const p = new Float32Array(n * 3);
  for (let i = 0; i < p.length; i++) p[i] = Math.random() * box;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Vector3() } },
    vertexShader: `uniform vec3 c; varying float a;
      void main(){ vec3 q=mod(position-c,${box}.)-${box / 2}.; float d=length(q);
        a=smoothstep(${box / 2}.,120.,d)*smoothstep(10.,60.,d);
        gl_Position=projectionMatrix*viewMatrix*vec4(q+c,1.); gl_PointSize=clamp(260./d,1.,3.); }`,
    fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(.75,.7,.62,a*.35); }',
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  scene.add(pts);
  return (cam) => m.uniforms.c.value.copy(cam.position);
}
