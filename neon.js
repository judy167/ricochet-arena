function decide(s,m){
// Compatibility for original contestants: keep moving without tracking an invisible foe.
if (!s.foe) return {dx:s.me.vx/150,dy:s.me.vy/150,angle:s.me.angle,fire:false};
const W=s.W||960,H=s.H||540,me=s.me,foe=s.foe,walls=s.walls||[],zones=s.zones||[],balls=s.balls||[];
const R=16,BR=4,BS=400,TS=150,DT=0.1,PI=Math.PI,TAU=PI*2;
const abs=Math.abs,min=Math.min,max=Math.max,hypot=Math.hypot,cos=Math.cos,sin=Math.sin,atan2=Math.atan2,sqrt=Math.sqrt,floor=Math.floor;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const inZone=(x,y,t)=>{for(let i=0;i<zones.length;i++){const z=zones[i];if(z.type===t&&x>=z.x&&x<=z.x+z.w&&y>=z.y&&y<=z.y+z.h)return 1;}return 0;};
const zPen=(x,y,cd,dan)=>{let p=0;for(let i=0;i<zones.length;i++){const z=zones[i];if(x>=z.x&&x<=z.x+z.w&&y>=z.y&&y<=z.y+z.h){const ex=min(x-z.x,z.x+z.w-x,y-z.y,z.y+z.h-y);if(z.type==='lava')p-=2200+ex*22;else if(z.type==='storm')p-=(cd<0.35?420:140)+ex*4;else if(z.type==='ice')p-=(dan?540:160)+ex*2;}}return p;};
const clearPt=(x,y,r)=>{if(x<r||x>W-r||y<r||y>H-r)return 0;for(let i=0;i<walls.length;i++){const w=walls[i],qx=clamp(x,w.x,w.x+w.w),qy=clamp(y,w.y,w.y+w.h);if((x-qx)*(x-qx)+(y-qy)*(y-qy)<r*r)return 0;}return 1;};
const pushWalls=(x,y,r)=>{for(let k=0;k<2;k++){x=clamp(x,r,W-r);y=clamp(y,r,H-r);for(let i=0;i<walls.length;i++){const w=walls[i],cx=clamp(x,w.x,w.x+w.w),cy=clamp(y,w.y,w.y+w.h),rx=x-cx,ry=y-cy,d2=rx*rx+ry*ry;if(d2<r*r){if(d2>1e-6){const d=sqrt(d2);x=cx+rx*r/d;y=cy+ry*r/d;}else{const dl=x-w.x,dr=w.x+w.w-x,dt=y-w.y,db=w.y+w.h-y,mn=min(dl,dr,dt,db);if(mn===dl)x=w.x-r;else if(mn===dr)x=w.x+w.w+r;else if(mn===dt)y=w.y-r;else y=w.y+w.h+r;}}}}return [x,y];};
const stepTank=(x,y,vx,vy,dt,ox,oy)=>{let p=pushWalls(x+vx*dt,y+vy*dt,R),nx=p[0],ny=p[1];if(ox!==undefined){const rx=nx-ox,ry=ny-oy,d2=rx*rx+ry*ry;if(d2<1024&&d2>1e-6){const d=sqrt(d2);p=pushWalls(ox+rx*32/d,oy+ry*32/d,R);nx=p[0];ny=p[1];}}return [nx,ny];};
const hasLOS=(x1,y1,x2,y2)=>{const dx=x2-x1,dy=y2-y1;for(let i=0;i<walls.length;i++){const w=walls[i],x0=w.x-BR,x1w=w.x+w.w+BR,y0=w.y-BR,y1w=w.y+w.h+BR;let tx0,tx1,ty0,ty1;if(abs(dx)<1e-6){if(x1<=x0||x1>=x1w)continue;tx0=-1e9;tx1=1e9;}else{const iv=1/dx,a=(x0-x1)*iv,c=(x1w-x1)*iv;tx0=a<c?a:c;tx1=a<c?c:a;}if(abs(dy)<1e-6){if(y1<=y0||y1>=y1w)continue;ty0=-1e9;ty1=1e9;}else{const iv=1/dy,a=(y0-y1)*iv,c=(y1w-y1)*iv;ty0=a<c?a:c;ty1=a<c?c:a;}const te=tx0>ty0?tx0:ty0,tl=tx1<ty1?tx1:ty1;if(tl>=te&&te>0&&te<1)return 0;}return 1;};
const traceBall=(x,y,vx,vy,b0,maxT)=>{const segs=[];let t=0,b=b0;for(let it=0;it<3-b0;it++){let bt=maxT-t,ax=0;if(vx>1e-6){const tt=(W-BR-x)/vx;if(tt>=0&&tt<bt){bt=tt;ax=1;}}else if(vx<-1e-6){const tt=(BR-x)/vx;if(tt>=0&&tt<bt){bt=tt;ax=1;}}if(vy>1e-6){const tt=(H-BR-y)/vy;if(tt>=0&&tt<=bt+1e-5){if(abs(tt-bt)<1e-5)ax|=2;else{bt=tt;ax=2;}}}else if(vy<-1e-6){const tt=(BR-y)/vy;if(tt>=0&&tt<=bt+1e-5){if(abs(tt-bt)<1e-5)ax|=2;else{bt=tt;ax=2;}}}for(let i=0;i<walls.length;i++){const w=walls[i],x0=w.x-BR,x1=w.x+w.w+BR,y0=w.y-BR,y1=w.y+w.h+BR;let tx0,tx1,ty0,ty1;if(abs(vx)<1e-6){if(x<=x0||x>=x1)continue;tx0=-1e9;tx1=1e9;}else{const iv=1/vx,a=(x0-x)*iv,c=(x1-x)*iv;tx0=a<c?a:c;tx1=a<c?c:a;}if(abs(vy)<1e-6){if(y<=y0||y>=y1)continue;ty0=-1e9;ty1=1e9;}else{const iv=1/vy,a=(y0-y)*iv,c=(y1-y)*iv;ty0=a<c?a:c;ty1=a<c?c:a;}const te=tx0>ty0?tx0:ty0,tl=tx1<ty1?tx1:ty1;if(tl>=te&&te>1e-4&&te<=bt+1e-5){const nax=abs(tx0-ty0)<1e-5?3:(tx0>ty0?1:2);if(abs(te-bt)<1e-5)ax|=nax;else{bt=te;ax=nax;}}}segs.push([x,y,vx,vy,t,t+bt,b]);if(!ax||b>=2||t+bt>=maxT-1e-4)break;x+=vx*bt;y+=vy*bt;t+=bt;b++;if(ax&1)vx=-vx;if(ax&2)vy=-vy;x+=vx*1e-4;y+=vy*1e-4;}return segs;};
const segDist=(seg,tx,ty,tvx,tvy,a0,a1)=>{const u0=max(a0,seg[4]),u1=min(a1,seg[5]);if(u1<u0)return [1e9,0];const dtb=u0-seg[4],dtt=u0-a0,rx=seg[0]+seg[2]*dtb-(tx+tvx*dtt),ry=seg[1]+seg[3]*dtb-(ty+tvy*dtt),rvx=seg[2]-tvx,rvy=seg[3]-tvy,rv2=rvx*rvx+rvy*rvy,dur=u1-u0,tau=rv2>1e-6?clamp(-(rx*rvx+ry*rvy)/rv2,0,dur):0;return [hypot(rx+rvx*tau,ry+rvy*tau),u0+tau];};
const CS=30,GW=Math.ceil(W/CS),GH=Math.ceil(H/CS),GN=GW*GH,dIdx=[1,-1,GW,-GW];
if(!m.init){
m.init=1;m.side=me.x!==foe.x?(me.x<foe.x?1:-1):(me.y<foe.y?1:-1);m.lastHp=me.hp+foe.hp;m.stale=0;m.tick=0;m.iceS=0.55;m.foeCell=-1;m.ldx=0;m.ldy=0;
const px=new Float32Array(GN),py=new Float32Array(GN),ok=new Uint8Array(GN),zc=new Uint8Array(GN),adj=new Uint8Array(GN);
for(let gy=0;gy<GH;gy++)for(let gx=0;gx<GW;gx++){const i=gy*GW+gx,cx=gx*CS+CS*0.5,cy=gy*CS+CS*0.5,p=pushWalls(cx,cy,R);px[i]=p[0];py[i]=p[1];ok[i]=(abs(p[0]-cx)<CS*0.6&&abs(p[1]-cy)<CS*0.6&&clearPt(p[0],p[1],R-0.4))?1:0;zc[i]=inZone(p[0],p[1],'lava')?28:inZone(p[0],p[1],'storm')?4:inZone(p[0],p[1],'ice')?2:1;}
for(let gy=0;gy<GH;gy++)for(let gx=0;gx<GW;gx++){const i=gy*GW+gx;if(!ok[i])continue;if(gx+1<GW&&ok[i+1]&&clearPt((px[i]+px[i+1])*0.5,(py[i]+py[i+1])*0.5,R-1)){adj[i]|=1;adj[i+1]|=2;}if(gy+1<GH&&ok[i+GW]&&clearPt((px[i]+px[i+GW])*0.5,(py[i]+py[i+GW])*0.5,R-1)){adj[i]|=4;adj[i+GW]|=8;}}
m.px=px;m.py=py;m.ok=ok;m.zc=zc;m.adj=adj;m.dist=new Int32Array(GN);
}
m.tick++;const hpSum=me.hp+foe.hp;if(hpSum<m.lastHp){m.lastHp=hpSum;m.stale=0;}else m.stale++;
if(m.prevIce&&m.prevCmd>0.9&&m.prevFree){const sp=hypot(me.x-m.prevX,me.y-m.prevY)/(DT*TS);if(sp>0.15&&sp<0.98)m.iceS=m.iceS*0.6+sp*0.4;}
const purPt=m.stale>25?stepTank(foe.x,foe.y,foe.vx,foe.vy,0.4):[foe.x,foe.y];
const fgx=clamp(floor(purPt[0]/CS),0,GW-1),fgy=clamp(floor(purPt[1]/CS),0,GH-1);
let fCell=fgy*GW+fgx;
if(!m.ok[fCell]){let bd=1e9;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const nx=fgx+dx,ny=fgy+dy;if(nx>=0&&nx<GW&&ny>=0&&ny<GH){const u=ny*GW+nx;if(m.ok[u]){const d=hypot(purPt[0]-m.px[u],purPt[1]-m.py[u]);if(d<bd){bd=d;fCell=u;}}}}}
if(fCell!==m.foeCell){
m.foeCell=fCell;const dist=m.dist;dist.fill(1e9);
if(m.ok[fCell]){
dist[fCell]=0;const hp=[fCell];
while(hp.length){
const top=hp[0],last=hp.pop();
if(hp.length){let p=0,n=hp.length;hp[0]=last;for(;;){let l=p*2+1,r=l+1,c=p;if(l<n&&hp[l]<hp[c])c=l;if(r<n&&hp[r]<hp[c])c=r;if(c===p)break;const tmp=hp[p];hp[p]=hp[c];hp[c]=tmp;p=c;}}
const u=top&1023,d=top>>>10;if(d>dist[u])continue;const a=m.adj[u];
for(let k=0;k<4;k++)if(a&(1<<k)){const v=u+dIdx[k],nd=d+m.zc[v];if(nd<dist[v]){dist[v]=nd;const val=(nd<<10)|v;let p=hp.length;hp.push(val);while(p>0){const pr=(p-1)>>1;if(hp[pr]<=val)break;hp[p]=hp[pr];p=pr;}hp[p]=val;}}
}}}
const navDist=(x,y)=>{const gx=clamp(floor(x/CS),0,GW-1),gy=clamp(floor(y/CS),0,GH-1),c=gy*GW+gx;let best=1e9;if(m.ok[c]&&m.dist[c]<1e8){best=m.dist[c]*CS+hypot(x-m.px[c],y-m.py[c]);const a=m.adj[c];for(let k=0;k<4;k++)if(a&(1<<k)){const u=c+dIdx[k];if(m.dist[u]<1e8){const d=m.dist[u]*CS+hypot(x-m.px[u],y-m.py[u]);if(d<best)best=d;}}}else{for(let dy=-1;dy<=1;dy++){const ny=gy+dy;if(ny<0||ny>=GH)continue;for(let dx=-1;dx<=1;dx++){const nx=gx+dx;if(nx<0||nx>=GW)continue;const u=ny*GW+nx;if(m.ok[u]&&m.dist[u]<1e8){const d=m.dist[u]*CS+hypot(x-m.px[u],y-m.py[u]);if(d<best)best=d;}}}}return best<1e8?best:hypot(x-foe.x,y-foe.y);};
const haz=[],vHaz=[];
let nearSeg=null,nearT=1e9;
for(let i=0;i<balls.length;i++){const b=balls[i],segs=traceBall(b.x,b.y,b.vx,b.vy,b.bounces,1.4);for(let j=0;j<segs.length;j++){const sg=segs[j];if(!b.mine||sg[6]>0){haz.push(sg);const sd=segDist(sg,me.x,me.y,0,0,sg[4],sg[5]);if(sd[0]<80&&sd[1]<nearT){nearT=sd[1];nearSeg=sg;}}}}
const dNow=hypot(me.x-foe.x,me.y-foe.y),losNow=hasLOS(me.x,me.y,foe.x,foe.y);
if(!foe.locked&&foe.cd<=0.16&&dNow>1&&dNow<540&&losNow){
const t0=max(0,foe.cd),a0=atan2(me.y-foe.y,me.x-foe.x);
vHaz.push([foe.x,foe.y,cos(a0)*BS,sin(a0)*BS,t0,t0+1.1,0]);
if(hypot(me.vx,me.vy)>20){const lt=dNow/BS,a1=atan2(me.y+me.vy*lt-foe.y,me.x+me.vx*lt-foe.x);vHaz.push([foe.x,foe.y,cos(a1)*BS,sin(a1)*BS,t0,t0+1.1,0]);}
}
const myIce=inZone(me.x,me.y,'ice'),mySpd=myIce?TS*m.iceS:TS;
const cands=[[0,0]];
for(let k=0;k<16;k++){const a=k*TAU/16;cands.push([cos(a),sin(a)]);}
for(let k=0;k<4;k++){const a=k*PI*0.5;cands.push([cos(a)*0.5,sin(a)*0.5]);}
if(nearSeg){const sl=hypot(nearSeg[2],nearSeg[3])||1,nx=-nearSeg[3]/sl,ny=nearSeg[2]/sl;cands.push([nx,ny],[-nx,-ny]);}
const strafeDir=((floor(s.t/2.6)+(m.side>0?0:1)+floor(m.stale/25))&1)?1:-1;
const stx=-(foe.y-me.y)/(dNow||1)*strafeDir,sty=(foe.x-me.x)/(dNow||1)*strafeDir;
const idealD=max(105,205+(me.hp>foe.hp?-35:me.hp<foe.hp?35:0)-(foe.locked?45:0)-m.stale*1.3);
const cautious=me.hp<=20&&foe.hp<=20?1.35:1;
let bestSc=-1e12,bestDx=0,bestDy=0,bestP1=[me.x,me.y],bestP2=[me.x,me.y];
for(let ci=0;ci<cands.length;ci++){
const dx=cands[ci][0],dy=cands[ci][1];
const p1=stepTank(me.x,me.y,dx*mySpd,dy*mySpd,DT,foe.x,foe.y);
const v1x=(p1[0]-me.x)/DT,v1y=(p1[1]-me.y)/DT;
const p2=stepTank(p1[0],p1[1],dx*mySpd,dy*mySpd,DT,foe.x+foe.vx*DT,foe.y+foe.vy*DT);
const v2x=(p2[0]-p1[0])/DT,v2y=(p2[1]-p1[1])/DT;
let sc=0;
for(let i=0;i<haz.length;i++){
const sg=haz[i];
const r1=segDist(sg,me.x,me.y,v1x,v1y,0,DT);
if(r1[0]<21.5)sc-=(600000-r1[1]*50000)*cautious;
else if(r1[0]<32)sc-=(32-r1[0])*(32-r1[0])*18*cautious;
const r2=segDist(sg,p1[0],p1[1],v2x,v2y,DT,2*DT);
if(r2[0]<21.5)sc-=(90000-r2[1]*5000)*cautious;
else if(r2[0]<34)sc-=(34-r2[0])*(34-r2[0])*8*cautious;
const r3=segDist(sg,p2[0],p2[1],0,0,2*DT,1.3);
const sf=24+(r3[1]-0.2)*mySpd*0.45;
if(r3[0]<sf)sc-=(sf-r3[0])*(sf-r3[0])*1.4/(r3[1]+0.15)*cautious;
if(r3[0]<23&&r3[1]<0.65)sc-=4200/(r3[1]+0.1)*cautious;
}
for(let i=0;i<vHaz.length;i++){const rv=segDist(vHaz[i],p2[0],p2[1],0,0,0,1.1);if(rv[0]<29)sc-=(29-rv[0])*(29-rv[0])*0.75;}
sc+=zPen(p1[0],p1[1],me.cd,haz.length>0)+0.35*zPen(p2[0],p2[1],me.cd,haz.length>0);
const clr=min(p1[0]-R,W-R-p1[0],p1[1]-R,H-R-p1[1]);
if(clr<24)sc-=(24-clr)*2.5;
if(hypot(dx,dy)>0.5&&hypot(p2[0]-p1[0],p2[1]-p1[1])<mySpd*DT*0.4)sc-=25;
const d1f=hypot(p1[0]-foe.x,p1[1]-foe.y),los1=hasLOS(p1[0],p1[1],foe.x,foe.y);
if(!los1){
sc-=navDist(p1[0],p1[1])*1.65;
if(me.cd<=0.25&&hasLOS(p2[0],p2[1],foe.x,foe.y))sc+=38;
else if(me.cd>0.3&&!foe.locked&&foe.cd<=0.2&&me.hp<=foe.hp)sc+=32;
}else{
sc-=abs(d1f-idealD)*0.75;
sc+=((p1[0]-me.x)*stx+(p1[1]-me.y)*sty)*2.6;
if(d1f<92&&!(foe.hp<=20&&me.hp>=40))sc-=(92-d1f)*2.6;
if(me.cd<=0.22)sc+=42;
}
sc+=3*(dx*m.ldx+dy*m.ldy);
if(sc>bestSc){bestSc=sc;bestDx=dx;bestDy=dy;bestP1=p1;bestP2=p2;}
}
const ml=hypot(bestDx,bestDy);if(ml>1){bestDx/=ml;bestDy/=ml;}
const bvx=(bestP1[0]-me.x)/DT,bvy=(bestP1[1]-me.y)/DT,bv2x=(bestP2[0]-bestP1[0])/DT,bv2y=(bestP2[1]-bestP1[1])/DT;
const predFoe=t=>{const et=min(t,0.55)+max(0,t-0.55)*0.18;return stepTank(foe.x,foe.y,foe.vx,foe.vy,et);};
const foeIce=inZone(foe.x,foe.y,'ice');
let bestAng=atan2(foe.y-me.y,foe.x-me.x),fire=false;
if(!me.locked&&me.cd<=0.001){
let sBest=-1e9,missBest=1e9,missAng=bestAng;
const testShot=ang=>{
const segs=traceBall(me.x,me.y,cos(ang)*BS,sin(ang)*BS,0,2.7);
let sc=-1e9,mm=1e9;
for(let i=0;i<segs.length;i++){
const sg=segs[i];
const r0=segDist(sg,foe.x,foe.y,0,0,sg[4],sg[5]);
const pf=predFoe(r0[1]),evx=(pf[0]-foe.x)/(r0[1]||1),evy=(pf[1]-foe.y)/(r0[1]||1);
const r1=segDist(sg,foe.x,foe.y,evx,evy,sg[4],sg[5]);
if(sg[6]>0){
const s1=segDist(sg,me.x,me.y,bvx,bvy,0,DT),s2=segDist(sg,bestP1[0],bestP1[1],bv2x,bv2y,DT,0.75),s3=segDist(sg,bestP2[0],bestP2[1],0,0,0.2,1.2);
const hitSelf=(s1[0]<24)||(s2[0]<25&&s2[1]<r1[1])||(s3[0]<23&&s3[1]<r1[1]);
if(hitSelf)return;
}
if(r1[0]<19.5){
const v=1000-r1[1]*240-sg[6]*85-r1[0]*10+(r0[0]<24?85:0)+(foeIce?85:0);
if(v>sc)sc=v;
if(r1[0]<mm)mm=r1[0];
break;
}
if(r1[0]<mm)mm=r1[0];
if(r1[0]<32&&r1[1]<1.05){const v=270-r1[0]*6.5-r1[1]*75-sg[6]*50;if(v>sc)sc=v;}
}
if(sc>sBest){sBest=sc;bestAng=ang;}
if(mm<missBest){missBest=mm;missAng=ang;}
};
testShot(bestAng);
let lt=dNow/BS;for(let k=0;k<2;k++){const pf=predFoe(lt);lt=hypot(pf[0]-me.x,pf[1]-me.y)/BS;}
const pfL=predFoe(lt),aLead=atan2(pfL[1]-me.y,pfL[0]-me.x);
testShot(aLead);testShot(aLead+0.04);testShot(aLead-0.04);
const fl=stepTank(foe.x,foe.y,foe.vx,foe.vy,min(lt,0.9));testShot(atan2(fl[1]-me.y,fl[0]-me.x));
const tryRef=(isX,L)=>{const rx=isX?2*L-foe.x:foe.x,ry=isX?foe.y:2*L-foe.y,ft=hypot(rx-me.x,ry-me.y)/BS,pf=predFoe(ft),tx=isX?2*L-pf[0]:pf[0],ty=isX?pf[1]:2*L-pf[1];testShot(atan2(ty-me.y,tx-me.x));};
tryRef(1,BR);tryRef(1,W-BR);tryRef(0,BR);tryRef(0,H-BR);
for(let i=0;i<walls.length;i++){const w=walls[i],l=w.x-BR,r=w.x+w.w+BR,t=w.y-BR,b=w.y+w.h+BR;if(me.x<l&&foe.x<l)tryRef(1,l);if(me.x>r&&foe.x>r)tryRef(1,r);if(me.y<t&&foe.y<t)tryRef(0,t);if(me.y>b&&foe.y>b)tryRef(0,b);}
if(sBest<520){
const off=(m.tick%3)*0.33;
for(let k=0;k<24;k++)testShot((k+off)*TAU/24);
if(missBest<75){const st=[0.1,0.04,0.015,0.005];for(let k=0;k<4;k++){const c=missAng;testShot(c+st[k]);testShot(c-st[k]);}}
}
fire=sBest>260||(m.stale>30&&sBest>140);
}
m.prevX=me.x;m.prevY=me.y;m.prevIce=myIce;m.prevCmd=ml;m.prevFree=clearPt(bestP1[0],bestP1[1],R+2);m.ldx=bestDx;m.ldy=bestDy;
return {dx:bestDx,dy:bestDy,angle:bestAng,fire};
}