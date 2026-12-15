function decide(s,m){
// Compatibility for original contestants: keep moving without tracking an invisible foe.
if (!s.foe) return {dx:s.me.vx/150,dy:s.me.vy/150,angle:s.me.angle,fire:false};
let {me:a,foe:b,walls:w,zones:z,W,H}=s,P=Math.PI,D=Math.hypot,C=Math.cos,S=Math.sin,A=Math.atan2,L=Math.min,G=Math.max,F=Math.floor,
r=D(a.x-b.x,a.y-b.y),n=m.n=(m.n||0)+1;
function zone(x,y){
let k=0;
for(let q of z)if(x>=q.x&&x<=q.x+q.w&&y>=q.y&&y<=q.y+q.h)k|=q.type=="lava"?1:q.type=="ice"?2:4;
return k
}
function ok(x,y){
if(x<16||y<16||x>W-16||y>H-16)return false;
for(let q of w)if(x>q.x-16&&x<q.x+q.w+16&&y>q.y-16&&y<q.y+q.h+16)return false;
return true
}
if(!m.f){
let f=m.f=[[0,4,0,H,-1],[0,W-4,0,H,1],[1,4,0,W,-1],[1,H-4,0,W,1]];
for(let q of w){
let x=q.x-4,y=q.y-4,u=q.x+q.w+4,v=q.y+q.h+4;
f.push([0,x,y,v,1],[0,u,y,v,-1],[1,y,x,u,1],[1,v,x,u,-1])
}
let g=m.g=[];
for(let i=0;i<880;i++){
let x=18+i%40*23.7,y=18+F(i/40)*24;
g.push(ok(x,y)?[x,y,zone(x,y),[]]:null)
}
for(let i=0;i<880;i++)if(g[i])for(let j of [-41,-40,-39,-1,1,39,40,41]){
let p=g[i],q=g[i+j];
if(q&&D(p[0]-q[0],p[1]-q[1])<35&&ok((p[0]+q[0])/2,(p[1]+q[1])/2))p[3].push(i+j)
}
}
function ray(x,y,u,v,h,t){
let e=[],l=0;
for(;h<=2&&l<t;h++){
let d=t-l,k=-1;
for(let f of m.f){
let i=f[0],j=i?v:u;
if(j*f[4]<=0)continue;
let c=(f[1]-(i?y:x))/j;
if(c<.00001||c>d)continue;
let p=(i?x:y)+c*(i?u:v);
if(p>=f[2]&&p<=f[3])d=c,k=i
}
e.push([x,y,u,v,l,l+d,h]);
x+=u*d;y+=v*d;l+=d;
if(k<0)break;
if(k) v=-v;else u=-u
}
return e
}
let B=[];
for(let q of s.balls)for(let p of ray(q.x,q.y,q.vx/10,q.vy/10,q.bounces,9))if(!q.mine||p[6])B.push(p);
let vx=b.vx/10,vy=b.vy/10;
m.u=.55*(m.u||0)+.45*vx;m.v=.55*(m.v||0)+.45*vy;
let aim=A(b.y-a.y,b.x-a.x),best=-1e6,shot,clear=false;
function attack(f,k){
let x=b.x,y=b.y,t=r/40,u,v;
for(let i=0;i<4;i++){
x=b.x+k*m.u*t;y=b.y+k*m.v*t;
if(!ok(x,y)){
if(!ok(x,b.y))x=b.x;
if(!ok(x,y))y=b.y
}
u=(f&&!f[0]?2*f[1]-x:x)-a.x;
v=(f&&f[0]?2*f[1]-y:y)-a.y;
t=D(u,v)/40
}
if(t>29||t<.1)return;
let e=ray(a.x,a.y,u/t,v/t,0,t+.01),p=e[e.length-1],d=t-p[4];
if(p[5]<t-.01||D(p[0]+p[2]*d-x,p[1]+p[3]*d-y)>5)return;
if(!f)clear=true;
let score=100-3*t-6*p[6]-Math.abs(k-(n%7==0?.15:1))*L(12,D(m.u,m.v)*t/4);
if(score>best){
best=score;aim=A(v,u);shot=ray(a.x,a.y,u/t,v/t,0,9)
}
}
attack(null,1);attack(null,0);attack(null,.55);
let fire=a.cd<.001&&!a.locked;
if(fire)for(let i=0;i<m.f.length&&i<100;i++){
let f=m.f[i];
if(((f[0]?a.y:a.x)-f[1])*f[4]>=0)continue;
attack(f,1);attack(f,0)
}
fire=fire&&!!shot;
if(fire)for(let p of shot)if(p[6])B.push(p);
let g=m.g,goal=0,near=1e9;
for(let i=0;i<880;i++)if(g[i]){
let p=g[i],d=(p[0]-b.x)**2+(p[1]-b.y)**2;
if(d<near)near=d,goal=i
}
if(m.goal!==goal||!m.d){
m.goal=goal;
let d=m.d=Array(880).fill(1e6),q=[goal],inQ=Array(880).fill(0);
d[goal]=0;
for(let h=0;h<q.length&&h<4000;h++){
let i=q[h],p=g[i];inQ[i]=0;
if(!p)continue;
for(let j of p[3]){
let k=g[j][2],v=d[i]+(Math.abs(i-j)==1||Math.abs(i-j)==40?24:34)+(k&1?120:k&2?15:k&4?8:0);
if(v<d[j]){
d[j]=v;
if(!inQ[j])q.push(j),inQ[j]=1
}
}
}
}
let X=b.x,Y=b.y,low=1e9;
if(!clear||r>220){
for(let i=0;i<880;i++){
let p=g[i];if(!p)continue;
let x=p[0]-a.x,y=p[1]-a.y,d=D(x,y);
if(d>85||d<12)continue;
let c=m.d[i]+d*.78+(p[2]&1?130:0);
if(c>=low)continue;
let j=1;
for(;j<=6;j++)if(!ok(a.x+x*j/6,a.y+y*j/6))break;
if(j>6)low=c,X=p[0],Y=p[1]
}
}
if(n%24==1){
if(m.x!=null&&D(a.x-m.x,a.y-m.y)<48)m.st=n+15;
m.x=a.x;m.y=a.y
}
let side=(F(n/31)+F(n/73))%2?1:-1,
base=A(Y-a.y,X-a.x),top=-1e12,dx=0,dy=0;
for(let i=0;i<=24;i++){
let ang=base+i*P/12,u=i==24?0:C(ang),v=i==24?0:S(ang),x=a.x,y=a.y,
score=0,last=r,old=D(X-x,Y-y),hit=0;
for(let j=0;j<7;j++){
let k=zone(x,y),speed=k&2?9:15,
xx=x+speed*u,yy=y+speed*v;
if(!ok(xx,y))xx=x;
if(!ok(xx,yy))yy=y;
let dist=D(xx-b.x,yy-b.y);
if(dist<32)xx=x,yy=y,dist=last;
let mx=xx-x,my=yy-y,h=1-j*.105;
for(let p of B){
let l=G(j,p[4]),e=L(j+1,p[5]);
if(l>=e)continue;
let rx=x-p[0]-p[2]*(j-p[4]),ry=y-p[1]-p[3]*(j-p[4]),du=mx-p[2],dv=my-p[3],
t=G(l-j,L(e-j,-(rx*du+ry*dv)/(du*du+dv*dv+.001))),
d=D(rx+du*t,ry+dv*t);
if(d<20.6)score-=h*h*2200,hit++;
else if(d<39)score-=h*(39-d)*(j<2?3:1)
}
k=zone(xx,yy);
if(k&1)score-=h*105;
if(k&4)score-=h*(a.cd<.3?27:9);
if(k&2)score-=h*6;
let nd=D(X-xx,Y-yy),cross=((b.x-x)*my-(b.y-y)*mx)/G(1,last);
score+=h*((old-nd)*(clear&&r<155?.35:1.5)+side*cross*.34);
if(clear){
let danger=b.cd<=j*.1+.12&&!b.locked;
if(danger)score+=h*(Math.abs(cross)*.85-G(0,105-dist)*.23);
if(!danger||b.hp<=20&&fire)score+=h*(last-dist)*1.15;
if(dist<55&&danger&&a.hp<=b.hp)score-=h*35
}
if(m.st>n)score+=h*side*(my*C(base)-mx*S(base))*1.6;
if(!mx&&!my)score-=h*8;
x=xx;y=yy;old=nd;last=dist
}
score+=3*(u*(m.dx||0)+v*(m.dy||0));
if(score>top)top=score,dx=u,dy=v
}
m.dx=dx;m.dy=dy;
return {dx,dy,angle:aim,fire}
}