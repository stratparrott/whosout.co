// Invite links: whosout.co/join/CODE (404.html) or /join/?code=CODE.
// A 6-character code is a circle invite; an 8-character one (shown as Q485-VP2J)
// is a family invite from "Invite a parent" / "Invite a grandparent or sitter".
// No universal links yet, so we can't tell if the app is installed. First visit:
// offer "Open in Whosout" and the App Store side by side (no auto-open, which
// shows Safari's "address is invalid" alert when the app is missing). Once the
// app has opened from here, later visits open it straight away.
(function(){
  var m = location.pathname.match(/^\/join\/([A-Za-z2-9]{6}|[A-Za-z2-9]{4}-?[A-Za-z2-9]{4})\/?$/);
  var code = (m ? m[1] : new URLSearchParams(location.search).get('code') || '').toUpperCase().replace(/-/g, '');
  if (!/^([A-Z2-9]{6}|[A-Z2-9]{8})$/.test(code)) return;
  var family = code.length === 8;
  var shown = family ? code.slice(0, 4) + '-' + code.slice(4) : code;
  var app = 'parallel://join/' + code, KEY = 'whosout-has-app';
  var $ = function(id){ return document.getElementById(id); };
  var ua = navigator.userAgent, android = /Android/i.test(ua);
  var iphone = /iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);

  document.title = family ? 'You’re invited to join a family on Whosout' : 'You’re invited to a circle on Whosout';
  $('notfound').hidden = true;
  $('join').hidden = false;
  if (family) {
    $('invite-title').textContent = 'You’re invited to join a family on Whosout';
    $('invite-lede').textContent = 'Whosout shows your family where the kids’ friends are headed, so you can bring them along. Joining links your account to the family that invited you.';
    $('invite-label').textContent = 'Your family code';
    $('new-steps').innerHTML = '<li>Get the free app. We’ll copy your code as you go.</li>' +
      '<li>Create an account and tap <b>Join my family</b>.</li>' +
      '<li>Paste the code and you’re in. It works once, for 7 days.</li>';
    $('open-text').textContent = 'Open the app and the code is filled in for you.';
    $('noapp').innerHTML = 'Didn’t open? Whosout may not be on this phone yet. Get it above.';
    $('get-app').setAttribute('data-spot', 'family-invite');
  }
  document.querySelectorAll('.invite-code').forEach(function(el){ el.textContent = shown; });
  $('open').href = app;
  if (android) $('android').hidden = false;
  else if (!iphone) $('desktop').hidden = false;

  function remember(){ try { localStorage.setItem(KEY, '1'); } catch (e) {} }
  function known(){ try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function copy(){
    try { if (navigator.clipboard) return navigator.clipboard.writeText(shown); } catch (e) {}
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
