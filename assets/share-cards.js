/* whosout.co/share: "I'm on Whosout" picture cards.
   Each card is art (assets/share/<id>.jpg, 1080x1350) plus a box where we draw the circle name on a canvas.
   The name stays on this phone: it is drawn into the picture and the share text, never put in a link.
   Art source and slot positions: project files marketing/new-brand/share-cards (slots.json). */
(function(){
var CARDS={"ticket":{"x":134,"y":662,"w":600,"h":200,"fill":"transparent","ink":"#1F2A24","lab":"#6A4A00","stroke":"transparent","label":"TO MY CIRCLE","fallback":"to my circle on Whosout","alt":"Ticket: I'm on Whosout! Admit one family to my circle"},"park":{"x":76,"y":470,"w":928,"h":210,"fill":"#24655D","ink":"#FFFFFF","lab":"#FDC33F","stroke":"transparent","label":"JOIN MY CIRCLE ON WHOSOUT","fallback":"Come join my circle on Whosout!","alt":"You're in my park crew, with families at the park"},"ping":{"x":76,"y":470,"w":928,"h":210,"fill":"#FDC33F","ink":"#1F2A24","lab":"#24655D","stroke":"transparent","label":"JOIN MY CIRCLE","fallback":"Join my circle on Whosout","alt":"Next time we're out, you'll know, with Hoo looking through binoculars at round place icons"},"family":{"x":76,"y":590,"w":928,"h":210,"fill":"#FFFFFF","ink":"#24655D","lab":"#C4441A","stroke":"transparent","label":"COME FIND US IN MY CIRCLE","fallback":"Come find us on Whosout!","alt":"Our family's on Whosout, with a family of four"},"hoo":{"x":76,"y":590,"w":928,"h":210,"fill":"#FFFFFF","ink":"#24655D","lab":"#C4441A","stroke":"transparent","label":"JOIN MY CIRCLE","fallback":"Join my circle on Whosout","alt":"Want to come along? with Hoo the owl"},"winter":{"x":76,"y":470,"w":928,"h":210,"fill":"#FFFFFF","ink":"#24655D","lab":"#C4441A","stroke":"transparent","label":"COME ALONG · JOIN MY CIRCLE","fallback":"Join my circle on Whosout","alt":"Winter break? I'll ping you"}};
var TAG=window.WHOSOUT_REF||'share-img'; // a Hoo Crew family's own tag, else share-img
var LINK='https://whosout.co/get/?ref='+TAG, DROID='whosout.co/?ref='+TAG+'#notify';
var WINKY='"Winky Sans",system-ui,sans-serif', ONEST='Onest,system-ui,sans-serif';
var grid=document.getElementById('cards'), input=document.getElementById('circle-name');
if(!grid||!window.HTMLCanvasElement)return;

function clean(v){v=(v||'').replace(/\s+/g,' ').trim().replace(/\s*circle$/i,'').trim();return v.slice(0,36)}
function shareText(n){return 'I’m on Whosout! '+(n?'Join my '+n+' circle.':'Come join my circle.')+' Download it here and I’ll send you the invite: '+LINK+'\nOn Android? '+DROID}

// Biggest font size (down to min) where text wraps into at most maxLines lines of width w.
function fit(ctx,text,w,h,maxLines,size,min){
for(;size>=min;size-=2){ctx.font='800 '+size+'px '+WINKY;var words=text.split(' '),lines=[''],ok=true;
for(var i=0;i<words.length;i++){var t=lines[lines.length-1]?lines[lines.length-1]+' '+words[i]:words[i];
if(ctx.measureText(t).width<=w)lines[lines.length-1]=t;else if(lines[lines.length-1]&&lines.length<maxLines&&ctx.measureText(words[i]).width<=w)lines.push(words[i]);else{ok=false;break}}
if(ok&&lines.length*size*1.08<=h)return{size:size,lines:lines}}
ctx.font='800 '+min+'px '+WINKY;return{size:min,lines:[text]}}

function rrect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}

var art={};
function loadArt(id){return art[id]||(art[id]=new Promise(function(ok,no){var i=new Image();i.onload=function(){ok(i)};i.onerror=no;i.src='/assets/share/'+id+'.jpg?v=2'}))}
var fonts=document.fonts?Promise.all([document.fonts.load('800 80px "Winky Sans"'),document.fonts.load('700 28px Onest')]).catch(function(){}):Promise.resolve();

function draw(id,name){var s=CARDS[id];return Promise.all([loadArt(id),fonts]).then(function(r){
var c=document.createElement('canvas');c.width=1080;c.height=1350;var ctx=c.getContext('2d');ctx.drawImage(r[0],0,0,1080,1350);
var boxed=s.fill!=='transparent',px=boxed?44:0,py=boxed?30:4;
if(boxed){ctx.save();ctx.fillStyle='rgba(20,40,30,.22)';rrect(ctx,s.x,s.y+12,s.w,s.h,30);ctx.fill();ctx.restore();
ctx.fillStyle=s.fill;rrect(ctx,s.x,s.y,s.w,s.h,30);ctx.fill();ctx.lineWidth=5;ctx.strokeStyle=s.stroke;ctx.stroke()}
ctx.textBaseline='alphabetic';ctx.textAlign='left';var top=s.y+py,h=s.h-py*2,w=s.w-px*2;
if(name){ctx.fillStyle=s.lab;ctx.font='700 28px '+ONEST;ctx.fillText(s.label,s.x+px,top+26);top+=44;h-=44}
var f=fit(ctx,name||s.fallback,w,h,2,name?84:70,34);ctx.fillStyle=s.ink;ctx.font='800 '+f.size+'px '+WINKY;
var lh=f.size*1.08,y0=top+(h-lh*f.lines.length)/2+f.size*.82;
f.lines.forEach(function(l,i){ctx.fillText(l,s.x+px,y0+i*lh)});return c})}

function blob(c){return new Promise(function(ok){c.toBlob(ok,'image/jpeg',.9)})}
var canShareFiles=false;try{canShareFiles=!!(navigator.canShare&&navigator.canShare({files:[new File([''],'x.jpg',{type:'image/jpeg'})]}))}catch(e){}

var items=Object.keys(CARDS).map(function(id){
var fig=document.createElement('figure');fig.className='card-img';
fig.innerHTML='<img alt="" width="1080" height="1350" loading="lazy"><figcaption class="acts"></figcaption>';
var img=fig.querySelector('img'),acts=fig.querySelector('.acts');img.alt=CARDS[id].alt;img.src='/assets/share/'+id+'.jpg?v=2';
var it={id:id,img:img,url:null,blob:null};
if(canShareFiles){var sb=document.createElement('button');sb.type='button';sb.className='btn';sb.textContent='Share';acts.appendChild(sb);
sb.addEventListener('click',function(){var n=clean(input.value);var go=function(b){return navigator.share({files:[new File([b],'whosout-'+id+'.jpg',{type:'image/jpeg'})],text:shareText(n)})};
(it.blob?go(it.blob):render(it).then(function(){return go(it.blob)})).catch(function(){})})}
var save=document.createElement('a');save.className='btn'+(canShareFiles?' share':'');save.textContent='Save image';save.href='#';save.download='whosout-'+id+'.jpg';acts.appendChild(save);
save.addEventListener('click',function(e){if(!it.url){e.preventDefault();render(it).then(function(){save.href=it.url;save.click()})}});
it.save=save;grid.appendChild(fig);return it});

var gen=0;
function render(it){var g=gen;return draw(it.id,clean(input.value)).then(blob).then(function(b){if(g!==gen||!b)return;
if(it.url)URL.revokeObjectURL(it.url);it.blob=b;it.url=URL.createObjectURL(b);it.img.src=it.url;it.save.href=it.url})}
function renderAll(){gen++;items.forEach(function(it){it.blob=null;if(it.url){URL.revokeObjectURL(it.url);it.url=null}render(it)})}
var tm;input.addEventListener('input',function(){clearTimeout(tm);tm=setTimeout(renderAll,250)});
renderAll();
})();
