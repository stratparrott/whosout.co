/* Winter holiday look (assets/winter.css). On from Dec 20, 2026 through Jan 3, 2027 on the
   visitor's own clock, then the pages go back to normal by themselves. Same dates as the app
   (mobile/src/lib/season.ts in whosout_app). To end it early, change the second date. */
(function(){
var now=new Date();
if(now>=new Date(2026,11,20)&&now<new Date(2027,0,4))document.documentElement.classList.add('winter');
})();
