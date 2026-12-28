/* Tasks: the short how-to. It opens once, and again from More. Delete this file and its line in index.html if you don't want it. */
(function () {
  'use strict';
  var KEY = 'tasks.howto', at = 0, box = null;
  var STEPS = [
    ['Add', 'Tap + and write what you have to do. "Call Ram tomorrow" sets the day by itself.', 'today'],
    ['Do', 'Today shows only three. Finish them, and the next three open.', 'today'],
    ['Think', 'Blank is an empty page. Write anything.', 'blank'],
    ['Make it yours', 'This is sample data. Tap "Start empty" on top and write your own.', 'today']
  ];
  function seen() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function close() { try { localStorage.setItem(KEY, '1'); } catch (e) { /* cannot save: it opens again next time */ } if (box) box.remove(); box = null; if (location.hash === '#blank') location.hash = '#today'; }
  function el(tag, cls, text) { var x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; }
  function show() {
    var s = STEPS[at], last = at === STEPS.length - 1;
    if (!box) { box = el('div', 'howto'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'How to use Tasks'); document.body.appendChild(box); }
    box.textContent = '';
    box.appendChild(el('div', 'hn', (at + 1) + ' of ' + STEPS.length));
    box.appendChild(el('b', '', s[0]));
    box.appendChild(el('p', '', s[1]));
    var row = el('div', 'hr'), skip = el('button', 'hs', 'Skip'), next = el('button', 'hg', last ? 'Start' : 'Next');
    skip.onclick = close; next.onclick = function () { if (last) close(); else { at++; show(); } };
    if (!last) row.appendChild(skip); row.appendChild(next); box.appendChild(row);
    if (location.hash !== '#' + s[2]) location.hash = '#' + s[2];
  }
  window.TasksHowto = function () { at = 0; show(); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box) close(); });
  if (!seen()) setTimeout(window.TasksHowto, 500);
})();
