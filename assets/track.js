/* Counts taps on App Store buttons and links (whosout_app convex/appStoreClicks.ts).
   Sends only the page path, which button (data-spot, else its section) and the page's ?ref= tag. */
(function(){
var EP='https://expert-donkey-696.convex.site/app-store-click';
var ref=(new URLSearchParams(location.search).get('ref')||'').slice(0,40);
function send(spot){
var b=new URLSearchParams({page:location.pathname,spot:spot||'link'});if(ref)b.set('ref',ref);
try{if(navigator.sendBeacon&&navigator.sendBeacon(EP,b))return}catch(e){}
try{fetch(EP,{method:'POST',body:b,keepalive:true,mode:'no-cors'}).catch(function(){})}catch(e){}}
document.addEventListener('click',function(e){
var a=e.target.closest&&e.target.closest('a[href*="apps.apple.com"]');if(!a)return;
var s=a.closest('[id]');send(a.getAttribute('data-spot')||(s&&s.id))},true);
window.whosoutAppStoreClick=send;
})();
