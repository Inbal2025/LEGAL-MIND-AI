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
        f.src = 'https://www.youtube-nocookie.com/embed/' + b.getAttribute('data-yt') + '?autoplay=1&rel=0&modestbranding=1&playsinline=1';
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
})();
