import * as THREE from 'three';

export const CELL_AIR=0,CELL_OBSTACLE=1,CELL_FIRE=2,CELL_SMOKE=3,CELL_WATER=4,CELL_DUST=5;

const FIRE_SPREAD=[{dx:1,dy:0,dz:0,prob:.12},{dx:-1,dy:0,dz:0,prob:.12},{dx:0,dy:1,dz:0,prob:.18},{dx:0,dy:-1,dz:0,prob:.05},{dx:0,dy:0,dz:1,prob:.12},{dx:0,dy:0,dz:-1,prob:.12}];
const FIRE_TO_SMOKE=[{dx:0,dy:1,dz:0,prob:.70},{dx:1,dy:0,dz:0,prob:.15},{dx:-1,dy:0,dz:0,prob:.15},{dx:0,dy:0,dz:1,prob:.15},{dx:0,dy:0,dz:-1,prob:.15}];
const HORIZ_4=[{dx:1,dz:0},{dx:-1,dz:0},{dx:0,dz:1},{dx:0,dz:-1}];
const DIRS_6=[{dx:0,dy:-1,dz:0},{dx:1,dy:0,dz:0},{dx:-1,dy:0,dz:0},{dx:0,dy:0,dz:1},{dx:0,dy:0,dz:-1},{dx:0,dy:1,dz:0}];
const FIRE_BURNOUT=5;
const DUST_EXPLOSION_RADIUS=2;
const DUST_EXPLOSION_THRESHOLD=50;
const DUST_FIRE_CONTACT_MIN=5;
const DUST_CLOUD_RADIUS=3;
const DUST_CLOUD_COUNT=8;
const SUCTION_RADIUS=4;

function _createFireTexture(){const s=64,c=document.createElement('canvas');c.width=s;c.height=s;const x=c.getContext('2d');x.clearRect(0,0,s,s);const g=x.createRadialGradient(s/2,s*.55,0,s/2,s*.4,s*.48);g.addColorStop(0,'rgba(255,200,80,1)');g.addColorStop(.25,'rgba(255,140,20,.95)');g.addColorStop(.5,'rgba(255,102,0,.7)');g.addColorStop(.75,'rgba(204,0,0,.3)');g.addColorStop(1,'rgba(80,0,0,0)');x.fillStyle=g;x.beginPath();x.moveTo(s*.5,s*.02);x.bezierCurveTo(s*.78,s*.25,s*.9,s*.6,s*.65,s*.95);x.lineTo(s*.35,s*.95);x.bezierCurveTo(s*.1,s*.6,s*.22,s*.25,s*.5,s*.02);x.fill();const g2=x.createRadialGradient(s/2,s*.5,0,s/2,s*.5,s*.2);g2.addColorStop(0,'rgba(255,220,150,.6)');g2.addColorStop(1,'rgba(255,120,0,0)');x.fillStyle=g2;x.fillRect(0,0,s,s);const t=new THREE.CanvasTexture(c);t.needsUpdate=true;return t;}
function _createSmokeTexture(){const s=64,c=document.createElement('canvas');c.width=s;c.height=s;const x=c.getContext('2d');const g=x.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);g.addColorStop(0,'rgba(60,60,60,1)');g.addColorStop(.2,'rgba(70,70,75,.85)');g.addColorStop(.5,'rgba(90,90,95,.5)');g.addColorStop(.75,'rgba(110,110,115,.2)');g.addColorStop(1,'rgba(130,130,135,0)');x.fillStyle=g;x.fillRect(0,0,s,s);for(let i=0;i<5;i++){const cx2=s/2+(Math.random()-.5)*s*.4,cy2=s/2+(Math.random()-.5)*s*.4,r=s*.15+Math.random()*s*.12;const g2=x.createRadialGradient(cx2,cy2,0,cx2,cy2,r);g2.addColorStop(0,'rgba(80,80,85,.4)');g2.addColorStop(1,'rgba(100,100,105,0)');x.fillStyle=g2;x.beginPath();x.arc(cx2,cy2,r,0,Math.PI*2);x.fill();}const t=new THREE.CanvasTexture(c);t.needsUpdate=true;return t;}
function _createDustTexture(){const s=64,c=document.createElement('canvas');c.width=s;c.height=s;const x=c.getContext('2d');const g=x.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);g.addColorStop(0,'rgba(245,245,220,1)');g.addColorStop(.3,'rgba(235,230,200,.8)');g.addColorStop(.6,'rgba(220,215,180,.4)');g.addColorStop(1,'rgba(200,195,160,0)');x.fillStyle=g;x.fillRect(0,0,s,s);const t=new THREE.CanvasTexture(c);t.needsUpdate=true;return t;}
function _createDrainFloorTexture(){const s=128,c=document.createElement('canvas');c.width=s;c.height=s;const x=c.getContext('2d');x.fillStyle='#444';x.fillRect(0,0,s,s);x.strokeStyle='#666';x.lineWidth=1.5;for(let r=6;r<s/2;r+=6){x.beginPath();x.arc(s/2,s/2,r,0,Math.PI*2);x.stroke();}x.strokeStyle='#555';x.lineWidth=1;for(let a=0;a<8;a++){const ang=a*Math.PI/4;x.beginPath();x.moveTo(s/2,s/2);x.lineTo(s/2+Math.cos(ang)*s/2,s/2+Math.sin(ang)*s/2);x.stroke();}const g=x.createRadialGradient(s/2,s/2,0,s/2,s/2,s*.12);g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(.7,'rgba(10,10,10,.9)');g.addColorStop(1,'rgba(30,30,30,0)');x.fillStyle=g;x.beginPath();x.arc(s/2,s/2,s*.12,0,Math.PI*2);x.fill();const t=new THREE.CanvasTexture(c);t.needsUpdate=true;return t;}
function _createDrainWallTexture(){const s=128,c=document.createElement('canvas');c.width=s;c.height=s;const x=c.getContext('2d');x.fillStyle='#444';x.fillRect(0,0,s,s);const louverGap=10;for(let y=louverGap;y<s;y+=louverGap){const g=x.createLinearGradient(0,y-4,0,y+4);g.addColorStop(0,'rgba(80,80,80,1)');g.addColorStop(.3,'rgba(100,100,100,1)');g.addColorStop(.5,'rgba(120,120,120,1)');g.addColorStop(.7,'rgba(100,100,100,1)');g.addColorStop(1,'rgba(60,60,60,1)');x.fillStyle=g;x.fillRect(4,y-3,s-8,6);x.fillStyle='rgba(0,0,0,.6)';x.fillRect(4,y+2,s-8,2);}const t=new THREE.CanvasTexture(c);t.needsUpdate=true;return t;}

