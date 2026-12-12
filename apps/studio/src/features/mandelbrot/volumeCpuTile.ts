import type {TileJob, WorkerView} from "./volumeWorkerProtocol";

const clamp = (x: number, lower: number, upper: number) => Math.min(upper, Math.max(lower,x));
const length = (x: number,y: number,z: number) => Math.sqrt(x*x+y*y+z*z);
function spongeArm(v: number, scale: number) {
  const x = v*scale;
  return Math.abs(1-3*Math.abs(x-2*Math.floor(x*.5)-1));
}
const lightLength = length(-.45,.75,.65);
const light = [-.45/lightLength,.75/lightLength,.65/lightLength];

function distanceField(view: WorkerView) {
  const {family, iterations, exponent, boxScale, spongeDepth, shimanskiDepth, shimanskiTwist, julia, slice} = view;
  let orbitTrap = 0;
  function sample(px: number, py: number, pz: number) {
    let x = px, y = py, z = pz, w = slice;
    let derivative = 1;
    orbitTrap = 2;
    if (family === 4) {
      let shape = length(x,y,z)-1;
      orbitTrap = .15;
      if (shape > .02) return shape;
      let unit = 1;
      orbitTrap = .35;
      for (let i=0; i<shimanskiDepth; i++) {
        const angle=shimanskiTwist*(.65+.5*z);
        const c=Math.cos(angle), s=Math.sin(angle);
        const qx=c*x-s*y, qy=s*x+c*y;
        const cut=-Math.min(Math.hypot(qx+.19*z,qy-.14)-.23,Math.hypot(qy+.14,z-.19*qx)-.17);
        shape=Math.max(shape,.5*unit*cut);
        orbitTrap=Math.min(orbitTrap,Math.abs(cut))+.04;
        const nextX=2*Math.abs(z)-1;
        z=2*Math.abs(y)-1;
        y=2*Math.abs(x)-1;
        x=nextX;
        unit*=.5;
      }
      return shape;
    }
    if (family === 3) {
      const a = Math.abs(x)-1, b = Math.abs(y)-1, c = Math.abs(z)-1;
      let distance = length(Math.max(a,0),Math.max(b,0),Math.max(c,0)) + Math.min(Math.max(a,b,c),0);
      let scale = 1;
      orbitTrap = .4;
      for (let i=0; i<spongeDepth; i++) {
        const ax=spongeArm(x,scale), ay=spongeArm(y,scale), az=spongeArm(z,scale);
        scale *= 3;
        const tunnel = (Math.min(Math.max(ax,ay),Math.max(ay,az),Math.max(az,ax))-1)/scale;
        distance = Math.max(distance,tunnel);
        orbitTrap += .6*tunnel;
      }
      return distance;
    }
    if (family === 2) {
      const seedX=px*5, seedY=py*5, seedZ=pz*5;
      x=seedX; y=seedY; z=seedZ;
      for (let i=0; i<iterations; i++) {
        x=2*clamp(x,-1,1)-x; y=2*clamp(y,-1,1)-y; z=2*clamp(z,-1,1)-z;
        const radiusSquared=x*x+y*y+z*z;
        orbitTrap=Math.min(orbitTrap,Math.sqrt(radiusSquared));
        const fold=clamp(1/Math.max(radiusSquared,.25),1,4);
        const scale=boxScale*fold;
        x=x*scale+seedX; y=y*scale+seedY; z=z*scale+seedZ;
        derivative=derivative*Math.abs(scale)+1;
        if(x*x+y*y+z*z>400) break;
      }
      return length(x,y,z)/(5*derivative);
    }
    for (let i=0; i<=iterations; i++) {
      const r=Math.sqrt(x*x+y*y+z*z+(family===1?w*w:0));
      if (r>4) return .5*Math.log(r)*r/Math.max(derivative,1e-12);
      orbitTrap=Math.min(orbitTrap,r);
      if (i===iterations) break;
      if (family===0) {
        const safeR=Math.max(r,1e-8);
        const theta=Math.acos(clamp(z/safeR,-1,1))*exponent;
        const phi=Math.atan2(y,x)*exponent;
        const power=safeR**(exponent-1);
        derivative=exponent*power*derivative+1;
        const radial=power*r;
        x=px+radial*Math.sin(theta)*Math.cos(phi);
        y=py+radial*Math.sin(theta)*Math.sin(phi);
        z=pz+radial*Math.cos(theta);
      } else {
        derivative*=2*r;
        const real=x*x-y*y-z*z-w*w;
        y=2*x*y+julia[1]; z=2*x*z+julia[2]; w=2*x*w+julia[3]; x=real+julia[0];
      }
    }
    return 0;
  }
  return {sample, trap: () => orbitTrap};
}

