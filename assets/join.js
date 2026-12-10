// Circle invite links: whosout.co/join/CODE (404.html) or /join/?code=CODE.
// No universal links yet, so we can't tell if the app is installed. First visit:
// offer "Open in Whosout" and the App Store side by side (no auto-open, which
// shows Safari's "address is invalid" alert when the app is missing). Once the
// app has opened from here, later visits open it straight away.
(function(){
  var m = location.pathname.match(/^\/join\/([A-Za-z2-9]{6})\/?$/);
  var code = (m ? m[1] : new URLSearchParams(location.search).get('code') || '').toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(code)) return;
  var app = 'parallel://join/' + code, KEY = 'whosout-has-app';
  var $ = function(id){ return document.getElementById(id); };
  var ua = navigator.userAgent, android = /Android/i.test(ua);
  var iphone = /iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);

  document.title = 'You’re invited to a circle on Whosout';
  $('notfound').hidden = true;
  $('join').hidden = false;
  document.querySelectorAll('.invite-code').forEach(function(el){ el.textContent = code; });
  $('open').href = app;
  if (android) $('android').hidden = false;
  else if (!iphone) $('desktop').hidden = false;

  function remember(){ try { localStorage.setItem(KEY, '1'); } catch (e) {} }
  function known(){ try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function copy(){
    try { if (navigator.clipboard) return navigator.clipboard.writeText(code); } catch (e) {}
    return Promise.reject();
  }

  // Tapping Open: if the page goes to the background, the app opened.
  function tryApp(){
    var left = false;
    function gone(){ if (document.hidden) { left = true; remember(); } }
    document.addEventListener('visibilitychange', gone);
    window.addEventListener('pagehide', gone);
    location.href = app;
    setTimeout(function(){
      document.removeEventListener('visibilitychange', gone);
      if (!left && !document.hidden) $('noapp').hidden = false;
    }, 2000);
  }
  $('open').addEventListener('click', function(e){ e.preventDefault(); tryApp(); });

  // Getting the app: copy the code first, so it can be pasted during setup.
  document.querySelectorAll('.get-app').forEach(function(a){
    a.addEventListener('click', function(e){
      e.preventDefault();
      var go = function(){ location.href = a.href; };
      copy().then(function(){ $('copied').hidden = false; setTimeout(go, 700); }, go);
    });
  });
  $('copy').addEventListener('click', function(){
    var b = this;
    copy().then(function(){ b.textContent = 'Copied'; setTimeout(function(){ b.textContent = 'Copy code'; }, 2000); });
  });

  if (known() && iphone) tryApp();
})();