export class SpatialGrid{
  constructor({gridX=10,gridY=10,gridZ=10,cellSize=1}={}){
    this.gridX=gridX;this.gridY=gridY;this.gridZ=gridZ;this.cellSize=cellSize;
    this.origin=new THREE.Vector3(-(gridX*cellSize)/2,0,-(gridZ*cellSize)/2);
    this.data=new Uint8Array(gridX*gridY*gridZ);
    this._fireAge=new Map();this._ignitionSet=new Set();
    this._waterSources=new Set();
    this._dustSources=new Set();
    this._drains=new Set();
    this._drainTypes=new Map(); // idx→'floor'|'wall'
    this._drainRadius=5;
    this._fireSpeed=3;
    this._waterSpeed=1;
    this._drainSpeed=3;
    this._ventSpeed=3;
    this._wind={x:0.2,z:0};
    this._waterPaused=false;
    this.stepCount=0;this._simRunning=false;this._clipY=gridY;
    this._scene=null;this._boxHelper=null;
    this._wallMesh=null;this._ignitionMesh=null;
    this._fireMesh=null;this._fireMat=null;this._fireGlowMesh=null;this._fireGlowMat=null;
    this._smokeMesh=null;this._smokeMat=null;
    this._waterMesh=null;this._waterMat=null;
    this._waterStreamMesh=null;this._waterStreamMat=null;
    this._drainFloorMesh=null;this._drainWallMesh=null;
    this._waterSurfMesh=null;this._waterSurfMat=null;
    this._dustMesh=null;this._dustMat=null;
    this._shockwave=[];
    this._wallOrigOpacity=0.08;
    this._suctionShrink=new Map(); // idx→shrink factor 0~1
  }
  _idx(x,y,z){return x+y*this.gridX+z*this.gridX*this.gridY;}
  _fromIdx(i){return{ix:i%this.gridX,iy:Math.floor(i/this.gridX)%this.gridY,iz:Math.floor(i/(this.gridX*this.gridY))};}
  _in(x,y,z){return x>=0&&x<this.gridX&&y>=0&&y<this.gridY&&z>=0&&z<this.gridZ;}
  cellToWorld(x,y,z){return new THREE.Vector3(this.origin.x+(x+.5)*this.cellSize,this.origin.y+(y+.5)*this.cellSize,this.origin.z+(z+.5)*this.cellSize);}
  worldToCell(wx,wy,wz){return{ix:Math.floor((wx-this.origin.x)/this.cellSize),iy:Math.floor((wy-this.origin.y)/this.cellSize),iz:Math.floor((wz-this.origin.z)/this.cellSize)};}
  _clamp(ix,iy,iz){return{ix:Math.max(0,Math.min(this.gridX-1,ix)),iy:Math.max(0,Math.min(this.gridY-1,iy)),iz:Math.max(0,Math.min(this.gridZ-1,iz))};}
  get(x,y,z){if(y<0||y>=this.gridY)return CELL_OBSTACLE;if(x<0||x>=this.gridX||z<0||z>=this.gridZ)return-1;return this.data[this._idx(x,y,z)];}
  set(x,y,z,v){if(this._in(x,y,z))this.data[this._idx(x,y,z)]=v;}
  _adjObs(x,y,z){for(const{dx,dy,dz}of FIRE_SPREAD)if(this.get(x+dx,y+dy,z+dz)===CELL_OBSTACLE)return true;return false;}
  // dust가 (ix,iy,iz)에서 (nx,ny,nz)로 이동할 때 1-voxel 벽 통과 방지
  // 대각 이동 시 사이 셀이 모두 OBSTACLE이면 차단
  _dustBlocked(ix,iy,iz,nx,ny,nz){
    const ddx=nx-ix,ddy=ny-iy,ddz=nz-iz;
    // 축 1개만 이동이면 목적지만 체크
    const axes=(ddx!==0?1:0)+(ddy!==0?1:0)+(ddz!==0?1:0);
    if(axes<=1)return false;
    // 2축 이상 대각 이동: 각 축 단독 경로가 모두 막혀있으면 차단
    if(ddx!==0&&this.get(ix+ddx,iy,iz)===CELL_OBSTACLE&&
       ddy!==0&&this.get(ix,iy+ddy,iz)===CELL_OBSTACLE)return true;
    if(ddx!==0&&this.get(ix+ddx,iy,iz)===CELL_OBSTACLE&&
       ddz!==0&&this.get(ix,iy,iz+ddz)===CELL_OBSTACLE)return true;
    if(ddy!==0&&this.get(ix,iy+ddy,iz)===CELL_OBSTACLE&&
       ddz!==0&&this.get(ix,iy,iz+ddz)===CELL_OBSTACLE)return true;
    return false;
  }

  _buildStreamSet(){
    const s=new Set();
    for(const si of this._waterSources){
      const{ix,iy,iz}=this._fromIdx(si);s.add(si);
      for(let y=iy-1;y>=0;y--){if(this.get(ix,y,iz)===CELL_WATER)s.add(this._idx(ix,y,iz));else break;}
    }
    return s;
  }

  markOccupancy(model){
    const t0=performance.now();model.updateMatrixWorld(true);
    const tris=[];
    model.traverse(ch=>{
      if(!ch.isMesh||ch.userData.isOutline||ch.userData.isDebug)return;
      const g=ch.geometry;if(!g||!g.attributes||!g.attributes.position)return;
      const p=g.attributes.position,idx=g.index,mw=ch.matrixWorld;
      const tc=idx?idx.count/3:p.count/3;
      for(let t=0;t<tc;t++){
        const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
        if(idx){a.fromBufferAttribute(p,idx.getX(t*3));b.fromBufferAttribute(p,idx.getX(t*3+1));c.fromBufferAttribute(p,idx.getX(t*3+2));}
        else{a.fromBufferAttribute(p,t*3);b.fromBufferAttribute(p,t*3+1);c.fromBufferAttribute(p,t*3+2);}
        a.applyMatrix4(mw);b.applyMatrix4(mw);c.applyMatrix4(mw);
        tris.push({tri:new THREE.Triangle(a,b,c),box:new THREE.Box3().setFromPoints([a,b,c])});
      }
    });
    if(!tris.length)return 0;
    const cs=this.cellSize,th=cs*0.45,_t=new THREE.Vector3();let count=0;
    for(const{tri,box}of tris){
      const ex=box.clone().expandByScalar(th);
      const x0=Math.max(0,Math.floor((ex.min.x-this.origin.x)/cs)),y0=Math.max(0,Math.floor((ex.min.y-this.origin.y)/cs)),z0=Math.max(0,Math.floor((ex.min.z-this.origin.z)/cs));
      const x1=Math.min(this.gridX-1,Math.floor((ex.max.x-this.origin.x)/cs)),y1=Math.min(this.gridY-1,Math.floor((ex.max.y-this.origin.y)/cs)),z1=Math.min(this.gridZ-1,Math.floor((ex.max.z-this.origin.z)/cs));
      for(let iz=z0;iz<=z1;iz++)for(let iy=y0;iy<=y1;iy++)for(let ix=x0;ix<=x1;ix++){
        if(this.get(ix,iy,iz)!==CELL_AIR)continue;
        const ctr=this.cellToWorld(ix,iy,iz);tri.closestPointToPoint(ctr,_t);
        if(ctr.distanceTo(_t)<th){this.set(ix,iy,iz,CELL_OBSTACLE);count++;}
      }
    }
    console.log(`[Grid] ${count}개 obstacle (${(performance.now()-t0).toFixed(0)}ms)`);return count;
  }

  ignite(wp){let{ix,iy,iz}=this.worldToCell(wp.x,wp.y,wp.z);if(!this._in(ix,iy,iz)){const c=this._clamp(ix,iy,iz);ix=c.ix;iy=c.iy;iz=c.iz;}if(this.get(ix,iy,iz)!==CELL_AIR)return false;this.set(ix,iy,iz,CELL_FIRE);this._ignitionSet.add(this._idx(ix,iy,iz));this._updateSimRender();return true;}

  placeWater(wp){
    let{ix,iy,iz}=this.worldToCell(wp.x,wp.y,wp.z);
    if(!this._in(ix,iy,iz)){const c=this._clamp(ix,iy,iz);ix=c.ix;iy=c.iy;iz=c.iz;}
    const idx=this._idx(ix,iy,iz);
    const v=this.data[idx];
    if(v===CELL_FIRE)this._fireAge.delete(idx);
    if(v===CELL_OBSTACLE){
      this.data[idx]=CELL_WATER;this._waterSources.add(idx);this._rebuildWallMesh();
    }else{
      this.data[idx]=CELL_WATER;this._waterSources.add(idx);
    }
    this._updateSimRender();return true;
  }

  // ── Dust 발원지 배치: 1셀을 발원지로 등록, 시뮬 중 확산 ──
  placeDust(wp){
    let{ix,iy,iz}=this.worldToCell(wp.x,wp.y,wp.z);
    if(!this._in(ix,iy,iz)){const c=this._clamp(ix,iy,iz);ix=c.ix;iy=c.iy;iz=c.iz;}
    const idx=this._idx(ix,iy,iz);
    const v=this.data[idx];
    if(v===CELL_OBSTACLE)return false;
    if(v===CELL_FIRE){this._fireAge.delete(idx);this._ignitionSet.delete(idx);}
    this.data[idx]=CELL_DUST;
    this._dustSources.add(idx);
    this._updateSimRender();return true;
  }

  eraseAt(wp){let{ix,iy,iz}=this.worldToCell(wp.x,wp.y,wp.z);if(!this._in(ix,iy,iz)){const c=this._clamp(ix,iy,iz);ix=c.ix;iy=c.iy;iz=c.iz;}const i=this._idx(ix,iy,iz);if(this.data[i]===CELL_AIR)return false;this.data[i]=CELL_AIR;this._fireAge.delete(i);this._ignitionSet.delete(i);this._waterSources.delete(i);this._dustSources.delete(i);this._updateSimRender();return true;}
  eraseWallAt(wp){let{ix,iy,iz}=this.worldToCell(wp.x,wp.y,wp.z);if(!this._in(ix,iy,iz)){const c=this._clamp(ix,iy,iz);ix=c.ix;iy=c.iy;iz=c.iz;}if(this.data[this._idx(ix,iy,iz)]!==CELL_OBSTACLE)return false;this.data[this._idx(ix,iy,iz)]=CELL_AIR;this._rebuildWallMesh();this._updateSimRender();return true;}

