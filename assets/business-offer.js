/* Six months free for businesses that sign up by January 15 (the holiday offer). Used by /business/ and /holiday/.
   It ends by itself after January 15, 2027 (Central time), and the pages go back to normal.
   Keep the date the same as mobile/convex/lib/holidayOffer.ts in whosout_app, which gives the free months.
   Load it after season.js, so ?at=2027-01-16T12:00 shows the pages as they'll look then. */
(function(){
var until=Date.parse('2027-01-16T06:00:00Z'),now=window.whosoutNow||Date.now;
window.whosoutBizOffer={until:until,now:now};
if(now()<until)document.documentElement.classList.add('biz-offer');
})();
