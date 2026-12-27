/* Free signups through winter break, for PTAs, PTOs and schools. Used by /pta/ and /schools/portal/.
   It ends by itself after January 15, 2027 (Central time), and the pages go back to normal prices.
   Keep both dates the same as mobile/convex/lib/ptaOffer.ts in whosout_app, which gives the free time.
   Load it after season.js, so ?at=2027-01-16T12:00 shows the pages as they'll look then. */
(function(){
var until=Date.parse('2027-01-16T06:00:00Z'),now=window.whosoutNow?window.whosoutNow():Date.now();
if(now>=until)return;
window.whosoutPtaOffer={through:'2027-06-30',day:'June 30, 2027'};
document.documentElement.classList.add('pta-offer');
document.addEventListener('DOMContentLoaded',function(){
[].forEach.call(document.querySelectorAll('[data-offer-day]'),function(el){el.textContent=window.whosoutPtaOffer.day});
});
})();