  // ── Drain(바닥 배수구) 배치: 강제 floor 타입 ──
  placeDrain(wp){
    let{ix,iy,iz}=this.worldToCell(wp.x,wp.y,wp.z);
    if(!this._in(ix,iy,iz)){const c=this._clamp(ix,iy,iz);ix=c.ix;iy=c.iy;iz=c.iz;}
    const idx=this._idx(ix,iy,iz);
    this._drains.add(idx);
    this._drainTypes.set(idx,'floor');
    this._updateSimRender();return true;
  }

  // ── Vent(벽면 환기구) 배치: 강제 wall 타입 ──
  placeVent(wp){
    let{ix,iy,iz}=this.worldToCell(wp.x,wp.y,wp.z);
    if(!this._in(ix,iy,iz)){const c=this._clamp(ix,iy,iz);ix=c.ix;iy=c.iy;iz=c.iz;}
    const idx=this._idx(ix,iy,iz);
    this._drains.add(idx);
    this._drainTypes.set(idx,'wall');
    this._updateSimRender();return true;
  }

  // ── 배수구/환기구 개별 삭제 ──
  eraseDrainAt(wp){
    let{ix,iy,iz}=this.worldToCell(wp.x,wp.y,wp.z);
    if(!this._in(ix,iy,iz)){const c=this._clamp(ix,iy,iz);ix=c.ix;iy=c.iy;iz=c.iz;}
    // 클릭 지점 주변 2칸 내에서 가장 가까운 drain 찾기
    let best=-1,bestDist=Infinity;
    for(const di of this._drains){
      const d=this._fromIdx(di);
      const dist=Math.abs(d.ix-ix)+Math.abs(d.iy-iy)+Math.abs(d.iz-iz);
      if(dist<bestDist){bestDist=dist;best=di;}
    }
    if(best>=0&&bestDist<=2){
      this._drains.delete(best);this._drainTypes.delete(best);
      this._updateSimRender();return true;
    }
    return false;
  }

  startSim(){this._simRunning=true;}
  stopSim(){this._simRunning=false;}
  toggleWaterPause(){this._waterPaused=!this._waterPaused;return this._waterPaused;}
  setClipY(ratio){this._clipY=Math.max(1,Math.round(this.gridY*ratio));this._updateSimRender();this._rebuildWallMesh();}

  _rebuildWallMesh(){
    if(!this._scene||!this._wallMesh)return;
    const cs=this.cellSize,tmp=new THREE.Matrix4(),q=new THREE.Quaternion(),ws=new THREE.Vector3(cs,cs,cs);
    const clipY=this._clipY||this.gridY;
    const o=[];for(let iz=0;iz<this.gridZ;iz++)for(let iy=0;iy<clipY&&iy<this.gridY;iy++)for(let ix=0;ix<this.gridX;ix++)if(this.get(ix,iy,iz)===CELL_OBSTACLE)o.push(this.cellToWorld(ix,iy,iz));
    for(let i=0;i<o.length;i++){tmp.compose(o[i],q,ws);this._wallMesh.setMatrixAt(i,tmp);}
    this._wallMesh.count=o.length;this._wallMesh.instanceMatrix.needsUpdate=true;
  }