// CPU version of the distance estimators in volumeShader.ts. In this mode
// each dedicated worker renders complete tiles and returns their pixels.
export function renderCpuTile({view,tile,color}: TileJob) {
  const {width,height,eye:[ex,ey,ez],inverseView:m,inverseProjection:p,pixelAngle,tintA,tintB} = view;
  const {sample,trap} = distanceField(view);
  const output = new Uint8Array(tile.width*tile.height*4);
  const rgb = Number.parseInt(color.slice(1),16);
  const tint = [rgb>>16,(rgb>>8)&255,rgb&255];
  const sphere = (view.family===2?9:4)-ex*ex-ey*ey-ez*ez;
  const put = (value: number, channel: number, outline: number) =>
    Math.round(255*clamp(value,0,1)**(1/2.2)*(1-outline)+tint[channel]*outline);
  let index=0;
  for(let j=0; j<tile.height; j++) for(let i=0; i<tile.width; i++) {
    const screenX=(tile.x+i+.5)/width, screenY=(tile.y+j+.5)/height;
    const sx=2*screenX-1, sy=2*screenY-1;
    const vx=p[0]*sx+p[4]*sy+p[8]+p[12];
    const vy=p[1]*sx+p[5]*sy+p[9]+p[13];
    const vz=p[2]*sx+p[6]*sy+p[10]+p[14];
    let dx=m[0]*vx+m[4]*vy+m[8]*vz, dy=m[1]*vx+m[5]*vy+m[9]*vz, dz=m[2]*vx+m[6]*vy+m[10]*vz;
    const l=length(dx,dy,dz);
    dx/=l; dy/=l; dz/=l;
    const b=ex*dx+ey*dy+ez*dz, discriminant=b*b+sphere;
    const hx=light[0]-dx, hy=light[1]-dy, hz=light[2]-dz;
    const halfLength=length(hx,hy,hz);
    let r=.010+.030*screenY, g=.016+.039*screenY, blue=.027+.051*screenY;
    if(discriminant>0){
      const bound=Math.sqrt(discriminant), end=-b+bound;
      let t=Math.max(0,-b-bound);
      for(let step=0; step<220 && t<end; step++){
        const x=ex+dx*t, y=ey+dy*t, z=ez+dz*t;
        const epsilon=Math.max(2e-6,pixelAngle*t*.48);
        const distance=sample(x,y,z);
        if(distance>epsilon){t+=distance*.68;continue;}
        const blend=clamp((trap()-.08)/.77,0,1);
        const mix=blend*blend*(3-2*blend);
        const e=epsilon*2;
        const a=sample(x+e,y-e,z-e), c=sample(x-e,y-e,z+e);
        const d=sample(x-e,y+e,z-e), f=sample(x+e,y+e,z+e);
        let nx=a-c-d+f, ny=-a-c+d+f, nz=-a+c-d+f;
        const normalLength=length(nx,ny,nz);
        if(normalLength>1e-9){nx/=normalLength;ny/=normalLength;nz/=normalLength;}
        else{nx=-dx;ny=-dy;nz=-dz;}
        const diffuse=Math.max(nx*light[0]+ny*light[1]+nz*light[2],0);
        const rim=(1-clamp(-(nx*dx+ny*dy+nz*dz),0,1))**3;
        const occlusion=clamp(1-.011*step,.3,1);
        const lighting=(.33+.15*ny+.78*diffuse)*occlusion;
        const specular=.30*Math.max((nx*hx+ny*hy+nz*hz)/Math.max(halfLength,1e-8),0)**28;
        r=(tintA[0]+mix*(tintB[0]-tintA[0]))*lighting+.21*rim*occlusion+specular;
        g=(tintA[1]+mix*(tintB[1]-tintA[1]))*lighting+.28*rim*occlusion+specular;
        blue=(tintA[2]+mix*(tintB[2]-tintA[2]))*lighting+.38*rim*occlusion+specular;
        break;
      }
    }
    const edge=i===0||j===0||i===tile.width-1||j===tile.height-1 ? .85 : .32;
    output[index++]=put(r,0,edge);
    output[index++]=put(g,1,edge);
    output[index++]=put(blue,2,edge);
    output[index++]=255;
  }
  return output.buffer;
}
