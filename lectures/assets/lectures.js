/* Lectures & workshops: reel autoplay-when-visible + lecture dialog (YouTube loads only on click) */
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ICON = {
    muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4z"/></svg>',
    sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm11.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM13 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>'
  };

  document.querySelectorAll('.reel-box').forEach(function (box) {
    var v = box.querySelector('video'), mute = box.querySelector('.reel-mute'), pause = box.querySelector('.reel-pause'), big = box.querySelector('.reel-big');
    if (!v) return;
    var loaded = false, userPaused = reduce, visible = false;
    v.setAttribute('controlsList', 'nodownload noremoteplayback');
    v.disablePictureInPicture = true;
    box.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    function load() {
      if (loaded) return; loaded = true;
      v.querySelectorAll('source[data-src]').forEach(function (s) { s.src = s.getAttribute('data-src'); s.removeAttribute('data-src'); });
      v.load();
    }
    function sync() {
      var playing = !v.paused;
      pause.innerHTML = playing ? ICON.pause : ICON.play;
      pause.setAttribute('aria-label', playing ? 'עצירת הסרטון' : 'הפעלת הסרטון');
      mute.innerHTML = v.muted ? ICON.muted : ICON.sound;
      mute.setAttribute('aria-label', v.muted ? 'הפעלת הקול' : 'השתקת הקול');
      mute.setAttribute('aria-pressed', v.muted ? 'false' : 'true');
      box.classList.toggle('is-idle', !playing && userPaused);
    }
    function play() { load(); var p = v.play(); if (p && p.catch) p.catch(function () { userPaused = true; sync(); }); }
    v.addEventListener('play', sync); v.addEventListener('pause', sync); v.addEventListener('volumechange', sync);
    pause.addEventListener('click', function () { if (v.paused) { userPaused = false; play(); } else { userPaused = true; v.pause(); } });
    mute.addEventListener('click', function () { load(); v.muted = !v.muted; if (!v.muted && v.paused) { userPaused = false; play(); } });
    if (big) big.addEventListener('click', function () { userPaused = false; play(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { if (es[0].isIntersecting) load(); }, { rootMargin: '600px 0px' }).observe(box);
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
        if (visible && !userPaused) play(); else if (!visible && !v.paused) v.pause();
      }, { threshold: 0.35 }).observe(box);
    } else { load(); }
    sync();
  });

  var d = document.getElementById('lecbox');
  if (d && d.showModal) {
    var frame = d.querySelector('.lecbox-frame'), opener = null;
    function stop() { frame.innerHTML = ''; if (opener) { opener.focus(); opener = null; } }
    function close() { if (d.open) d.close(); }
    d.addEventListener('close', stop);
    d.addEventListener('click', function (e) { if (e.target === d) close(); });
    d.querySelector('.lecbox-x').addEventListener('click', close);
    document.querySelectorAll('.lec-open[data-yt]').forEach(function (b) {
      b.addEventListener('click', function () {
        opener = b;
        var f = document.createElement('iframe');
        f.src = (window.lmVid?lmVid(b.getAttribute('data-yt')):(window.lmVid?lmVid(b.getAttribute('data-yt')):'https://www.youtube-nocookie.com/embed/' + b.getAttribute('data-yt') + '?autoplay=1&rel=0&modestbranding=1&playsinline=1'));
        f.title = 'הרצאה של עו״ד אסף אברמזון בכנס עורכי הדין של פרו נדל״ן';
        f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
        frame.innerHTML = ''; frame.appendChild(f); d.showModal();
        d.querySelector('.lecbox-x').focus();
      });
    });
  }

  /* popup lead form */
  document.querySelectorAll('[data-open]').forEach(function (b) {
    var dlg = document.getElementById(b.getAttribute('data-open')); if (!dlg || !dlg.showModal) return;
    var x = dlg.querySelector('.lecform-x');
    function close() { if (dlg.open) dlg.close(); }
    b.addEventListener('click', function () { dlg.showModal(); var first = dlg.querySelector('input:not([tabindex="-1"])'); if (first) first.focus(); });
    if (x) x.addEventListener('click', close);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
    dlg.addEventListener('close', function () { b.focus(); });
  });

  /* cursor parallax on the media pair (desktop, motion allowed) */
  if (!reduce && window.matchMedia('(hover: hover)').matches) {
    document.querySelectorAll('.lmlec-media').forEach(function (m) {
      var r = m.querySelector('.lmlec-reel'), v = m.querySelector('.lmlec-vid'); if (!r || !v) return;
      m.setAttribute('data-tilt', '');
      var zone = m.closest('.lmlec') || m;
      zone.addEventListener('mousemove', function (e) {
        var b = m.getBoundingClientRect(), x = (e.clientX - (b.left + b.width / 2)) / b.width, y = (e.clientY - (b.top + b.height / 2)) / b.height;
        r.style.transform = 'rotateY(' + (-10 + x * 14) + 'deg) rotateX(' + (-y * 8) + 'deg) translateZ(14px)';
        v.style.transform = 'rotateY(' + (8 + x * 12) + 'deg) rotateX(' + (-y * 6) + 'deg)';
      });
      zone.addEventListener('mouseleave', function () { r.style.transform = ''; v.style.transform = ''; });
    });
  }

  /* enlarge the reel: big player with sound (button or click on the video) */
  (function () {
    var boxes = document.querySelectorAll('.reel-box'); if (!boxes.length) return;
    var d = document.createElement('dialog'); d.className = 'reelbox'; d.setAttribute('aria-label', 'הרצאה של עו״ד אסף אברמזון בלשכת עורכי הדין');
    d.innerHTML = '<button class="lecbox-x" type="button" aria-label="סגירת הסרטון"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg></button>'
      + '<video controls playsinline preload="none" controlsList="nodownload noremoteplayback" disablePictureInPicture><source src="/lectures/assets/asaf-reel.webm" type="video/webm"><source src="/lectures/assets/asaf-reel.mp4" type="video/mp4"></video>';
    document.body.appendChild(d);
    var big = d.querySelector('video'), small = null, opener = null;
    big.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    function open(box, btn) {
      small = box.querySelector('video'); opener = btn || null;
      if (small && !small.paused) small.pause();
      if (!d.showModal) { big.play(); return; }
      d.showModal(); big.currentTime = 0; big.muted = false; var p = big.play(); if (p && p.catch) p.catch(function () {});
    }
    function close() { if (d.open) d.close(); }
    d.addEventListener('close', function () { big.pause(); if (opener) opener.focus(); });
    d.addEventListener('click', function (e) { if (e.target === d) close(); });
    d.querySelector('.lecbox-x').addEventListener('click', close);
    boxes.forEach(function (box) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'reel-ctl reel-exp'; b.setAttribute('aria-label', 'הגדלת הסרטון עם קול');
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5v2H6v3H4zm11-5h5v5h-2V6h-3V4zM4 15h2v3h3v2H4v-5zm14 3v-3h2v5h-5v-2h3z"/></svg>';
      box.appendChild(b);
      b.addEventListener('click', function () { open(box, b); });
      var v = box.querySelector('video'); if (v) { v.style.cursor = 'zoom-in'; v.addEventListener('click', function () { open(box, b); }); }
      /* sound and big play open the large player (with sound) instead of playing in the small frame */
      ['.reel-mute', '.reel-big'].forEach(function (sel) { var x = box.querySelector(sel); if (x) x.addEventListener('click', function (e) { e.stopImmediatePropagation(); open(box, b); }, true); });
    });
  })();
})();