  _checkExplosion(){
    const R=DUST_EXPLOSION_RADIUS,TH=DUST_EXPLOSION_THRESHOLD;
    let totalExploded=0;
    // 불과 직접 접촉하는 dust 셀 수 세기
    let fireContactCount=0;
    const dustNearFire=[];
    for(let i=0;i<this.data.length;i++){
      if(this.data[i]!==CELL_DUST)continue;
      const{ix,iy,iz}=this._fromIdx(i);
      let nearFire=false;
      for(const{dx,dy,dz}of DIRS_6){if(this.get(ix+dx,iy+dy,iz+dz)===CELL_FIRE){nearFire=true;break;}}
      if(nearFire){dustNearFire.push({ix,iy,iz,fi:i});fireContactCount++;}
    }
    // 불과 접촉하는 dust가 최소 DUST_FIRE_CONTACT_MIN개 이상이어야 폭발 가능
    if(fireContactCount<DUST_FIRE_CONTACT_MIN)return 0;
    const exploded=new Set();
    for(const{ix,iy,iz}of dustNearFire){
      if(exploded.has(this._idx(ix,iy,iz)))continue;
      let dustCount=0;const dustCells=[];
      for(let dz=-R;dz<=R;dz++)for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){
        const nx=ix+dx,ny=iy+dy,nz=iz+dz;
        if(!this._in(nx,ny,nz))continue;
        if(this.data[this._idx(nx,ny,nz)]===CELL_DUST){dustCount++;dustCells.push({ix:nx,iy:ny,iz:nz});}
      }
      if(dustCount<TH)continue;
      console.log(`[Explosion] 분진 폭발! (${ix},${iy},${iz}) 가루 ${dustCount}개`);
      for(const dc of dustCells){
        const di=this._idx(dc.ix,dc.iy,dc.iz);exploded.add(di);
        this.data[di]=Math.random()<0.6?CELL_FIRE:CELL_SMOKE;
        if(this.data[di]===CELL_FIRE)this._fireAge.set(di,0);totalExploded++;
      }
      for(let dz=-R;dz<=R;dz++)for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){
        const nx=ix+dx,ny=iy+dy,nz=iz+dz;if(!this._in(nx,ny,nz))continue;
        const ni=this._idx(nx,ny,nz);
        if(this.data[ni]===CELL_AIR){this.data[ni]=Math.random()<0.4?CELL_FIRE:CELL_SMOKE;if(this.data[ni]===CELL_FIRE)this._fireAge.set(ni,0);}
      }
      for(let dz=-R-1;dz<=R+1;dz++)for(let dy=-R-1;dy<=R+1;dy++)for(let dx=-R-1;dx<=R+1;dx++){
        const nx=ix+dx,ny=iy+dy,nz=iz+dz;if(!this._in(nx,ny,nz))continue;
        if(this.data[this._idx(nx,ny,nz)]===CELL_OBSTACLE)this._shockwave.push({idx:this._idx(nx,ny,nz),timer:1.0});
      }
    }
    return totalExploded;
  }

  // ══════════════════════════════════════════════════
  // 흡입 기류: 배수구 주변 입자를 중심 방향으로 끌어당김
  // ══════════════════════════════════════════════════
  _stepSuction(){
    if(this._drains.size===0)return 0;
    let sucked=0;
    for(const di of this._drains){
      const type=this._drainTypes.get(di)||'floor';
      const speed=type==='wall'?this._ventSpeed:this._drainSpeed;
      if(speed===0)continue;
      const speedMul=speed/3;// 기본값3=1.0배
      // 범위: 기본4 + 속도에 따라 확장 (매우빠름=10 → 반경 12)
      const R=Math.round(SUCTION_RADIUS+speed);
      const{ix:dx,iy:dy,iz:dz}=this._fromIdx(di);
      // 배수구 자체 위치: 즉시 삭제 (발원지 보호)
      const cv=this.data[di];
      if(cv===CELL_WATER||cv===CELL_SMOKE||cv===CELL_DUST){
        if(!this._waterSources.has(di)&&!this._dustSources.has(di)){
          this.data[di]=CELL_AIR;sucked++;
        }
      }
      // 반경 내 입자를 배수구 방향으로 이동
      for(let rz=-R;rz<=R;rz++)for(let ry=-R;ry<=R;ry++)for(let rx=-R;rx<=R;rx++){
        const nx=dx+rx,ny=dy+ry,nz=dz+rz;
        if(!this._in(nx,ny,nz))continue;
        const ni=this._idx(nx,ny,nz);
        const v=this.data[ni];
        if(v!==CELL_WATER&&v!==CELL_SMOKE&&v!==CELL_DUST)continue;
        if(this._waterSources.has(ni)||this._dustSources.has(ni))continue;
        const dist=Math.abs(rx)+Math.abs(ry)+Math.abs(rz);
        if(dist===0)continue;
        // 흡입 확률: speedMul로 세기 조절
        const prob=(0.6*speedMul)/(dist);
        if(Math.random()>=prob)continue;
        // 배수구 방향으로 1칸씩 이동 시도
        const sx=rx>0?-1:rx<0?1:0,sy=ry>0?-1:ry<0?1:0,sz=rz>0?-1:rz<0?1:0;
        // 시도 순서: 전체방향 → Y만 → XZ만 → X만 → Z만
        const tries=[
          {x:sx,y:sy,z:sz},
          {x:0,y:sy,z:0},
          {x:sx,y:0,z:sz},
          {x:sx,y:0,z:0},
          {x:0,y:0,z:sz},
        ];
        for(const t of tries){
          if(t.x===0&&t.y===0&&t.z===0)continue;
          const mx2=nx+t.x,my2=ny+t.y,mz2=nz+t.z;
          if(!this._in(mx2,my2,mz2))continue;
          const mi=this._idx(mx2,my2,mz2);
          if(this.data[mi]!==CELL_AIR)continue;
          if(v===CELL_DUST&&this._dustBlocked(nx,ny,nz,mx2,my2,mz2))continue;
          this.data[mi]=v;this.data[ni]=CELL_AIR;
          if(v===CELL_WATER&&this._waterSources.has(ni)){this._waterSources.delete(ni);this._waterSources.add(mi);}
          if(dist<=3)this._suctionShrink.set(mi,Math.max(0.3,dist/R));
          sucked++;break;
        }
      }
    }
    return sucked;
  }

  stepSimulation(){
    this.stepCount++;
    const N=this.data.length,fire=[],smoke=[];
    for(let i=0;i<N;i++){const c=this._fromIdx(i);if(this.data[i]===CELL_FIRE)fire.push({...c,fi:i});if(this.data[i]===CELL_SMOKE)smoke.push(c);}
    const pend=[];
    for(const si of this._ignitionSet){if(this.data[si]===CELL_AIR){this.data[si]=CELL_FIRE;fire.push({...this._fromIdx(si),fi:si});}}
    const fMul=this._fireSpeed/3;
    for(const{ix,iy,iz,fi}of fire){
      if(this._ignitionSet.has(fi)){
        for(const{dx,dy,dz,prob}of FIRE_SPREAD){const nx=ix+dx,ny=iy+dy,nz=iz+dz;if(this.get(nx,ny,nz)!==CELL_AIR||Math.random()>=prob*fMul)continue;if(this._adjObs(nx,ny,nz))pend.push({ix:nx,iy:ny,iz:nz,t:CELL_FIRE});}
        for(const{dx,dy,dz,prob}of FIRE_TO_SMOKE){const nx=ix+dx,ny=iy+dy,nz=iz+dz;if(this.get(nx,ny,nz)!==CELL_AIR||Math.random()>=prob*fMul)continue;if(!this._adjObs(nx,ny,nz))pend.push({ix:nx,iy:ny,iz:nz,t:CELL_SMOKE});}
        continue;
      }
      const age=(this._fireAge.get(fi)||0)+1;this._fireAge.set(fi,age);
      if(age>=FIRE_BURNOUT&&Math.random()<0.08+(age-FIRE_BURNOUT)*0.04){this.data[fi]=CELL_SMOKE;this._fireAge.delete(fi);continue;}
      for(const{dx,dy,dz,prob}of FIRE_SPREAD){const nx=ix+dx,ny=iy+dy,nz=iz+dz;if(this.get(nx,ny,nz)!==CELL_AIR||Math.random()>=prob*fMul)continue;if(this._adjObs(nx,ny,nz))pend.push({ix:nx,iy:ny,iz:nz,t:CELL_FIRE});}
      for(const{dx,dy,dz,prob}of FIRE_TO_SMOKE){const nx=ix+dx,ny=iy+dy,nz=iz+dz;if(this.get(nx,ny,nz)!==CELL_AIR||Math.random()>=prob*fMul)continue;if(!this._adjObs(nx,ny,nz))pend.push({ix:nx,iy:ny,iz:nz,t:CELL_SMOKE});}
    }
    const wx=Math.round(this._wind.x),wz=Math.round(this._wind.z);
    for(const{ix,iy,iz}of smoke){
      if(this.get(ix,iy,iz)!==CELL_SMOKE)continue;
      if(this.get(ix,iy+1,iz)===CELL_AIR){this.set(ix,iy,iz,CELL_AIR);this.set(ix,iy+1,iz,CELL_SMOKE);continue;}
      let mv=false;
      if((wx!==0||wz!==0)&&Math.random()<0.5){
        const wnx=ix+(wx>0?1:wx<0?-1:0),wnz=iz+(wz>0?1:wz<0?-1:0);
        if(this._in(wnx,iy+1,wnz)&&this.get(wnx,iy+1,wnz)===CELL_AIR){this.set(ix,iy,iz,CELL_AIR);this.set(wnx,iy+1,wnz,CELL_SMOKE);mv=true;}
        else if(this._in(wnx,iy,wnz)&&this.get(wnx,iy,wnz)===CELL_AIR){this.set(ix,iy,iz,CELL_AIR);this.set(wnx,iy,wnz,CELL_SMOKE);mv=true;}
      }
      if(!mv){const sh=[...HORIZ_4].sort(()=>Math.random()-.5);for(const{dx,dz}of sh){if(this.get(ix+dx,iy,iz+dz)===CELL_AIR&&Math.random()<.25){this.set(ix+dx,iy,iz+dz,CELL_SMOKE);mv=true;break;}}}
      if(!mv&&this.get(ix,iy-1,iz)===CELL_AIR&&Math.random()<.05)this.set(ix,iy-1,iz,CELL_SMOKE);
    }
    let nF=0,nS=0;
    for(const{ix,iy,iz,t}of pend){if(this.get(ix,iy,iz)!==CELL_AIR)continue;this.set(ix,iy,iz,t);if(t===CELL_FIRE){this._fireAge.set(this._idx(ix,iy,iz),0);nF++;}else nS++;}
    const nW=this._stepWater();
    const nD=this._stepDust();
    const exploded=this._checkExplosion();

    // ── 흡입 기류 (배수구) ──
    this._suctionShrink.clear();
    const suctioned=this._stepSuction();

    // ── 물↔불 → 수증기 ──
    let extinguished=0;
    for(let i=0;i<this.data.length;i++){
      if(this.data[i]!==CELL_WATER)continue;
      const{ix,iy,iz}=this._fromIdx(i);
      for(const{dx,dy,dz}of DIRS_6){
        const nx=ix+dx,ny=iy+dy,nz=iz+dz;
        if(!this._in(nx,ny,nz))continue;const ni=this._idx(nx,ny,nz);
        if(this.data[ni]===CELL_FIRE){
          this.data[ni]=CELL_SMOKE;this._fireAge.delete(ni);this._ignitionSet.delete(ni);extinguished++;
          for(const d2 of DIRS_6){const sx=nx+d2.dx,sy=ny+d2.dy,sz=nz+d2.dz;
            if(this._in(sx,sy,sz)&&this.data[this._idx(sx,sy,sz)]===CELL_AIR&&Math.random()<0.4)this.data[this._idx(sx,sy,sz)]=CELL_SMOKE;}
        }
      }
    }
    // ── 물↔가루 상쇄: 물 인접 가루 소멸 ──
    for(let i=0;i<this.data.length;i++){
      if(this.data[i]!==CELL_DUST)continue;
      const{ix,iy,iz}=this._fromIdx(i);
      for(const{dx,dy,dz}of DIRS_6){
        if(this.get(ix+dx,iy+dy,iz+dz)===CELL_WATER){this.data[i]=CELL_AIR;break;}
      }
    }
    // ── 연기 소멸 ──
    for(let i=0;i<this.data.length;i++){
      if(this.data[i]!==CELL_SMOKE)continue;
      const{ix,iy,iz}=this._fromIdx(i);
      let nearFire=false;for(const{dx,dy,dz}of DIRS_6){if(this.get(ix+dx,iy+dy,iz+dz)===CELL_FIRE){nearFire=true;break;}}
      if(!nearFire&&Math.random()<0.15)this.data[i]=CELL_AIR;
    }

    // ── 기존 배수구 물 삭제 (전체 수위 낮춤) ──
    let drained=0;
    if(this._drains.size>0&&this._drainSpeed>0){
      const allWater=[];
      for(let i=0;i<this.data.length;i++){
        if(this.data[i]===CELL_WATER&&!this._waterSources.has(i)){const{iy}=this._fromIdx(i);allWater.push({ni:i,iy});}
      }
      allWater.sort((a,b)=>b.iy-a.iy);
      const total=this._drains.size*this._drainSpeed;
      for(let d=0;d<Math.min(total,allWater.length);d++){
        const{ni}=allWater[d];if(this.data[ni]===CELL_WATER){this.data[ni]=CELL_AIR;drained++;}
      }
    }

    this._updateSimRender();
    return{step:this.stepCount,newFires:nF,newSmoke:nS,newWater:nW,newDust:nD,totalFire:fire.length,extinguished,drained,exploded,suctioned};
  }

  resetSimulation(){
    for(let i=0;i<this.data.length;i++)if(this.data[i]>=CELL_FIRE)this.data[i]=CELL_AIR;
    this._fireAge.clear();this._ignitionSet.clear();this._waterSources.clear();this._dustSources.clear();
    this._drains.clear();this._drainTypes.clear();this._suctionShrink.clear();
    this._shockwave.length=0;
    this.stepCount=0;this._simRunning=false;this._updateSimRender();
  }

  _stepDust(){
    let moved=0;

    // ── 패스0: 발원지 보충 ──
    for(const si of this._dustSources){
      if(this.data[si]!==CELL_DUST)this.data[si]=CELL_DUST;
    }

    // ── 패스1: 확산 — OBSTACLE 범위 내에서만 가스처럼 채움 ──
    const dust=[];
    for(let i=0;i<this.data.length;i++){if(this.data[i]===CELL_DUST)dust.push({...this._fromIdx(i),fi:i});}
    if(dust.length===0)return 0;

    // OBSTACLE 최대 높이 산출 → 먼지가 건물 옥상을 넘지 않음
    let obsMaxY=0;
    for(let i=0;i<this.data.length;i++){if(this.data[i]===CELL_OBSTACLE){const{iy}=this._fromIdx(i);if(iy>obsMaxY)obsMaxY=iy;}}

    // 발원지당 최대 확산량 제한 (500셀)
    const maxPerSource=500;
    const totalMax=this._dustSources.size*maxPerSource;
    if(dust.length>=totalMax)return 0;// 상한 도달 → 확산 중지

    // 확산 예산: 스텝당 1~3칸 (천천히)
    const spreadBudget=Math.max(1,Math.min(3,Math.ceil(dust.length*0.03)));
    let spread=0;

    for(let k=dust.length-1;k>0;k--){const r=Math.random()*(k+1)|0;[dust[k],dust[r]]=[dust[r],dust[k]];}

    for(const{ix,iy,iz,fi}of dust){
      if(spread>=spreadBudget)break;
      if(this.data[fi]!==CELL_DUST)continue;
      const dirs=[...DIRS_6].sort(()=>Math.random()-.5);
      for(const{dx,dy,dz}of dirs){
        const nx=ix+dx,ny=iy+dy,nz=iz+dz;
        if(!this._in(nx,ny,nz))continue;
        // 높이 제한: OBSTACLE 최상단을 넘지 않음
        if(ny>obsMaxY)continue;
        const nv=this.get(nx,ny,nz);
        if(nv!==CELL_AIR)continue;
        if(this._dustBlocked(ix,iy,iz,nx,ny,nz))continue;
        this.set(nx,ny,nz,CELL_DUST);spread++;moved++;break;
      }
    }

    // ── 패스2: 물 접촉 소멸 + 경계 소멸 ──
    for(let i=0;i<this.data.length;i++){
      if(this.data[i]!==CELL_DUST)continue;
      if(this._dustSources.has(i))continue;// 발원지는 보호
      const{ix,iy,iz}=this._fromIdx(i);
      // 그리드 경계 소멸
      if(ix<=0||ix>=this.gridX-1||iz<=0||iz>=this.gridZ-1||iy>=this.gridY-1){
        if(Math.random()<0.4){this.data[i]=CELL_AIR;moved++;continue;}
      }
      // 물 접촉 소멸
      for(const{dx,dy,dz}of DIRS_6){
        if(this.get(ix+dx,iy+dy,iz+dz)===CELL_WATER){this.data[i]=CELL_AIR;moved++;break;}
      }
    }

    return moved;
  }

  _stepWater(){
    if(this._waterSources.size===0)return 0;
    if(!this._waterPaused){for(const si of this._waterSources){if(this.data[si]!==CELL_WATER){if(this.data[si]===CELL_FIRE)this._fireAge.delete(si);this.data[si]=CELL_WATER;}}}
    let emitted=0;
    if(!this._waterPaused) for(const si of this._waterSources){
      const{ix,iy,iz}=this._fromIdx(si);const below=this.get(ix,iy-1,iz);
      if(below===CELL_AIR){this.set(ix,iy-1,iz,CELL_WATER);emitted++;continue;}
      if(below===CELL_OBSTACLE){
        let isFloating=false;for(let y=iy-2;y>=0;y--){const c=this.get(ix,y,iz);if(c===CELL_AIR){isFloating=true;break;}if(c!==CELL_OBSTACLE&&c!==CELL_WATER)break;}
        if(isFloating){for(const{dx,dz}of HORIZ_4){const nx=ix+dx,nz=iz+dz;if(!this._in(nx,iy,nz))continue;if(this.get(nx,iy,nz)===CELL_AIR){this.set(nx,iy,nz,CELL_WATER);emitted++;}}}
        else{let allBlocked=true;for(const{dx,dz}of HORIZ_4){const nx=ix+dx,nz=iz+dz;if(this._in(nx,iy,nz)&&this.get(nx,iy,nz)===CELL_AIR){allBlocked=false;break;}}if(allBlocked&&iy+1<this.gridY&&this.get(ix,iy+1,iz)===CELL_AIR){this.set(ix,iy+1,iz,CELL_WATER);emitted++;}}
      }
    }
    let moved=0;
    for(let iy=1;iy<this.gridY;iy++)for(let iz=0;iz<this.gridZ;iz++)for(let ix=0;ix<this.gridX;ix++){
      if(this.get(ix,iy,iz)!==CELL_WATER)continue;if(this._waterSources.has(this._idx(ix,iy,iz)))continue;
      if(this.get(ix,iy-1,iz)===CELL_AIR){let ty=iy-1;while(ty>0&&this.get(ix,ty-1,iz)===CELL_AIR)ty--;this.set(ix,iy,iz,CELL_AIR);this.set(ix,ty,iz,CELL_WATER);moved++;}
    }
    let placed=0;const globalPlaced=new Set();
    for(const si of this._waterSources){
      const visited=new Set([si]),queue=[si];
      while(queue.length>0){const ci2=queue.shift();const{ix:cx,iy:cy,iz:cz}=this._fromIdx(ci2);for(const{dx,dy,dz}of DIRS_6){const nx=cx+dx,ny=cy+dy,nz=cz+dz;if(!this._in(nx,ny,nz))continue;const ni=this._idx(nx,ny,nz);if(visited.has(ni))continue;visited.add(ni);if(this.data[ni]===CELL_WATER)queue.push(ni);}}
      const cands=[];
      for(const wi of visited){if(this.data[wi]!==CELL_WATER)continue;const{ix,iy,iz}=this._fromIdx(wi);const below=this.get(ix,iy-1,iz);if(below!==CELL_OBSTACLE&&below!==CELL_WATER)continue;for(const{dx,dz}of HORIZ_4){const nx=ix+dx,nz=iz+dz;if(!this._in(nx,iy,nz))continue;const nk=`${nx},${iy},${nz}`;if(globalPlaced.has(nk))continue;if(this.get(nx,iy,nz)===CELL_AIR)cands.push({ix:nx,iy,iz:nz,nk});}}
      if(cands.length===0)continue;
      cands.sort((a,b)=>a.iy-b.iy);let ci=0;while(ci<cands.length){let cj=ci;while(cj<cands.length&&cands[cj].iy===cands[ci].iy)cj++;for(let k=cj-1;k>ci;k--){const r=ci+(Math.random()*(k-ci+1)|0);[cands[k],cands[r]]=[cands[r],cands[k]];}ci=cj;}
      let srcPlaced=0;for(const c of cands){if(srcPlaced>=this._waterSpeed)break;if(globalPlaced.has(c.nk))continue;if(this.get(c.ix,c.iy,c.iz)!==CELL_AIR)continue;this.set(c.ix,c.iy,c.iz,CELL_WATER);globalPlaced.add(c.nk);placed++;srcPlaced++;}
    }
    // 패스4: 침수 상승 — 수평확산이 0이었을 때만 (한 칸씩 차오르기)
    let risen=0;
    if(!this._waterPaused&&placed===0) for(const si of this._waterSources){
      const visited=new Set([si]),queue=[si];
      while(queue.length>0){const ci2=queue.shift();const{ix:cx,iy:cy,iz:cz}=this._fromIdx(ci2);for(const{dx,dy,dz}of DIRS_6){const nx=cx+dx,ny=cy+dy,nz=cz+dz;if(!this._in(nx,ny,nz))continue;const ni=this._idx(nx,ny,nz);if(visited.has(ni))continue;visited.add(ni);if(this.data[ni]===CELL_WATER)queue.push(ni);}}
      const surfCands=[];for(const wi of visited){if(this.data[wi]!==CELL_WATER)continue;const{ix,iy,iz}=this._fromIdx(wi);if(iy+1<this.gridY&&this.get(ix,iy+1,iz)===CELL_AIR)surfCands.push({ix,iy:iy+1,iz});}
      if(surfCands.length===0)continue;surfCands.sort((a,b)=>a.iy-b.iy);const targetY=surfCands[0].iy;let srcRisen=0;
      for(const c of surfCands){if(c.iy!==targetY)break;if(srcRisen>=this._waterSpeed)break;if(this.get(c.ix,c.iy,c.iz)!==CELL_AIR)continue;this.set(c.ix,c.iy,c.iz,CELL_WATER);risen++;srcRisen++;}
    }
    for(let iy=1;iy<this.gridY;iy++)for(let iz=0;iz<this.gridZ;iz++)for(let ix=0;ix<this.gridX;ix++){
      if(this.get(ix,iy,iz)!==CELL_WATER)continue;if(this._waterSources.has(this._idx(ix,iy,iz)))continue;
      if(this.get(ix,iy-1,iz)===CELL_AIR){let ty=iy-1;while(ty>0&&this.get(ix,ty-1,iz)===CELL_AIR)ty--;this.set(ix,iy,iz,CELL_AIR);this.set(ix,ty,iz,CELL_WATER);}
    }
    return emitted+moved+placed+risen;
  }

  tick(t){
    if(this._fireMat){this._fireMat.opacity=.7+Math.sin(t*8)*.15+Math.sin(t*17)*.1;this._fireMat.emissiveIntensity=2.5+Math.sin(t*10)*.8;}
    if(this._fireGlowMat){this._fireGlowMat.opacity=.2+Math.sin(t*6)*.08;this._fireGlowMat.emissiveIntensity=1.2+Math.sin(t*7)*.5;}
    if(this._ignitionMesh&&this._ignitionMesh.material){this._ignitionMesh.material.opacity=.7+Math.sin(t*12)*.2;this._ignitionMesh.material.emissiveIntensity=1.8+Math.sin(t*15)*.6;}
    if(this._smokeMat)this._smokeMat.opacity=.17+Math.sin(t*.8)*.03;
    if(this._waterSurfMat)this._waterSurfMat.opacity=.32+Math.sin(t*2)*.05;
    if(this._dustMat)this._dustMat.opacity=.22+Math.sin(t*.5)*.04;
    if(this._shockwave.length>0&&this._wallMesh){
      const dt=0.016;for(let i=this._shockwave.length-1;i>=0;i--){this._shockwave[i].timer-=dt*2;if(this._shockwave[i].timer<=0)this._shockwave.splice(i,1);}
      this._wallMesh.material.opacity=this._shockwave.length>0?0.35:this._wallOrigOpacity;
    }
    if(this._simRunning&&this._waterMesh&&this._waterSources.size>0){
      let changed=false;
      if(!this._waterPaused){for(const si of this._waterSources){if(this.data[si]!==CELL_WATER){this.data[si]=CELL_WATER;changed=true;}}}
      for(let iy=1;iy<this.gridY;iy++)for(let iz=0;iz<this.gridZ;iz++)for(let ix=0;ix<this.gridX;ix++){
        if(this.get(ix,iy,iz)!==CELL_WATER)continue;if(this._waterSources.has(this._idx(ix,iy,iz)))continue;
        if(this.get(ix,iy-1,iz)===CELL_AIR){this.set(ix,iy,iz,CELL_AIR);this.set(ix,iy-1,iz,CELL_WATER);changed=true;}
      }
      if(changed)this._updateSimRender();
    }
  }

  toggleFire(v){if(this._fireMesh)this._fireMesh.visible=v;if(this._fireGlowMesh)this._fireGlowMesh.visible=v;if(this._ignitionMesh)this._ignitionMesh.visible=v;}
  toggleSmoke(v){if(this._smokeMesh)this._smokeMesh.visible=v;}
  toggleWater(v){if(this._waterMesh)this._waterMesh.visible=v;if(this._waterStreamMesh)this._waterStreamMesh.visible=v;if(this._waterSurfMesh)this._waterSurfMesh.visible=v;}
  toggleWall(v){if(this._wallMesh)this._wallMesh.visible=v;}
  toggleBoundary(v){if(this._boxHelper)this._boxHelper.visible=v;}
  toggleDust(v){if(this._dustMesh)this._dustMesh.visible=v;}

  renderToScene(scene){
    this.removeFromScene();this._scene=scene;
    const cs=this.cellSize,mx=this.gridX*this.gridY*this.gridZ;
    const geo=new THREE.BoxGeometry(1,1,1);
    const tmp=new THREE.Matrix4(),q=new THREE.Quaternion();

    const oPos=[];
    for(let iz=0;iz<this.gridZ;iz++)for(let iy=0;iy<this.gridY;iy++)for(let ix=0;ix<this.gridX;ix++)
      if(this.get(ix,iy,iz)===CELL_OBSTACLE)oPos.push(this.cellToWorld(ix,iy,iz));
    this._wallMesh=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({color:0xee5544,transparent:true,opacity:.08,depthWrite:false,side:THREE.DoubleSide}),Math.max(1,oPos.length));
    this._wallMesh.frustumCulled=false;
    const ws=new THREE.Vector3(cs,cs,cs);
    for(let i=0;i<oPos.length;i++){tmp.compose(oPos[i],q,ws);this._wallMesh.setMatrixAt(i,tmp);}
    this._wallMesh.count=oPos.length;this._wallMesh.instanceMatrix.needsUpdate=true;scene.add(this._wallMesh);

    // PBR Fire — emissive 발광
    this._ignitionMesh=new THREE.InstancedMesh(geo,new THREE.MeshPhysicalMaterial({color:0xffee55,emissive:0xffaa00,emissiveIntensity:2,transparent:true,opacity:.9,depthWrite:false}),mx);
    this._ignitionMesh.frustumCulled=false;this._ignitionMesh.count=0;scene.add(this._ignitionMesh);

    const ft=_createFireTexture(),fp=new THREE.PlaneGeometry(1,1.4);
    this._fireMat=new THREE.MeshPhysicalMaterial({map:ft,color:0xff6600,emissive:0xff4400,emissiveIntensity:3,transparent:true,opacity:.85,depthWrite:false,side:THREE.DoubleSide});
    this._fireMesh=new THREE.InstancedMesh(fp,this._fireMat,mx*2);this._fireMesh.frustumCulled=false;this._fireMesh.count=0;scene.add(this._fireMesh);
    this._fireGlowMat=new THREE.MeshPhysicalMaterial({map:ft,color:0xcc0000,emissive:0xcc0000,emissiveIntensity:1.5,transparent:true,opacity:.25,depthWrite:false,side:THREE.DoubleSide});
    this._fireGlowMesh=new THREE.InstancedMesh(fp,this._fireGlowMat,mx*2);this._fireGlowMesh.frustumCulled=false;this._fireGlowMesh.count=0;scene.add(this._fireGlowMesh);

    // PBR Smoke — 볼륨감 roughness + transmission
    const st=_createSmokeTexture(),sg=new THREE.IcosahedronGeometry(.5,3);
    this._smokeMat=new THREE.MeshPhysicalMaterial({map:st,color:0x444444,transparent:true,opacity:.20,depthWrite:false,roughness:1.0,metalness:0,transmission:0.05,side:THREE.DoubleSide});
    this._smokeMesh=new THREE.InstancedMesh(sg,this._smokeMat,mx*3);this._smokeMesh.frustumCulled=false;this._smokeMesh.count=0;this._smokeMesh.raycast=()=>{};scene.add(this._smokeMesh);

    // PBR Water — 미세 구체 입자 (셀당 8개)
    const waterSphere=new THREE.SphereGeometry(0.5,8,6);
    this._waterMat=new THREE.MeshPhysicalMaterial({color:0x0044cc,transparent:true,opacity:.6,depthWrite:false,roughness:0.05,metalness:0,transmission:0.3,ior:1.33,thickness:0.5});
    this._waterMesh=new THREE.InstancedMesh(waterSphere,this._waterMat,mx*8);this._waterMesh.frustumCulled=false;this._waterMesh.count=0;this._waterMesh.raycast=()=>{};
    scene.add(this._waterMesh);

    // 물줄기: 촘촘한 유리 기둥 (셀당 4개 구체)
    this._waterStreamMat=new THREE.MeshPhysicalMaterial({color:0x003399,transparent:true,opacity:.7,depthWrite:false,roughness:0.02,metalness:0,transmission:0.25,ior:1.33});
    this._waterStreamMesh=new THREE.InstancedMesh(waterSphere,this._waterStreamMat,mx*4);this._waterStreamMesh.frustumCulled=false;this._waterStreamMesh.count=0;this._waterStreamMesh.raycast=()=>{};scene.add(this._waterStreamMesh);

    const sfGeo=new THREE.PlaneGeometry(1,1);sfGeo.rotateX(-Math.PI/2);
    this._waterSurfMat=new THREE.MeshPhysicalMaterial({color:0x0055bb,transparent:true,opacity:.35,depthWrite:false,roughness:0.1,metalness:0,side:THREE.DoubleSide});
    this._waterSurfMesh=new THREE.InstancedMesh(sfGeo,this._waterSurfMat,mx);this._waterSurfMesh.frustumCulled=false;this._waterSurfMesh.count=0;this._waterSurfMesh.raycast=()=>{};scene.add(this._waterSurfMesh);

    // PBR Dust — 베이지 볼륨 부유감
    const dustTex=_createDustTexture(),dustGeo=new THREE.IcosahedronGeometry(.5,2);
    this._dustMat=new THREE.MeshPhysicalMaterial({map:dustTex,color:0xf5f5dc,transparent:true,opacity:.25,depthWrite:false,roughness:0.9,metalness:0,transmission:0.03,side:THREE.DoubleSide});
    this._dustMesh=new THREE.InstancedMesh(dustGeo,this._dustMat,mx*5);this._dustMesh.frustumCulled=false;this._dustMesh.count=0;this._dustMesh.raycast=()=>{};scene.add(this._dustMesh);

    // Floor Drain: 지름 1.5유닛 3D 원형 그릴 (외곽링 + 살대)
    const dfGroup=new THREE.Group();
    const dfMetal=new THREE.MeshStandardMaterial({color:0x3a3a3a,metalness:0.8,roughness:0.2,envMapIntensity:0.25});
    // 외곽 링
    const ring=new THREE.TorusGeometry(0.72,0.04,8,32);ring.rotateX(Math.PI/2);
    dfGroup.add(new THREE.Mesh(ring,dfMetal));
    // 동심원 살대 3개
    for(let r=0.2;r<=0.55;r+=0.18){const cr=new THREE.TorusGeometry(r,0.02,6,24);cr.rotateX(Math.PI/2);dfGroup.add(new THREE.Mesh(cr,dfMetal));}
    // 방사형 살대 8개
    for(let a=0;a<8;a++){const bar=new THREE.CylinderGeometry(0.015,0.015,0.72,4);bar.rotateZ(Math.PI/2);bar.rotateY(a*Math.PI/4);const m=new THREE.Mesh(bar,dfMetal);dfGroup.add(m);}
    // 중심 구멍 (어두운 원)
    const hole=new THREE.CircleGeometry(0.12,16);hole.rotateX(-Math.PI/2);
    dfGroup.add(new THREE.Mesh(hole,new THREE.MeshBasicMaterial({color:0x111111})));
    // 바닥판
    const base=new THREE.CircleGeometry(0.75,32);base.rotateX(-Math.PI/2);
    dfGroup.add(new THREE.Mesh(base,new THREE.MeshStandardMaterial({color:0x333333,metalness:0.6,roughness:0.3})));
    // InstancedMesh 대신 Group을 scene에 직접 추가하지 않고, InstancedMesh+텍스처 유지 (성능)
    const dfTex=_createDrainFloorTexture();
    const dfGeo=new THREE.CylinderGeometry(0.75,0.75,0.06,32);
    this._drainFloorMesh=new THREE.InstancedMesh(dfGeo,new THREE.MeshStandardMaterial({map:dfTex,color:0x3a3a3a,metalness:0.8,roughness:0.2,envMapIntensity:0.25}),Math.max(1,mx));
    this._drainFloorMesh.frustumCulled=false;this._drainFloorMesh.count=0;scene.add(this._drainFloorMesh);

    // Wall Vent: 1.3x1.3유닛 3D 셔터 프레임
    const dwTex=_createDrainWallTexture();
    const dwGeo=new THREE.BoxGeometry(1.3,1.3,0.08);
    this._drainWallMesh=new THREE.InstancedMesh(dwGeo,new THREE.MeshStandardMaterial({map:dwTex,color:0x3a3a3a,metalness:0.8,roughness:0.2,envMapIntensity:0.25}),Math.max(1,mx));
    this._drainWallMesh.frustumCulled=false;this._drainWallMesh.count=0;scene.add(this._drainWallMesh);

    const mn=this.origin.clone(),mxv=new THREE.Vector3(mn.x+this.gridX*cs,mn.y+this.gridY*cs,mn.z+this.gridZ*cs);
    this._boxHelper=new THREE.Box3Helper(new THREE.Box3(mn,mxv),0xcccccc);scene.add(this._boxHelper);
    console.log(`[Grid] surface=${oPos.length} grid=${this.gridX}×${this.gridY}×${this.gridZ}`);
  }

  _updateSimRender(){
    if(!this._fireMesh)return;
    const cs=this.cellSize,tmp=new THREE.Matrix4(),q=new THREE.Quaternion();
    const qY90=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2);
    const fS=new THREE.Vector3(cs*1.2,cs*1.5,cs*1.2),gS=new THREE.Vector3(cs*2.2,cs*2.8,cs*2.2);
    const sS=new THREE.Vector3(cs*.7,cs*.7,cs*.7),mS=new THREE.Vector3(cs*.4,cs*.4,cs*.4);
    const wS=new THREE.Vector3(cs,cs,cs);
    const stS=new THREE.Vector3(cs*.7,cs*1.0,cs*.7);
    const sfS=new THREE.Vector3(cs*1.01,1,cs*1.01);
    const duS=new THREE.Vector3(cs*.5,cs*.5,cs*.5);
    let ig=0,fi=0,gi=0,si=0,wi=0,st=0,sf=0,du=0;

    const streamSet=new Set();
    for(const so of this._waterSources){
      const{ix,iy,iz}=this._fromIdx(so);streamSet.add(so);
      for(let y=iy-1;y>=0;y--){const c=this.get(ix,y,iz);if(c===CELL_WATER)streamSet.add(this._idx(ix,y,iz));else break;}
    }

    const clipY=this._clipY||this.gridY;
    for(let iz=0;iz<this.gridZ;iz++)
      for(let iy=0;iy<clipY&&iy<this.gridY;iy++)
        for(let ix=0;ix<this.gridX;ix++){
          const idx=this._idx(ix,iy,iz),v=this.data[idx];
          // 흡입 축소+나선 효과
          const shrink=this._suctionShrink.get(idx)||1.0;
          const spiralOx=shrink<1?(1-shrink)*cs*0.3*Math.sin(idx*2.7):0;
          const spiralOz=shrink<1?(1-shrink)*cs*0.3*Math.cos(idx*2.7):0;
          if(v===CELL_FIRE){
            const wp=this.cellToWorld(ix,iy,iz);
            tmp.compose(wp,q,fS);this._fireMesh.setMatrixAt(fi++,tmp);
            tmp.compose(wp,qY90,fS);this._fireMesh.setMatrixAt(fi++,tmp);
            tmp.compose(wp,q,gS);this._fireGlowMesh.setMatrixAt(gi++,tmp);
            tmp.compose(wp,qY90,gS);this._fireGlowMesh.setMatrixAt(gi++,tmp);
            if(this._ignitionSet.has(idx)){tmp.compose(wp,q,mS);this._ignitionMesh.setMatrixAt(ig++,tmp);}
          }else if(v===CELL_SMOKE){
            const wp=this.cellToWorld(ix,iy,iz),h=ix*73+iy*137+iz*251;
            const ss=shrink<1?new THREE.Vector3(sS.x*shrink,sS.y*shrink,sS.z*shrink):sS;
            for(let p=0;p<3;p++){
              const ox=(((h+p*97)%100)/100-.5)*cs*.6+spiralOx,oy=(((h+p*53)%100)/100-.5)*cs*.6,oz=(((h+p*31)%100)/100-.5)*cs*.6+spiralOz;
              tmp.compose(new THREE.Vector3(wp.x+ox,wp.y+oy,wp.z+oz),q,ss);this._smokeMesh.setMatrixAt(si++,tmp);
            }
          }else if(v===CELL_WATER){
            const wp=this.cellToWorld(ix,iy,iz);
            const isStream=streamSet.has(idx)&&!this._waterSources.has(idx);
            const h=ix*73+iy*137+iz*251;
            if(isStream){
              // 물줄기: 4개 구체 촘촘히 배치 → 유리 기둥
              const pS=new THREE.Vector3(cs*.35,cs*.25,cs*.35);
              for(let p=0;p<4;p++){
                const py=(p/3-0.5)*cs*0.8;
                tmp.compose(new THREE.Vector3(wp.x,wp.y+py,wp.z),q,pS);
                this._waterStreamMesh.setMatrixAt(st++,tmp);
              }
            }else{
              // 물 덩어리: 8개 미세 구체 입자
              const sz0=shrink<1?shrink:1;
              const pS=new THREE.Vector3(cs*.3*sz0,cs*.3*sz0,cs*.3*sz0);
              for(let p=0;p<8;p++){
                const ox=(((h+p*97)%200)/200-0.5)*cs*0.7+spiralOx;
                const oy=(((h+p*53)%200)/200-0.5)*cs*0.7;
                const oz=(((h+p*31+p*11)%200)/200-0.5)*cs*0.7+spiralOz;
                tmp.compose(new THREE.Vector3(wp.x+ox,wp.y+oy,wp.z+oz),q,pS);
                this._waterMesh.setMatrixAt(wi++,tmp);
              }
            }
            if(this.get(ix,iy+1,iz)!==CELL_WATER){tmp.compose(new THREE.Vector3(wp.x,wp.y+cs*.5,wp.z),q,sfS);this._waterSurfMesh.setMatrixAt(sf++,tmp);}
          }else if(v===CELL_DUST){
            const wp=this.cellToWorld(ix,iy,iz),h=ix*73+iy*137+iz*251;
            const ds=shrink<1?new THREE.Vector3(duS.x*shrink,duS.y*shrink,duS.z*shrink):duS;
            for(let p=0;p<5;p++){
              const ox=(((h+p*97)%200)/200-0.5)*cs*0.9+spiralOx;
              const oy=(((h+p*53)%200)/200-0.5)*cs*0.9;
              const oz=(((h+p*31+p*p*17)%200)/200-0.5)*cs*0.9+spiralOz;
              tmp.compose(new THREE.Vector3(wp.x+ox,wp.y+oy,wp.z+oz),q,ds);this._dustMesh.setMatrixAt(du++,tmp);
            }
          }
        }

    this._ignitionMesh.count=ig;this._ignitionMesh.instanceMatrix.needsUpdate=true;
    this._fireMesh.count=fi;this._fireMesh.instanceMatrix.needsUpdate=true;
    this._fireGlowMesh.count=gi;this._fireGlowMesh.instanceMatrix.needsUpdate=true;
    this._smokeMesh.count=si;this._smokeMesh.instanceMatrix.needsUpdate=true;
    this._waterMesh.count=wi;this._waterMesh.instanceMatrix.needsUpdate=true;
    if(this._waterMesh.instanceColor)this._waterMesh.instanceColor.needsUpdate=true;
    this._waterStreamMesh.count=st;this._waterStreamMesh.instanceMatrix.needsUpdate=true;
    this._waterSurfMesh.count=sf;this._waterSurfMesh.instanceMatrix.needsUpdate=true;
    this._dustMesh.count=du;this._dustMesh.instanceMatrix.needsUpdate=true;

    // 배수구 렌더: floor(원형) / wall(사각)
    if(this._drainFloorMesh&&this._drainWallMesh){
      const dS=new THREE.Vector3(1.5,1,1.5);// 지름 1.5유닛 원통
      const dwS=new THREE.Vector3(1.3,1.3,1);// 1.3유닛 박스
      let dfi=0,dwi=0;
      for(const dr of this._drains){
        const{ix,iy,iz}=this._fromIdx(dr);
        const wp=this.cellToWorld(ix,iy,iz);
        const type=this._drainTypes.get(dr)||'floor';
        if(type==='floor'){
          const p=wp.clone();p.y-=cs*0.49;
          tmp.compose(p,q,dS);this._drainFloorMesh.setMatrixAt(dfi++,tmp);
        }else{
          // wall: 인접 OBSTACLE 방향 찾아서 그 벽면에 붙임
          let placed=false;
          if(this.get(ix-1,iy,iz)===CELL_OBSTACLE){const p=wp.clone();p.x-=cs*0.49;const qW=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2);tmp.compose(p,qW,dwS);this._drainWallMesh.setMatrixAt(dwi++,tmp);placed=true;}
          else if(this.get(ix+1,iy,iz)===CELL_OBSTACLE){const p=wp.clone();p.x+=cs*0.49;const qW=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2);tmp.compose(p,qW,dwS);this._drainWallMesh.setMatrixAt(dwi++,tmp);placed=true;}
          else if(this.get(ix,iy,iz-1)===CELL_OBSTACLE){const p=wp.clone();p.z-=cs*0.49;tmp.compose(p,q,dwS);this._drainWallMesh.setMatrixAt(dwi++,tmp);placed=true;}
          else if(this.get(ix,iy,iz+1)===CELL_OBSTACLE){const p=wp.clone();p.z+=cs*0.49;tmp.compose(p,q,dwS);this._drainWallMesh.setMatrixAt(dwi++,tmp);placed=true;}
          if(!placed){const p=wp.clone();p.y-=cs*0.49;tmp.compose(p,q,dS);this._drainFloorMesh.setMatrixAt(dfi++,tmp);}
        }
      }
      this._drainFloorMesh.count=dfi;this._drainFloorMesh.instanceMatrix.needsUpdate=true;
      this._drainWallMesh.count=dwi;this._drainWallMesh.instanceMatrix.needsUpdate=true;
    }
  }

  getWallMesh(){return this._wallMesh;}

  removeFromScene(){
    if(!this._scene)return;
    const d=m=>{if(!m)return;this._scene.remove(m);if(m.geometry)m.geometry.dispose();if(m.material){if(m.material.map)m.material.map.dispose();m.material.dispose();}};
    d(this._wallMesh);this._wallMesh=null;d(this._ignitionMesh);this._ignitionMesh=null;
    d(this._fireMesh);this._fireMesh=null;this._fireMat=null;d(this._fireGlowMesh);this._fireGlowMesh=null;this._fireGlowMat=null;
    d(this._smokeMesh);this._smokeMesh=null;this._smokeMat=null;
    d(this._waterMesh);this._waterMesh=null;this._waterMat=null;
    d(this._waterStreamMesh);this._waterStreamMesh=null;this._waterStreamMat=null;
    d(this._waterSurfMesh);this._waterSurfMesh=null;this._waterSurfMat=null;
    d(this._dustMesh);this._dustMesh=null;this._dustMat=null;
    d(this._drainFloorMesh);this._drainFloorMesh=null;
    d(this._drainWallMesh);this._drainWallMesh=null;
    if(this._boxHelper){this._scene.remove(this._boxHelper);if(this._boxHelper.geometry)this._boxHelper.geometry.dispose();this._boxHelper=null;}
  }

  stats(){let a=0,o=0,f=0,s=0,w=0,du=0;for(let i=0;i<this.data.length;i++)switch(this.data[i]){case 0:a++;break;case 1:o++;break;case 2:f++;break;case 3:s++;break;case 4:w++;break;case 5:du++;break;}return{total:this.data.length,air:a,obstacle:o,fire:f,smoke:s,water:w,dust:du,drains:this._drains.size,ignitions:this._ignitionSet.size};}
}
