/* Seasonal looks, on the visitor's own clock. Each turns itself on and off, then the pages go back
   to normal by themselves. Same dates as the app (mobile/src/lib/season.ts in whosout_app).
   - Winter holidays (assets/winter.css): Dec 20 through Dec 29, 2026.
   - New Year's (assets/new-year.css): Dec 30, 2026 through Jan 2, 2027. The homepage also has a
     ball drop at noon on Dec 31 (assets/new-year.js).
   To look at another moment, add it to the address: ?at=2026-12-31T11:59:45 */
(function(){
var real=Date.now(),at=(/[?&]at=([^&]+)/.exec(location.search)||[])[1],
start=at?+new Date(decodeURIComponent(at)):NaN;
if(isNaN(start))start=real;
window.whosoutNow=function(){return start+Date.now()-real};
var now=new Date(start),look='';
if(now>=new Date(2026,11,20)&&now<new Date(2026,11,30))look='winter';
else if(now>=new Date(2026,11,30)&&now<new Date(2027,0,3))look='new-year';
if(look)document.documentElement.classList.add(look);
})();
