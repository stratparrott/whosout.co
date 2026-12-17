/* Counts visits and taps on App Store buttons and links (whosout_app convex/siteVisits.ts and appStoreClicks.ts).
   A visit sends only the page path, its ?ref= tag, the name of the site that linked here (like instagram.com)
   and whether it's the first page of this tab's visit (a flag kept in sessionStorage, never an id).
   A tap sends the page path, which button (data-spot, else its section) and the ?ref= tag. No cookies. */
(function(){
var API='https://expert-donkey-696.convex.site/';
var ref=(new URLSearchParams(location.search).get('ref')||'').slice(0,40);
function beacon(path,b){
try{if(navigator.sendBeacon&&navigator.sendBeacon(API+path,b))return}catch(e){}
try{fetch(API+path,{method:'POST',body:b,keepalive:true,mode:'no-cors'}).catch(function(){})}catch(e){}}
function send(spot){
var b=new URLSearchParams({page:location.pathname,spot:spot||'link'});if(ref)b.set('ref',ref);
beacon('app-store-click',b)}
if(!navigator.webdriver){
var first='1';try{if(sessionStorage.getItem('wo-visit'))first='0';else sessionStorage.setItem('wo-visit','1')}catch(e){}
var from='';try{from=document.referrer?new URL(document.referrer).hostname:''}catch(e){}
var v=new URLSearchParams({page:location.pathname,landing:first});if(ref)v.set('ref',ref);if(from&&from!==location.hostname)v.set('from',from);
beacon('site-visit',v)}
document.addEventListener('click',function(e){
var a=e.target.closest&&e.target.closest('a[href*="apps.apple.com"]');if(!a)return;
var s=a.closest('[id]');send(a.getAttribute('data-spot')||(s&&s.id))},true);
window.whosoutAppStoreClick=send;
})();
