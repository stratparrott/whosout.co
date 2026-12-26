/* The homepage's Noon Year's Eve ball drop, for families who'll be asleep by midnight. On Dec 31 the
   ball comes down from 11 AM to noon on the visitor's clock, then fireworks and confetti. Does
   nothing outside New Year's (assets/season.js). Same timing as the app (mobile/src/lib/season.ts). */
(function(){
var root=document.documentElement,art=document.querySelector('.hero-art'),label=document.getElementById('eyebrow');
if(!root.classList.contains('new-year')||!art||!label)return;
var START=+new Date(2026,11,31,11),NOON=+new Date(2026,11,31,12),YEAR=+new Date(2027,0,1),EVE=+new Date(2026,11,31);
var LAST=10,STRETCH=.3; // the last ten seconds keep 30% of the trip, so you can see the ball fall
var TOP=27,LAND=176,now=window.whosoutNow;
var ball=art.querySelector('.ball'),num=art.querySelector('.countdown text'),hoo=art.querySelector('.hoo-ny');
var still=matchMedia('(prefers-reduced-motion: reduce)');

function progress(t){
var left=(NOON-t)/1000;
if(t<START)return 0;
if(left<=0)return 1;
return left>LAST?(3600-left)/(3600-LAST)*(1-STRETCH):1-left/LAST*STRETCH;
}
var timer,down=false,shown='';
function tick(first){
var t=now(),left=Math.ceil((NOON-t)/1000),on=t>=START&&t<NOON,counting=on&&left<=LAST;
// Slide to where the ball should be a second from now, so it touches down right at noon.
var p=progress(first||still.matches?t:t+1000);
ball.style.transform='translate(532px,'+(TOP+(LAND-TOP)*p)+'px)';
label.textContent=t<EVE?'Ball drop here Dec 31 at noon':t<START?'Ball drop here at noon':on?'Ball drops in '+Math.floor(left/60)+':'+('0'+left%60).slice(-2):t<YEAR?'Happy Noon Year!':'Happy New Year!';
art.classList.toggle('counting',counting);
if(counting&&num.textContent!==String(left)){num.textContent=left;num.classList.remove('pop');void num.getBoundingClientRect();num.classList.add('pop')}
if(t>=NOON&&!down){down=true;art.classList.add('ball-down');hoo.setAttribute('href','/assets/hoo-cheer-new-year.svg');if(!first&&t-NOON<60000)celebrate()}
if(t<YEAR)timer=setTimeout(tick,1000-t%1000);
}
tick(true);
// Phones pause timers in the background: catch up on the way back.
document.addEventListener('visibilitychange',function(){if(!document.hidden){clearTimeout(timer);tick(!down&&now()<NOON-LAST*1000)}});

/* Fireworks over the map and confetti down the first screen, for about ten seconds */
function celebrate(){
var c=document.createElement('canvas'),g=c.getContext('2d'),bits=[],W=root.clientWidth,H=Math.min(document.body.scrollHeight,scrollY+innerHeight),dpr=Math.min(2,devicePixelRatio||1);
var COL=['#FFC640','#F0709F','#8FD6C8','#FFFFFF','#B9A8FF','#FF8A6B'],PAPER=['#FFC640','#C2356B','#3F8570','#5B54A8','#FF8A6B'];
c.className='fireworks';c.setAttribute('aria-hidden','true');c.style.height=H+'px';c.width=W*dpr;c.height=H*dpr;
if(getComputedStyle(document.body).position==='static')document.body.style.position='relative';
document.body.appendChild(c);g.scale(dpr,dpr);
var b=art.getBoundingClientRect(),x0=b.left,y0=b.top+scrollY;
function burst(x,y,r,col,age){for(var k=0;k<2;k++)for(var i=0;i<20;i++){var a=i/20*6.283+k*.16,v=r*(k?1.15:2.1)*(.9+Math.random()*.2);bits.push({x:x,y:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,age:age||0,life:1.3+Math.random()*.35,col:COL[(col+k*2)%6],w:Math.max(1.6,r*.045)})}}
function aim(age){burst(x0+b.width*(.62+Math.random()*.34),y0+b.height*(.02+Math.random()*.34),Math.min(60,b.width*.14)*(.7+Math.random()*.6),Math.random()*6|0,age)}
function draw(p){
if(p.paper){var x=p.x+p.vx*p.age+Math.sin(p.age*3+p.r)*12,y=p.y+p.vy*p.age;
g.globalAlpha=Math.max(0,Math.min(1,(p.life-p.age)*2));g.fillStyle=p.col;g.save();g.translate(x,y);g.rotate(p.r+p.age*3);g.scale(1,Math.cos(p.age*5+p.r));g.fillRect(-p.w/2,-p.w,p.w,p.w*2);g.restore();return}
function at(s){s=Math.max(0,s);var e=(1-Math.exp(-2.6*s))/2.6;return[p.x+p.vx*e,p.y+p.vy*e+34*s*s]}
var q=at(p.age-.13),z=at(p.age);
g.globalAlpha=Math.max(0,Math.min(1,(1-p.age/p.life)*2));g.strokeStyle=p.col;g.lineWidth=p.w;g.lineCap='round';g.beginPath();g.moveTo(q[0],q[1]);g.lineTo(z[0],z[1]);g.stroke();
}
if(still.matches){for(var n=0;n<4;n++)aim(.28);bits.forEach(draw);setTimeout(function(){c.remove()},9000);return}
for(var i=0;i<Math.min(220,W/6+60);i++)bits.push({paper:1,x:Math.random()*W,y:scrollY-20-Math.random()*innerHeight*.6,vx:(Math.random()-.5)*50,vy:130+Math.random()*130,age:0,life:7,col:PAPER[i%5],r:Math.random()*6,w:5+Math.random()*4});
var last=performance.now(),run=0,next=0;
requestAnimationFrame(function frame(t){
var dt=Math.min(.05,Math.max(0,(t-last)/1000));last=t;run+=dt;next-=dt;
if(run<9&&next<=0){aim();next=.25+Math.random()*.3}
bits=bits.filter(function(p){p.age+=dt;return p.age<p.life});
g.clearRect(0,0,W,H);bits.forEach(draw);
if(run<9||bits.length)requestAnimationFrame(frame);else c.remove();
});
}
})();
