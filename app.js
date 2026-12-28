/* Tasks: the screens. Plain JavaScript, no framework, no build step.
   engine.js = the rules, data.js = saving and sample data, app.css = the look. */
(function () {
  'use strict';
  var root = document.getElementById('app');
  var S = { photos: {}, photoSig: '', newp: null, st: null, bmode: 'day', bview: 'people', bfilt: '', bmonth: null, done: null, view: 'today', cur: null, days: 1, board: null, showDone: false, toast: null,
            proj: null, sheet: null, focusNew: false, focusEd: false, loadErr: null, open: {}, order: [], link: null,
            later: false, sq: false, q: '', mi: 0, focusSin: false, add: false, addText: '', three: null, threeTimer: null, back: 'today', redraw: false, noClick: false };
  var D = null;

  var N = { notes: [], tabs: [], tab: null, menu: null, tadd: false, holdT: null, holdUntil: 0, loaded: false, bottom: null, timer: null, status: '', bad: false, saving: false, kept: true, keepIds: {}, keepT: null, quotaSaid: false, segs: null, pv: '', composing: false, refill: false, fresh: false, frame: null };
  var toastTimer = null, queue = Promise.resolve();

  var BE = window.TasksData, ONLINE = false;
  var TZ = window.TasksEngine.TZ;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function phone() { return window.innerWidth < 760; }
  function dt(day) { var p = day.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function addDays(day, n) { var d = dt(day); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function nice(day) { var d = dt(day); return WD[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MO[d.getUTCMonth()]; }

  var DAYW = { sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, weds: 3, wednesday: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6 };
  function dayWord(w, today) {
    if (w === 'today') return today;
    if (w === 'tomorrow' || w === 'tmr' || w === 'tmrw') return addDays(today, 1);
    if (!Object.prototype.hasOwnProperty.call(DAYW, w)) return null;
    var n = (DAYW[w] - dt(today).getUTCDay() + 7) % 7;
    return addDays(today, n || 7);
  }
  function projWord(w, projects) {
    var hash = w.charAt(0) === '#', n = hash ? w.slice(1) : w;
    if (!n) return null;
    for (var i = 0; i < projects.length; i++) if (String(projects[i].name).toLowerCase() === n) return projects[i].name;
    return null;
  }
  function parseAdd(text, today, projects) {
    var words = String(text || '').trim().split(/\s+/).filter(Boolean), day = null, brand = null;
    for (var n = 0; n < 2 && words.length > 1; n++) {
      var w = words[words.length - 1].toLowerCase().replace(/[.,!?]+$/, ''), d = day ? null : dayWord(w, today), p = brand ? null : projWord(w, projects || []);
      if (d) { day = d; words.pop(); } else if (p) { brand = p; words.pop(); } else break;
    }
    return { title: words.join(' '), day: day || today, brand: brand, hasDay: !!day };
  }
  function addHint(text) {
    var p = parseAdd(text, S.st.today, S.st.projects), t = S.st.today, h = !p.hasDay || p.day === t ? 'Today' : p.day === addDays(t, 1) ? 'Tomorrow' : WD[dt(p.day).getUTCDay()];
    return h + (p.brand ? ' · ' + p.brand : '');
  }
  function dayLabel(day) {
    var t = S.st.today;
    if (!day) return '';
    if (day === t) return 'Today';
    if (day === addDays(t, 1)) return 'Tomorrow';
    if (day < t) return '<span class="late">late · ' + nice(day) + '</span>';
    return nice(day);
  }
  function nameOf(p) {
    if (!p) return 'no one';
    for (var i = 0; i < S.st.people.length; i++) if (S.st.people[i].person === p) return S.st.people[i].name;
    return String(p).replace(/^team:/, '');
  }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function task(id) { for (var i = 0; i < S.st.tasks.length; i++) if (S.st.tasks[i].id === id) return S.st.tasks[i]; return null; }
  function mine() { return S.st.tasks.filter(function (t) { return t.owner === S.st.me; }); }
  function kidsOf(id) { return S.st.tasks.filter(function (t) { return t.parent === id; }); }
  var MAC = /Mac|iPhone|iPad/.test(navigator.platform || '');

  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
  var IC = {
    dots: svg('<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>'),
    moon: svg('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
    ringsun: svg('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>'),
    today: svg('<circle class="f" cx="12" cy="12" r="4"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>'),
    list: svg('<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>'),
    blank: svg('<path class="f" d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>'),
    projects: svg('<path class="f" d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    more: svg('<path class="dots" d="M5 12h.01M12 12h.01M19 12h.01"/>'),
    board: svg('<path d="M5 20v-7M12 20V5M19 20v-10"/>'),
    activity: svg('<path d="M3 12h4l3-7 4 14 3-7h4"/>'),
    tracker: svg('<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>'),
    agents: svg('<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9.5 13h.01M14.5 13h.01M3 13v2M21 13v2"/>'),
    habits: svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
    team: svg('<circle class="f" cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.4c2.1.8 3.5 2.8 3.5 5.6"/>'),
    cal: svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
    man: svg('<circle cx="12" cy="7.75" r="3.5"/><path d="M5 19.75c0-3.6 3.1-6 7-6s7 2.4 7 6"/>'),
    bin: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    out: svg('<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>'),
    copy: svg('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    share: svg('<path d="M12 15V4M8 8l4-4 4 4M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    up: svg('<path d="M6 14l6-6 6 6"/>'),
    dn: svg('<path d="M6 10l6 6 6-6"/>')
  };

  var PAL = ['#5b8def', '#3fae7a', '#c9a23a', '#8e7cf0', '#3fb5c4', '#c46fb8'];
  function projColor(name) {
    for (var k = 0; k < S.st.projects.length; k++) if (S.st.projects[k].name === name) return PAL[k % PAL.length];
    var h = 0; for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0; return PAL[h % PAL.length];
  }

  function initial(name) { var c = String(name || '').replace(/[\uD800-\uDFFF\u2000-\u2BFF\uFE0F\s]/g, ''); return c ? c.charAt(0).toUpperCase() : '?'; }

  function robot(p) { return /^robot\b/i.test(p.name || '') || /(^|:)robot$/i.test(p.person || ''); }
  function team() { return S.st.people.filter(function (p) { return !robot(p); }); }

  var LOCK = 'Finish the three first.';
  function isLock(msg) { return /^Finish the /.test(String(msg || '')); }
  function toast(text, undo, label, ms, key) {
    S.toast = { text: text, undo: undo || null, label: label || 'Undo', key: !!key };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { S.toast = null; render(); }, ms || (undo ? 5000 : 4000));
  }

  function door(id) { toast(LOCK, function () { op({ op: 'tick', id: id, force: true }); }, 'Already done', 6000); }

  var SAID = { add: 'Task added.', tick: 'Done.', untick: 'Not done.', move: 'Moved.', edit: 'Changed.',
               remove: 'Task deleted.', indent: 'Moved in.', outdent: 'Moved out.' };
  function undo() { S.toast = null; op({ op: 'undo' }, function () { toast('Undone.'); }); }

  function op(body, after, failed) {
    queue = queue.then(function () {
      return BE.op(body).then(function (r) {
        var old = S.st;
        S.st = r.state;
        if (r.round_done && S.view === 'today') three(old); else clearThree();
        if (SAID[body.op] && (phone() || body.op === 'remove')) toast(SAID[body.op], undo, 'Undo', 5000, true);
        if (after) after(r);
        render();
      }, function (e) { toast(e.message); render(); if (failed) failed(e); });
    });
    return queue;
  }

  function clearThree() { clearTimeout(S.threeTimer); S.three = null; }
  function three(old) {
    var ts = old.tasks.filter(function (t) { return t.star && t.owner === old.me && !t.parent; }).map(function (t) {
      var c = {}; for (var k in t) c[k] = t[k];
      c.done = true; c.locked = false; return c;
    });
    clearTimeout(S.threeTimer);
    if (!ts.length) { S.three = null; return; }
    S.three = { tasks: ts };
    S.threeTimer = setTimeout(function () { S.three = null; render(); }, 2500);
  }

  function meta(t, o) {
    var m = [];
    if (o.lat) { if (t.brand) m.push(esc(t.brand)); m.push(t.day ? nice(t.day) : 'No day'); }
    else {
      if (o.day) { if (t.day) m.push(dayLabel(t.day)); }
      else if (o.blk === 'today' && !t.done && t.day && t.day < S.st.today) m.push('<span class="late">' + lateWords(t) + '</span>');
      else if (t.day && t.day < S.st.today && !t.done) m.push('<span class="late">late · ' + nice(t.day) + '</span>');
      if (t.brand && !o.noBrand) m.push(esc(t.brand));
    }
    if (t.by !== t.owner && t.owner && !o.noFrom) m.push(t.by === S.st.me ? 'for ' + esc(nameOf(t.owner)) : 'from ' + esc(nameOf(t.by)));
    return m.join(' · ');
  }
  function lateWords(t) {
    if (!t.day) return 'late';
    var n = Math.round((dt(S.st.today) - dt(t.day)) / 86400000);
    return n > 0 ? n + (n === 1 ? ' day late' : ' days late') : 'late';
  }
  function row(t, o) {
    o = o || {};
    var cur = o.edit && S.cur === t.id, sub = !!o.sub;
    var who = '';
    if (o.who) who = t.owner ? av(t.owner) : '<span class="noone">no one</span>';
    var title = cur ? '<input class="ed" data-id="' + t.id + '" value="' + esc(t.title) + '" maxlength="200" aria-label="Task">'
                    : esc(t.title);
    var m = sub ? '' : meta(t, o);
    var ks = sub ? [] : kidsOf(t.id), n = '';
    if (ks.length) {
      var txt = ks.filter(function (k) { return k.done; }).length + '/' + ks.length;
      n = o.fold ? '<button class="kn" data-act="kids" data-id="' + t.id + '" aria-label="Sub tasks ' + txt + '"><span>' + txt + '</span></button>'
                 : '<span class="kn"><span>' + txt + '</span></span>';
    }
    var lk = t.locked && !t.done;
    var cbx = '<span class="cb' + (t.done ? ' tick' : '') + (lk ? ' lk' : '') + '">' + (t.done ? '✓' : '') + '</span>';
    var hit = o.still ? '<span class="hit">' + cbx + '</span>'
      : '<button class="hit" data-act="' + (t.done ? 'untick' : lk ? 'locked' : 'tick') + '" data-id="' + t.id + '" aria-label="' + (t.done ? 'Not done' : lk ? 'Locked' : 'Done') + '">' + cbx + '</button>';
    return '<div class="row' + (t.done ? ' done' : '') + (cur ? ' cur' : '') + (lk ? ' locked' : '') + (sub ? ' subt' : '') + (o.cls ? ' ' + o.cls : '') + '" data-row="' + t.id + '">' + hit +
      '<div class="g"' + (o.edit ? ' data-act="sel" data-id="' + t.id + '"' : '') + '><div class="t">' + title + '</div>' +
      (phone() ? '' : n) + (m ? '<div class="m">' + m + '</div>' : '') + '</div>' + (phone() ? n : '') + who + '</div>' + (cur ? pick(t) : '');
  }

  function block(t, o, open) {
    var h = row(t, o);
    if (open) h += kidsOf(t.id).map(function (k) { return row(k, { edit: o.edit, sub: true, still: o.still }); }).join('');
    if (o.blk) h = '<div class="blk' + (o.blk === 'box' || o.blk === 'wait' || o.blk === 'later' ? ' dr' : '') + (S.cur === t.id ? ' cur' : '') +
      '" data-blk="' + t.id + '" data-zone="' + o.blk + '">' + h + '</div>';
    return h;
  }

  function pick(t) {
    var bin = '<span class="sp"></span><button class="ic" data-act="remove" data-id="' + t.id + '" aria-label="Delete" title="Delete">' + IC.bin + '</button>';
    if (t.parent) return '<div class="pick"><div class="acts"><button class="dq" data-act="outdent" data-id="' + t.id + '">Move out</button>' + bin + '</div></div>';
    var td = S.st.today, tm = addDays(td, 1);
    var chip = function (label, day) {
      var on = t.day === day;
      return '<button class="dq' + (on ? ' on' : '') + '" data-act="day" data-id="' + t.id + '" data-day="' + (on ? '' : day) + '" aria-pressed="' + on + '">' + label + '</button>';
    };
    var people = team().map(function (p) {
      return '<option value="' + esc(p.person) + '"' + (p.person === t.owner ? ' selected' : '') + '>' + (p.person === S.st.me ? 'Me' : esc(p.name)) + '</option>';
    }).join('');
    if (!t.owner) people = '<option value="" selected>no one</option>' + people;
    var brands = '<option value="">No project</option>' + S.st.projects.map(function (p) {
      return '<option value="' + esc(p.name) + '"' + (p.name === t.brand ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    }).join('') + (!S.st.guest ? '<option value="__new_project__">New project...</option>' : '');
    var custom = !!t.day && t.day !== td && t.day !== tm;
    var other = t.owner && t.owner !== S.st.me;
    var who = IC.man + (other ? '<span class="who">' + esc(initial(nameOf(t.owner))) + '</span>' : '');
    return '<div class="pick"><div class="acts">' + chip('Today', td) + chip('Tomorrow', tm) +
      '<span class="icw"><span class="ic' + (custom ? ' on' : '') + '">' + IC.cal + '</span>' +
      '<input type="date" class="dp ov" data-act="pickday" data-ch="date" data-id="' + t.id + '" value="' + esc(t.day || '') + '" aria-label="Pick day' + (custom ? ': ' + nice(t.day) : '') + '" title="Pick day"></span>' +
      '<span class="icw"><span class="ic' + (other ? ' on pair' : '') + '">' + who + '</span>' +
      '<select class="ov" data-ch="owner" data-id="' + t.id + '" aria-label="Who: ' + esc(t.owner ? (other ? nameOf(t.owner) : 'me') : 'no one') + '" title="Who">' + people + '</select></span>' +
      '<span class="icw"><span class="ic' + (t.brand ? ' tint' : '') + '"' + (t.brand ? ' style="color:' + projColor(t.brand) + '"' : '') + '>' + IC.projects + '</span>' +
      '<select class="ov" data-ch="brand" data-id="' + t.id + '" aria-label="Project: ' + esc(t.brand || 'none') + '" title="Project">' + brands + '</select></span>' +
      bin + '</div></div>';
  }
  function sec(a, b, cls, attr) { return '<div class="sec' + (cls ? ' ' + cls : '') + '"' + (attr || '') + '><span>' + a + '</span><span>' + (b || '') + '</span></div>'; }
  function head(title, sub, add) {
    if (phone()) return '<div class="hd sm"><h1>' + title + '</h1>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>';
    var h = '<h1>' + title + '</h1>' + (sub ? '<div class="sub">' + sub + '</div>' : '');
    if (!add) return h;
    return '<div class="hrow"><div>' + h + '</div><button class="addt" data-act="add" aria-expanded="' + !!S.add + '">+ Add task</button></div>' + (S.add ? quick() : '');
  }

  function qhint(text) { return addHint(text) + (phone() ? '' : ' · Enter = add · Esc = close'); }
  function quick() {
    var inProj = S.view === 'project' && S.proj;
    return '<div class="qa" id="qa"><input class="qin" id="qin" maxlength="200" placeholder="' + (inProj ? 'Add a task to ' + esc(S.proj) : 'Add a task') + '" aria-label="New task" enterkeyhint="done" autocomplete="off">' +
      '<span class="go" id="qhint">' + esc(qhint(S.addText || '')) + '</span></div>';
  }
  function boxOf(list) { return list.filter(function (t) { return t.star && t.owner === S.st.me && !t.parent; }); }

  function dateHead() {
    if (phone()) return '<div class="hd sm tdh"><div class="tdate">' + nice(S.st.today) + '</div></div>';
    return '<div class="hrow tdh"><div class="tdate">' + nice(S.st.today) + '</div><button class="addt" data-act="add" aria-expanded="' + !!S.add + '">+ Add task</button></div>' + (S.add ? quick() : '');
  }
  function viewToday() {
    var st = S.st, th = S.three, h = dateHead();
    var ts = th ? th.tasks : boxOf(st.tasks);
    if (ts.length) h += '<div class="list tl tcard tday">' + ts.map(function (t) { return block(t, { fold: true, still: !!th, edit: !th, blk: 'today' }, S.open[t.id]); }).join('') + '</div>';
    else h += '<div class="msg">Nothing for today.<span>Add a task with +, or pick one in List.</span></div>';
    if (th) {
      var next = boxOf(st.tasks).length;
      h += '<div class="win">' + (next ? 'Three done. The next three open now.' + (st.waiting ? '<span>' + st.waiting + ' waiting</span>' : '') : 'Three done.') + '</div>';
    } else if (st.waiting) h += '<a class="priv" data-act="gowait" role="button" tabindex="0">' + st.waiting + ' more waiting <span class="chev">›</span></a>';
    return h;
  }

  function viewList() {
    var st = S.st, me = st.me, td = st.today;
    var my = st.tasks.filter(function (t) { return t.owner === me && !t.parent; });
    var box = my.filter(function (t) { return t.star; });
    var wait = my.filter(function (t) { return !t.star && !t.done && t.day && t.day <= td; });
    var later = my.filter(function (t) { return !t.star && !t.done && (!t.day || t.day > td); });
    var done = st.tasks.filter(function (t) {
      return !t.parent && !t.star && t.done && t.done_day === td && t.owner === me;
    });
    S.order = box.concat(wait, later).map(function (t) { return t.id; });
    var line = function (zone, o) { return function (t) { var x = { edit: true, blk: zone }; for (var k in o) x[k] = o[k]; return block(t, x, true); }; };
    var h = head('List', '', true);
    h += '<div class="box tl" data-zone="box">' + (box.length ? box.map(line('box', {})).join('') : '<div class="bx">Drag a task here.</div>') + '</div>';
    h += '<div class="wt tl" data-zone="wait">' + wait.map(line('wait', { cls: 'wait' })).join('') + '</div>';
    var rest = done.map(function (t) { return block(t, { edit: true, blk: 'oth', cls: 'lat', fold: true }, S.open[t.id]); }).join('');
    h += '<div class="oth tl">' + rest + '</div>';
    if (st.later) {
      h += '<div class="fl" data-act="later" role="button" tabindex="0" aria-expanded="' + !!S.later + '"><span class="x">' + st.later + ' for later</span><span class="chev' + (S.later ? ' down' : '') + '">›</span></div>';
      if (S.later) h += '<div class="later tl">' + later.map(line('later', { cls: 'lat', lat: true })).join('') + '</div>';
    }
    return h;
  }

  function nAt(id) { for (var i = 0; i < N.notes.length; i++) if (N.notes[i].id === id) return N.notes[i]; return null; }
  function genId() { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  function nowSec() { return Date.now() / 1000; }
  function dayOf(sec) { return new Date((sec + TZ) * 1000).toISOString().slice(0, 10); }
  function stampOf(sec) { return new Date((sec + TZ) * 1000).toISOString().slice(11, 16); }

  var KEYB = ' spellcheck="true" autocapitalize="sentences" autocorrect="on" enterkeyhint="enter" inputmode="text"';

  function inView(n) { return N.tab === null ? n.tab === null : n.tab === N.tab; }
  function tabName(id) { if (id === null || id === undefined) return ''; for (var i = 0; i < N.tabs.length; i++) if (N.tabs[i].id === id) return N.tabs[i].name; return ''; }
  var SEP = '\n\n';
  function norm(t) { return String(t == null ? '' : t).replace(/\r\n?/g, '\n'); }
  function box() { return document.getElementById('notes'); }

  function pageNotes() { return N.notes.filter(function (n) { return inView(n) && n.id !== N.bottom && n.text.trim() !== ''; }); }
  function buildPage() {
    var segs = [], t = '', b = N.bottom ? nAt(N.bottom) : null;
    if (b && !inView(b)) b = null;
    pageNotes().forEach(function (n) { segs.push({ id: n.id, len: n.text.length }); t += n.text + SEP; });
    segs.push({ id: b ? b.id : null, len: b ? b.text.length : 0 });
    return { text: t + (b ? b.text : ''), segs: segs };
  }

  function pageFits(el) {
    if (!N.segs || el.value !== N.pv) return false;
    var at = 0, has = {}, L = N.segs.length;
    for (var i = 0; i < L; i++) {
      var g = N.segs[i], n = g.id ? nAt(g.id) : null, part = N.pv.slice(at, at + g.len);
      if (g.id ? !n || !inView(n) || n.text !== part : part !== '') return false;
      has[g.id] = 1; at += g.len + (i < L - 1 ? SEP.length : 0);
    }
    return at === N.pv.length && pageNotes().every(function (n) { return has[n.id]; });
  }
  function segStart(id) { for (var i = 0, at = 0; i < (N.segs || []).length; i++) { if (N.segs[i].id === id) return at; at += N.segs[i].len + SEP.length; } return -1; }
  function whereIs(pos) {
    for (var i = 0, at = 0; i < N.segs.length; i++) { var g = N.segs[i]; if (pos <= at + g.len || i === N.segs.length - 1) return { id: g.id, off: Math.max(0, Math.min(g.len, pos - at)) }; at += g.len + SEP.length; }
    return { id: null, off: 0 };
  }

  function fillPage(el) {
    if (N.composing) { N.refill = true; return; }
    if (pageFits(el)) return;
    var on = document.activeElement === el && N.segs && el.value === N.pv, a = null, b = null, y = 0;
    if (on) { a = whereIs(el.selectionStart); b = whereIs(el.selectionEnd); y = lineY(el, el.selectionStart).y - el.scrollTop; }
    var top = el.scrollTop, p = buildPage();
    el.value = p.text; N.pv = p.text; N.segs = p.segs;
    if (on) {
      var back = function (w) { var s0 = segStart(w.id); return s0 < 0 ? p.text.length : s0 + w.off; }, s = back(a);
      try { el.setSelectionRange(s, Math.max(s, back(b))); } catch (x) {  }
      el.scrollTop = lineY(el, s).y - y;
    } else el.scrollTop = top;
  }

  function typed(el) {
    var old = N.pv, v = el.value, S0 = N.segs;
    if (!S0 || v === old) return;
    var car = el.selectionEnd == null ? v.length : el.selectionEnd, tail = v.length - car, a = 0;
    if (tail > old.length || old.slice(old.length - tail) !== v.slice(car)) { tail = 0; while (tail < Math.min(old.length, v.length) && old.charCodeAt(old.length - 1 - tail) === v.charCodeAt(v.length - 1 - tail)) tail++; }
    var lim = Math.min(old.length, v.length) - tail;
    while (a < lim && old.charCodeAt(a) === v.charCodeAt(a)) a++;
    var b = old.length - tail, d = v.length - old.length, L = S0.length, st = [], at = 0, i, j;
    for (i = 0; i < L; i++) { st.push(at); at += S0[i].len + SEP.length; }
    var end = function (k) { return st[k] + S0[k].len; };
    for (i = L - 1; i > 0 && st[i] > a; i--) {  }
    for (j = i; j < L - 1 && end(j) < b; j++) {  }
    if (i < L - 1 && a > end(i) && j === i) j = i + 1;
    var text = v.slice(st[i], end(j) + d), keep = i;
    if (j > i && a === st[i] && b === st[j] && d === a - b) keep = j;
    for (var k = i; k <= j; k++) if (k !== keep && S0[k].id) setText(nAt(S0[k].id), '');
    var id = S0[keep].id, n = id ? nAt(id) : null;
    if (j === L - 1 && keep !== j) N.bottom = null;
    if (n) setText(n, text);
    else if (text) {
      n = { id: genId(), tab: N.tab, text: '', created: nowSec(), at: 0, base: null, dirty: true };
      N.notes.push(n); N.bottom = id = n.id; setText(n, text);
    }
    N.segs = S0.slice(0, i).concat([{ id: id, len: text.length }], S0.slice(j + 1)); N.pv = v;
  }
  function setText(n, t) { if (!n || n.text === t) return; n.text = t; n.dirty = true; n.stop = false; scheduleKeep(n.id); }
  function resultsHTML() {
    var q = String(S.q || '').toLowerCase(), res = N.notes.filter(function (n) { return n.text.toLowerCase().indexOf(q) >= 0; }).reverse().slice(0, 300);
    if (!res.length) return '';
    return res.map(function (n, i) {
      var txt = n.text, low = txt.toLowerCase(), out = '', p = 0, at = low.indexOf(q);
      while (at >= 0) { out += esc(txt.slice(p, at)) + '<mark' + (i === S.mi ? ' class="cur"' : '') + '>' + esc(txt.slice(at, at + q.length)) + '</mark>'; p = at + q.length; at = low.indexOf(q, p); }
      out += esc(txt.slice(p));
      return '<div class="bres' + (i === S.mi ? ' cur' : '') + '" data-act="nres" data-id="' + esc(n.id) + '"><div class="bdate">' + esc(tabName(n.tab) + ' · ' + nice(dayOf(n.created)) + ' ' + stampOf(n.created)) + '</div><div class="btext">' + out + '</div></div>';
    }).join('');
  }

  function tabRowHTML() { return '<div id="btabwrap">' + tabRowInner() + '</div>'; }
  function tabRowInner() {
    if (S.sq) return searchLineHTML();
    var words = N.tabs.map(function (t) {
        var on = N.tab === t.id;
        if (N.tren === t.id) return '';
        return '<button type="button" class="btab' + (on ? ' on' : '') + '" data-act="tabopen" data-tab="' + esc(t.id) + '" data-hold="tab" aria-pressed="' + on + '">' + esc(t.name) + '</button>';
      }).join('');

    var field = N.tadd ? '<input id="tin" class="tin tinrow" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="New tab name" placeholder="Tab name">' : '';
    var rename = N.tren ? (function () { var rt = N.tabs.filter(function (x) { return x.id === N.tren; })[0]; return rt ? '<input id="tren" class="tin tinrow" data-tab="' + esc(rt.id) + '" maxlength="24" value="' + esc(rt.name) + '" autocomplete="off" aria-label="Rename tab">' : ''; })() : '';
    return '<div class="btabs' + (N.tadd || N.tren ? ' kbfield' : '') + '" id="btabrow" role="tablist" aria-label="Tabs">' +
      '<div class="btabscroll" id="btabscroll">' + words + '</div>' + field + rename +
      '<button type="button" class="bicon" data-act="tadd" aria-label="Add a tab" aria-expanded="' + N.tadd + '">' + IC.plus + '</button>' +
      '<button type="button" class="bicon bsearch" data-act="search" aria-label="Search">' + IC.search + '</button></div>' + menuHTML();
  }
  function searchLineHTML() {
    return '<div class="btabs btabs-search kbfield" id="btabrow"><span class="srow">' + IC.search + '</span>' +
      '<input id="sin" class="sin" type="search" autocomplete="off" spellcheck="false" placeholder="Search" aria-label="Search all tabs" value="' + esc(S.q) + '">' +
      '<span class="scnt" id="scnt" aria-live="polite"></span>' +
      '<button type="button" class="bicon" data-act="sprev" aria-label="Previous match">' + IC.up + '</button>' +
      '<button type="button" class="bicon" data-act="snext" aria-label="Next match">' + IC.dn + '</button>' +
      '<button type="button" class="bicon" data-act="sclose" aria-label="Close search">' + IC.x + '</button></div>';
  }

  function menuHTML() {
    var m = N.menu; if (!m) return '';
    var pos = m.top != null ? 'top:' + Math.max(8, m.top) + 'px' : 'bottom:' + Math.max(8, m.bottom || 120) + 'px';
    var at = 'style="' + pos + ';left:' + Math.max(8, Math.min(m.x || 8, (window.innerWidth || 400) - 200)) + 'px;max-height:' + Math.max(120, m.maxH || 400) + 'px;overflow-y:auto"';
    if (m.kind === 'tab') {
      return '<div class="bmenu" id="bmenu" role="menu" ' + at + '><button type="button" class="bmi" role="menuitem" data-act="tmrename" data-id="' + esc(m.id) + '">Rename</button>' +
        '<button type="button" class="bmi" role="menuitem" data-act="tmdelete" data-id="' + esc(m.id) + '">Delete</button>' +
        (N.tabs.length > 1 && selNotes().length ? '<button type="button" class="bmi" role="menuitem" data-act="tmmove">Move note</button>' : '') + '</div>';
    }
    if (m.kind === 'note') {
      var items = N.tabs.filter(function (t) { return t.id !== N.tab; }).map(function (t) { return '<button type="button" class="bmi" data-act="mvto" data-to="' + esc(t.id) + '">' + esc(t.name) + '</button>'; }).join('');
      return '<div class="bmenu" id="bmenu" role="menu" ' + at + '><div class="bmh">Move to</div>' + items + '</div>';
    }
    if (m.kind === 'confirm') {
      var others = N.tabs.filter(function (t) { return t.id !== m.id; });
      var opts = others.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name) + '</option>'; }).join('');
      return '<div class="bconfirm" id="bconfirm" role="dialog" aria-label="Delete tab"><div class="bct">Delete "' + esc(tabName(m.id)) + '"?</div>' +
        '<div class="bcs">' + (others.length ? 'Move its notes to: <select id="bmoveto" class="bsel">' + opts + '</select>. Nothing is erased.' : 'Its notes go back to the plain page. Nothing is erased.') + '</div>' +
        '<div class="bcb"><button type="button" class="bmi" data-act="tmcancel">Cancel</button>' +
        '<button type="button" class="bmi bdanger" data-act="tmconfirm" data-id="' + esc(m.id) + '">Delete</button></div></div>';
    }
    return '';
  }
  function viewBlank() {
    if (N.tabs.length && !N.tabs.some(function (t) { return t.id === N.tab; })) N.tab = N.tabs[0].id;
    var q = !!(S.sq && String(S.q || '').trim());
    return '<div class="blankwrap"><div class="bscroll" id="bscroll"' + (q ? '' : ' hidden') + '>' + (q ? resultsHTML() : '') + '</div>' +
      '<textarea class="notes page" id="notes"' + KEYB + ' aria-label="Notes"' + (N.loaded ? '' : ' disabled') + (q ? ' hidden' : '') + '></textarea>' +
      '<div class="nstat' + (N.bad ? ' bad' : '') + '" id="nstat">' + esc(N.status) + '</div>' + tabRowHTML() + '</div>';
  }
  function paintList() { var el = box(); if (el && N.loaded) fillPage(el); }

  function selNotes() {
    var el = box(), out = [], at = 0; if (!el || !N.segs || el.value !== N.pv) return out;
    N.segs.forEach(function (g) { if (g.id && g.len && el.selectionStart <= at + g.len && el.selectionEnd >= at) out.push(g.id); at += g.len + SEP.length; });
    return out;
  }

  function menuAt(kind, id, x, top, bottom) {
    var vh = window.innerHeight || 800, m = { kind: kind, id: id, x: x };
    var est = kind === 'note' ? (N.tabs.length + 1) * 44 + 40 : 140;
    if (top - 14 >= Math.min(est, 260)) { m.bottom = vh - top + (kind === 'note' ? 8 : 6); m.maxH = top - 16; }
    else { m.top = (kind === 'note' ? top : bottom) + (kind === 'note' ? 8 : 6); m.maxH = vh - m.top - 12; }
    return m;
  }

  function keepFields() {
    var a = document.activeElement;
    if (a && (a.id === 'tin' || a.id === 'tren' || a.id === 'sin' || a.id === 'npname')) return { id: a.id, tab: a.getAttribute('data-tab'), v: a.value, s: a.selectionStart, e: a.selectionEnd };
    var t = document.getElementById('tin') || document.getElementById('tren') || document.getElementById('npname');
    return t ? { id: t.id, tab: t.getAttribute('data-tab'), v: t.value, s: t.value.length, e: t.value.length, focus: false } : null;
  }
  function restoreFields(k) {
    if (!k) return;
    var el = document.getElementById(k.id); if (!el) return;
    if (k.id === 'tren' && k.tab !== N.tren) return;
    el.value = k.v;
    if (k.focus !== false) { el.focus(); try { el.setSelectionRange(k.s, k.e); } catch (x) {  } }
  }
  function paintTabRow() {
    var w = document.getElementById('btabwrap');
    if (!w) return render();
    var k = keepFields(), sig = JSON.stringify(N.tabs);
    if (N.loaded && ONLINE && sig !== N.tabSig) { N.tabSig = sig; writeIndex(); }
    w.outerHTML = tabRowHTML();
    restoreFields(k);
    var strip = document.getElementById('btabscroll'), on = strip && strip.querySelector('.btab.on');
    if (strip && on) strip.scrollLeft = Math.max(0, on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2);
  }
  function paintAll() {
    if (S.view !== 'blank') return render();
    paintTabRow(); paintList();
  }

  function landAtEnd() { cleanPage(); (window.requestAnimationFrame || setTimeout)(cleanPage); }

  function pagePad() {
    var el = box(); if (!el || el.hidden) return;
    var top = el.scrollTop, lh = Math.ceil(parseFloat(getComputedStyle(el).lineHeight) || 28);
    el.style.paddingBottom = '0px';
    el.style.paddingBottom = Math.max(0, el.clientHeight - lh) + 'px';
    if (el.scrollTop !== top) el.scrollTop = top;
  }
  var padSeen = null, padWatch = window.ResizeObserver ? new window.ResizeObserver(function () { pagePad(); revealCaret(); }) : null;
  function watchPad() { var w = padWatch && root.querySelector('.blankwrap'); if (!w || w === padSeen) return; padWatch.disconnect(); padSeen = w; padWatch.observe(w); }
  function cleanPage() {
    var el = box(); if (!el || !N.segs || el.hidden) return;
    pagePad();
    el.scrollTop = N.segs.length > 1 ? lineY(el, el.value.length - N.segs[N.segs.length - 1].len).y : 0;
  }
  function focusNote() {
    var el = box(); if (!el || el.disabled || el.hidden) return;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {  }
  }
  function showNote(id, off) {
    var el = box(), at = segStart(id); if (!el || at < 0) return;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    try { el.setSelectionRange(at + off, at + off); } catch (e) {  }
    el.scrollTop = Math.max(0, lineY(el, at + off).y - el.clientHeight / 3);
  }

  function tapPaper(e) {
    var t = e.target;
    if (S.view !== 'blank' || N.menu || N.tadd || N.tren || S.sq || !t || !t.closest || !t.closest('.blankwrap')) return false;
    if (t.closest('button,a,input,select,textarea,[data-act],[data-go],#btabwrap,.nstat')) return false;
    var el = box(); if (el && !el.disabled) { try { el.focus({ preventScroll: true }); } catch (x) { el.focus(); } }
    return true;
  }

  function lineY(el, pos) {
    var cs = getComputedStyle(el), d = document.createElement('div'), lh = parseFloat(cs.lineHeight) || 28;
    d.style.cssText = 'position:absolute;visibility:hidden;left:-9999px;top:0;white-space:pre-wrap;overflow-wrap:anywhere;width:' + (el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)) + 'px;font:' + cs.font + ';line-height:' + cs.lineHeight + ';letter-spacing:' + cs.letterSpacing + ';padding:0;border:0';
    d.textContent = el.value.slice(0, pos || 0);
    var m = document.createElement('span'); m.textContent = '\u200b'; d.appendChild(m);
    document.body.appendChild(d);
    var y = m.offsetTop; document.body.removeChild(d);
    return { y: y, lh: lh };
  }
  function revealCaret() {
    var el = box(); if (!el || document.activeElement !== el) return;
    var c = lineY(el, el.selectionEnd), bot = el.scrollTop + el.clientHeight;
    if (c.y + c.lh + 6 > bot) el.scrollTop = c.y + c.lh + 6 - el.clientHeight;
    else if (c.y < el.scrollTop) el.scrollTop = c.y;
  }

  function actRange() {
    var t = S.st.today, m = S.amode || 'day';
    if (m === 'week') return [addDays(t, -6), t];
    if (m === 'month') return [t.slice(0, 8) + '01', t];
    return [t, t];
  }
  function loadActivity() {
    if (!BE.activity) return Promise.resolve();
    var r = actRange(), key = r.join('|');
    return BE.activity(r[0], r[1]).then(function (d) { if (key === actRange().join('|')) { S.act = d; S.actErr = null; if (S.view === 'activity') render(); } },
      function (e) { if (key === actRange().join('|')) { S.actErr = e.message; if (S.view === 'activity') render(); } });
  }
  var ACTW = 'flex:none;width:46px;text-align:right;font-variant-numeric:tabular-nums';
  function actNum(v, strong) { return '<span class="anum" style="' + ACTW + (strong ? ';font-weight:600;color:var(--ink)' : '') + '">' + (+v || 0) + '</span>'; }
  function actSeen(p) {
    if (!p.last_day) return 'not seen yet';
    return 'last seen ' + (p.last_day === S.st.today ? p.last_time : nice(p.last_day));
  }
  function viewActivity() {
    var st = S.st, sub = st.owner ? 'Everyone in the team.' : 'You and people you share a project with.';
    var h = phone() ? '<div class="hd sm"><a class="back" data-go="more">‹ More</a><h1>Activity</h1><div class="sub">' + sub + '</div></div>'
                    : '<h1>Activity</h1><div class="sub">' + sub + '</div><div style="height:10px"></div>';
    h += '<div class="bmodes" role="group" aria-label="Period"' + (phone() ? '' : ' style="margin-left:0"') + '>' + [['day', 'Day'], ['week', 'Week'], ['month', 'Month']].map(function (m) {
      var on = (S.amode || 'day') === m[0];
      return '<button class="' + (on ? 'on' : '') + '" data-act="amode" data-m="' + m[0] + '"' + (on ? ' aria-pressed="true"' : '') + '>' + m[1] + '</button>';
    }).join('') + '</div>';
    if (!S.act) return h + '<div class="note">' + (S.actErr ? esc(S.actErr) : 'Opening...') + '</div>';
    var pr = phone() ? 20 : 16;
    h += '<div class="sec sc ahd" style="display:flex;gap:0;justify-content:flex-start;padding-right:' + pr + 'px"><span style="flex:1">Person</span>' +
      ['Opens', 'Added', 'Done', 'Min'].map(function (x) { return '<span style="' + ACTW + '">' + x + '</span>'; }).join('') + '</div>';
    h += '<div class="list act">' + S.act.people.map(function (p) {
      return '<div class="row arow" data-person="' + esc(p.person) + '" style="min-height:58px;padding-right:' + pr + 'px">' + (p.rank == null ? '' : rkn(p.rank)) + av(p.person) +
        '<div class="g" style="display:block;flex:1;min-width:0"><div class="t">' + esc(p.name) + (p.you ? ' (you)' : '') + '</div><div class="m">' + esc(actSeen(p)) + '</div></div>' +
        actNum(p.opens) + actNum(p.added) + actNum(p.done) + actNum(p.active_min, true) + '</div>';
    }).join('') + '</div>';
    return h + '<div class="inv">Min = minutes actively using Tasks: the app on screen and touched in the last minute. A locked phone, another tab or app, or 60 s idle is not counted. Never counted: what you type, task text, notes, places.</div>';
  }

  var ACT = { last: Date.now(), acc: 0, n: 0, open: true, timer: null, hiddenAt: null, busy: false };
  function actKey() { return 'tasksapp.act.' + (S.st ? S.st.me : ''); }
  function actOn() { return !!S.st; }
  function actSave() { lsSet(actKey(), ACT.acc > 0 ? String(Math.min(3600, ACT.acc)) : ''); }
  function actSend(leaving) {
    if (!actOn() || ACT.busy || (!ACT.acc && !ACT.open)) return;
    var n = Math.min(3600, ACT.acc), o = ACT.open;
    ACT.acc = 0; ACT.open = false; ACT.busy = true; actSave();
    var back = function () { ACT.busy = false; ACT.acc = Math.min(3600, ACT.acc + n); ACT.open = ACT.open || o; actSave(); };
    var body = { active_s: n, open: o };
    var over = false, stop = setTimeout(function () { if (!over) { over = true; back(); } }, 20000);
    BE.ping(body).then(function () { if (!over) { over = true; clearTimeout(stop); ACT.busy = false; } }, function () { if (!over) { over = true; clearTimeout(stop); back(); } });
  }
  function actTick() {
    if (!actOn()) return;
    if (!document.hidden && (!document.hasFocus || document.hasFocus()) && Date.now() - ACT.last <= 60000) { ACT.acc += 15; actSave(); }
    ACT.n = (ACT.n + 1) % 4;
    if (ACT.n === 0) actSend(false);
  }
  function actStart() {
    if (ACT.timer || !actOn()) return;
    var kept = parseInt(lsGet(actKey()) || '0', 10); if (kept > 0 && !ACT.acc) ACT.acc = Math.min(3600, kept);
    ACT.timer = setInterval(actTick, 15000);
    actSend(false);
  }
  function actStop() { if (ACT.timer) { clearInterval(ACT.timer); ACT.timer = null; } }
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(
    function (ev) {
    document.addEventListener(ev, function () { ACT.last = Date.now(); }, { capture: true, passive: true });
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { ACT.hiddenAt = Date.now(); actStop(); actSend(true); return; }
    if (ACT.hiddenAt && Date.now() - ACT.hiddenAt >= 30 * 60000) ACT.open = true;
    ACT.hiddenAt = null; ACT.last = Date.now(); actStart();
  });
  window.addEventListener('pagehide', function () { actSend(true); });

  var AG_CSS = '<style>.ag-who{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:8px 0 6px}' +
    '.ag-b{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0;min-height:88px;border-radius:12px;border:0;background:none;padding:4px 0;font:inherit;font-size:12px;color:var(--mute);cursor:pointer}' +
    '.ag-b span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ag-b .av{width:44px;height:44px;font-size:17px}.ag-b.on{color:var(--ink);font-weight:700;background:var(--card)}.ag-b.on .av{box-shadow:0 0 0 2px var(--card),0 0 0 4px var(--ink)}' +
    '.ag-b i{font-style:normal;font-size:11px;line-height:1}.ag-b .w{color:var(--red);font-weight:700}' +
    '.ag-row{display:block;padding:12px 16px;border-bottom:1px solid var(--line)}.list .ag-row:last-child{border-bottom:0}' +
    '.ag-row .t{font-size:16px;line-height:1.3;overflow-wrap:anywhere}.ag-row .m{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center}' +
    '.ag-st{font-size:12px;font-weight:600;padding:2px 8px;border-radius:20px;background:var(--soft);color:var(--ink)}.ag-st.waiting{background:var(--ink);color:var(--card)}' +
    '.ag-ok{color:#2e7d4f}.ag-bad{color:var(--red)}.ag-why{font-size:13px;margin-top:4px;overflow-wrap:anywhere}' +
    '.ag-act{display:flex;gap:8px;margin-top:8px}.ag-act a,.ag-act button{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:12px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-size:14px;font-weight:600;text-decoration:none;cursor:pointer}' +
    '.ag-lane{display:flex;align-items:center;gap:12px;padding:8px 4px 0}.ag-lane h2{margin:0;font-size:20px;flex:1}' +
    '.ag-lane button{min-height:44px;border:0;background:none;color:var(--mute);font:inherit;font-size:14px;cursor:pointer}</style>';
  function agTime(sec) {
    if (sec == null) return '';
    var m = Math.round(sec / 60);
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60);
    return h < 48 ? h + ' h ' + (m % 60) + ' min' : Math.floor(h / 24) + ' days ' + (h % 24) + ' h';
  }
  function agAv(l) {
    var ph = l.photo && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(l.photo) ? l.photo : null;
    return '<span class="av' + (ph ? ' ph' : '') + '"' + (ph ? ' style="background-image:url(' + ph + ')"' : '') + '>' + (ph ? '' : esc(initial(l.name))) + '</span>';
  }
  function agRow(t, lane, owner) {
    var m = '<span class="ag-st ' + t.status + '">' + esc(t.label) + '</span>' + (lane ? '<span>' + esc(lane) + '</span>' : '') + (t.project ? '<span>' + esc(t.project) + '</span>' : '');
    if (t.elapsed_s != null) m += '<span>' + esc(agTime(t.elapsed_s)) + ' elapsed, not effort</span>';
    if (t.waited_s) m += '<span>waited for you: ' + esc(agTime(t.waited_s)) + '</span>';
    var why = '';
    if (t.check === 'ok') why = '<div class="ag-why ag-ok">checked ✓ (' + esc(t.check_reason || 'link works') + ')</div>';
    else if (t.check === 'fail' && t.status !== 'done') why = '<div class="ag-why ag-bad">check failed: ' + esc(t.check_reason || '') + '</div>';
    if (t.note && t.status !== 'done') why += '<div class="ag-why">' + esc(t.note) + '</div>';
    var acts = '';
    if (t.proof) acts += /^https?:\/\//.test(t.proof) ? '<a href="' + esc(t.proof) + '" target="_blank" rel="noopener noreferrer">Proof</a>' : '<button type="button" data-act="agproof" data-proof="' + esc(t.proof) + '">Proof</button>';
    if (owner && t.status !== 'todo' && !(t.status === 'doing' && !t.note)) acts += '<button type="button" data-act="agback" data-id="' + esc(t.id) + '">Back to Doing</button>';
    return '<div class="ag-row" data-agid="' + esc(t.id) + '"><div class="t">' + esc(t.title) + '</div><div class="m">' + m + '</div>' + why + (acts ? '<div class="ag-act">' + acts + '</div>' : '') + '</div>';
  }
  function loadAgents() {
    if (!BE.agents) return Promise.resolve();
    return BE.agents().then(function (d) { S.ag = d; S.agErr = null; if (S.view === 'agents') render(); },
      function (e) { S.agErr = e.message; if (S.view === 'agents') render(); });
  }
  function viewAgents() {
    var h = AG_CSS + (phone() ? '<div class="hd sm"><a class="back" data-go="more">‹ More</a><h1>Agents</h1><div class="sub">AI team members. The whole team sees this.</div></div>'
                            : '<h1>Agents</h1><div class="sub">AI team members. The whole team sees this.</div><div style="height:10px"></div>');
    var d = S.ag;
    if (!d) return h + '<div class="note">' + (S.agErr ? esc(S.agErr) : 'Opening...') + '</div>';
    if (!d.lanes.length) return h + '<div class="note">No agents yet.</div>';
    var aip = d.owner ? S.st.projects.filter(isAiProj) : [];
    if (aip.length) h += sec('AI projects', String(aip.length)) + '<div class="list proj">' + aip.map(function (pr) {
      var open = S.st.tasks.filter(function (t) { return t.brand === pr.name && !t.done; }).length;
      return '<div class="row" data-act="openproj" data-name="' + esc(pr.name) + '" role="button" tabindex="0"><div class="g"><div class="t">' + esc(pr.name) + '</div></div><span class="cnt">' + open + '</span></div>';
    }).join('') + '</div>';
    var wait = [];
    d.lanes.forEach(function (l) { l.tasks.forEach(function (t) { if (t.status === 'waiting') wait.push([t, l.name]); }); });
    if (wait.length) h += sec('Waiting for you (' + wait.length + ')', '') + '<div class="list">' + wait.map(function (x) { return agRow(x[0], x[1], d.owner); }).join('') + '</div>';
    var cur = d.lanes.filter(function (l) { return l.person === S.agOn; })[0] || d.lanes[0];
    S.agOn = cur.person;
    h += '<div class="ag-who" role="tablist" aria-label="Agents">' + d.lanes.map(function (l) {
      var w = l.tasks.filter(function (t) { return t.status === 'waiting'; }).length, on = l === cur;
      return '<button type="button" role="tab" class="ag-b' + (on ? ' on' : '') + '" data-act="agpick" data-p="' + esc(l.person) + '" aria-selected="' + on + '">' + agAv(l) +
        '<span>' + esc(l.name) + '</span>' + (w ? '<i class="w">' + w + ' waiting</i>' : '<i>' + l.tasks.filter(function (t) { return t.status !== 'done'; }).length + ' open</i>') + '</button>';
    }).join('') + '</div>';
    h += '<div class="ag-lane">' + agAv(cur) + '<h2>' + esc(cur.name) + '</h2>' + (d.owner ? '<button type="button" data-act="agphoto" data-p="' + esc(cur.person) + '">Set photo</button>' : '') + '</div>';
    [['doing', 'Doing'], ['waiting', 'Waiting for you'], ['todo', 'To do'], ['done', 'Done (last 7 days)']].forEach(function (g) {
      var ts = cur.tasks.filter(function (t) { return t.status === g[0]; });
      h += sec(g[1], ts.length ? String(ts.length) : '') + (ts.length ? '<div class="list">' + ts.map(function (t) { return agRow(t, '', d.owner); }).join('') + '</div>' : '<div class="tip">Nothing here.</div>');
    });
    return h + '<div class="inv">Time is elapsed, not effort. A check proves the proof link works, not that the work is good.</div>';
  }

  var HAB_CSS = '<style>.hab-top{padding:calc(env(safe-area-inset-top) + 12px) 20px 6px;display:flex;align-items:center;gap:10px}.hab-top h1{margin:0}.hab-top .back{font-size:15px;color:var(--mute)}' +
    '.hab-g{display:grid;grid-template-columns:minmax(82px,1fr) repeat(7,minmax(0,44px));background:var(--card);margin-top:8px}' +
    '.hab-h{height:54px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:12px;color:var(--mute);line-height:1.25}' +
    '.hab-h b{font-size:16px;color:var(--ink)}.hab-h.t{border:2px solid var(--ink);border-bottom:0;border-radius:10px 10px 0 0}.hab-h.f{opacity:.45}' +
    '.hab-corner{display:flex;align-items:center;padding-left:14px;font-size:13px;color:var(--mute)}' +
    '.hab-n{height:46px;border:0;background:none;text-align:left;padding:0 4px 0 14px;font:inherit;font-size:16px;color:var(--ink);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
    '.hab-n.on{font-weight:700;background:var(--soft)}' +
    '.hab-c{height:46px;border:0;background:none;padding:2px;margin:0;cursor:pointer}.hab-c i{display:block;height:100%;border-radius:8px;background:var(--soft)}' +
    '.hab-c.on i{background:var(--ink)}.hab-c.t{border-left:2px solid var(--ink);border-right:2px solid var(--ink)}' +
    '.hab-c.t.last{border-bottom:2px solid var(--ink);border-radius:0 0 10px 10px}.hab-c.f{cursor:default;opacity:.4}' +
    '.hab-del{grid-column:1/-1;background:var(--soft);padding:12px 20px 16px}.hab-del b{display:block;font-size:17px}.hab-del span{display:block;color:var(--mute);margin:2px 0 10px}' +
    '.hab-del button{height:44px;padding:0 22px;border-radius:12px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-weight:600;margin-right:8px}' +
    '.hab-del button.rm{background:var(--red);border-color:var(--red);color:#fff}' +
    '.hab-dd{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:56px;border:0;border-top:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-size:17px;padding:0 20px;text-align:left;cursor:pointer;margin-top:12px}' +
    '.hab-dd + .hab-dd,.hab-pan + .hab-dd{margin-top:0}.hab-dd small{color:var(--mute);font-size:13px;margin-left:6px}.hab-dd .r{display:flex;align-items:center;gap:10px;font-weight:700}.hab-dd .r svg{transition:transform .15s}.hab-dd[aria-expanded=true] .r svg.cv{transform:rotate(180deg)}' +
    '.hab-pan{background:var(--card);padding:4px 0 12px}.hab-pan .hab-add{padding-top:8px}' +
    '.hab-add{display:flex;gap:10px;padding:8px 16px 0}.hab-add input{flex:1;min-width:0;height:48px;border-radius:12px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);padding:0 14px;font-size:16px}' +
    '.hab-add button{height:48px;min-width:64px;padding:0 18px;border-radius:12px;border:0;background:var(--ink);color:var(--card);font:inherit;font-weight:700}' +
    '.hab-hint{padding:12px 20px;font-size:14px;color:var(--mute)}.hab-card{background:var(--soft);border-radius:16px;padding:16px;margin:12px 16px 0}' +
    '.hab-card .k{font-size:12px;font-weight:600;letter-spacing:.9px;text-transform:uppercase;color:var(--mute)}.hab-card .big{font-size:40px;font-weight:800;line-height:1.1}' +
    '.hab-two{display:flex;gap:12px;margin:12px 16px 0}.hab-two .hab-card{flex:1;margin:0}.hab-two .big{font-size:28px}' +
    '.hab-lr{display:flex;gap:12px;margin:12px 16px 0}.hab-lr .hab-card{flex:1;margin:0;min-width:0}' +
    '.hab-li{display:flex;justify-content:space-between;margin-top:10px;font-size:15px}.hab-li span{min-width:0;overflow-wrap:anywhere;padding-right:8px}.hab-li b{font-weight:700}' +
    '.hab-bar{height:6px;border-radius:3px;background:var(--line);overflow:hidden;margin-top:4px}.hab-bar i{display:block;height:100%;background:var(--ink)}.hab-bar.lo i{background:var(--red)}</style>';
  var LOCKIC = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  function habOn() { return !!(S.st && S.st.habits === true); }
  function habLoad() {
    if (!habOn()) return Promise.resolve();
    return BE.habits().then(function (d) { S.hab = d; S.habErr = null; if (S.view === 'habits') render(); },
      function (e) { S.habErr = e.message; if (S.view === 'habits') render(); });
  }
  function habList(rows, lo) {
    return rows.map(function (h) { return '<div class="hab-li"><span>' + esc(h.name) + '</span><b>' + h.n + '/7</b></div><div class="hab-bar' + (lo ? ' lo' : '') + '"><i style="width:' + Math.round(h.n * 100 / 7) + '%"></i></div>'; }).join('');
  }
  var HCV = '<svg class="cv" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>';
  function viewHabits() {
    var d = S.hab, h = '<div class="hab-top">' + (phone() ? '<a class="back" data-go="more">‹ More</a>' : '') + '<h1>Habits</h1><span aria-label="Only you see this page" title="Only you see this page">' + LOCKIC + '</span></div>';
    h = HAB_CSS + h;
    if (!d) return h + '<div class="note">' + esc(S.habErr || 'Opening...') + '</div>';
    var days = d.days, wk = d.week, n = d.habits.length, today = 0, cnt = 0, g, rows = '';
    var addDd = '<button class="hab-dd" data-act="habaddtoggle" aria-expanded="' + !!S.habAdd + '"><span>+ &nbsp;Add a habit</span><span class="r">' + HCV + '</span></button>' +
      (S.habAdd ? '<div class="hab-pan"><div class="hab-add"><input id="habin" maxlength="40" placeholder="Add a habit" aria-label="Add a habit" value="' + esc(S.habText || '') + '"><button data-act="habadd">Add</button></div><div class="hab-hint">Tap a block = done. Tap again = not done. Tap a name to remove it.</div></div>' : '');
    if (!n) return h + '<div class="hab-hint">No habits yet. Add one below.</div>' + addDd;
    g = '<div class="hab-g"><div class="hab-corner" id="habtoday"></div>';
    days.forEach(function (x) { g += '<div class="hab-h' + (x === d.today ? ' t' : '') + (x > d.today ? ' f' : '') + '">' + WD[dt(x).getUTCDay()] + '<b>' + dt(x).getUTCDate() + '</b></div>'; });
    d.habits.forEach(function (hb, r) {
      g += '<button class="hab-n' + (S.habDel === hb.id ? ' on' : '') + '" data-act="habname" data-id="' + hb.id + '">' + esc(hb.name) + '</button>';
      days.forEach(function (x) {
        var on = !!d.marks[hb.id + '|' + x], fut = x > d.today, t = x === d.today;
        if (t && on) today++;
        g += '<button class="hab-c' + (on ? ' on' : '') + (t ? ' t' + (r === n - 1 ? ' last' : '') : '') + (fut ? ' f' : '') + '"' + (fut ? ' disabled' : ' data-act="habset"') + ' data-id="' + hb.id + '" data-day="' + x + '" aria-pressed="' + on + '" aria-label="' + esc(hb.name) + ' ' + nice(x) + '"><i></i></button>';
      });
      if (S.habDel === hb.id) g += '<div class="hab-del"><b>Remove ' + esc(hb.name) + '?</b><span>Its row and its ticks are deleted.</span><button class="rm" data-act="habremove" data-id="' + hb.id + '">Remove</button><button data-act="habcancel">Cancel</button></div>';
    });
    g = g.replace('id="habtoday"></div>', 'id="habtoday">Today ' + today + '/' + n + '</div>') + '</div>';
    var range = WD[dt(days[0]).getUTCDay()] + ' ' + dt(days[0]).getUTCDate() + ' – ' + nice(days[6]);
    var weekDd = '<button class="hab-dd" id="habweek" data-act="habweektoggle" aria-expanded="' + !!S.habWeek + '"><span>This week<small>' + esc(range) + '</small></span><span class="r">' + wk.hit + '% ' + HCV + '</span></button>' +
      (S.habWeek ? '<div class="hab-pan"><div class="hab-card"><div class="k">' + esc(range) + ' · resets Sunday</div><div class="big">' + wk.hit + '%</div><div>' + wk.filled + ' of ' + wk.total + ' blocks filled</div></div>' +
      '<div class="hab-two"><div class="hab-card"><div class="big">' + wk.good + ' of ' + wk.of + '</div><div>habits going well</div><div class="k" style="text-transform:none;letter-spacing:0">5+ of 7 days</div></div>' +
      '<div class="hab-card"><div class="big">' + wk.tasks_done + '</div><div>tasks done</div></div></div>' +
      '<div class="hab-lr"><div class="hab-card"><div class="k">Going well</div>' + habList(wk.best, false) + '</div><div class="hab-card"><div class="k">Lacking</div>' + habList(wk.lacking, true) + '</div></div></div>' : '');
    return h + g + addDd + weekDd;
  }
  var habBusy = 0;
  function habPost(body, onFail) {
    habBusy++;
    return BE.habitsPost(body).then(function (d) { if (--habBusy === 0) S.hab = d; render(); },
      function (e) { habBusy--; if (onFail) onFail(); toast(e.message || 'Could not save. Try again.'); render(); });
  }
  function habTap(a) {
    var act = a.dataset.act, id = +a.dataset.id, d = S.hab;
    if (!d) return;
    if (act === 'habset') {
      var key = id + '|' + a.dataset.day, was = !!d.marks[key];
      if (was) delete d.marks[key]; else d.marks[key] = 1;
      render();
      habPost({ op: 'set', id: id, day: a.dataset.day, done: !was }, function () { if (was) d.marks[key] = 1; else delete d.marks[key]; });
    } else if (act === 'habaddtoggle') { S.habAdd = !S.habAdd; render(); }
    else if (act === 'habweektoggle') { S.habWeek = !S.habWeek; render(); }
    else if (act === 'habname') { S.habDel = S.habDel === id ? null : id; render(); }
    else if (act === 'habcancel') { S.habDel = null; render(); }
    else if (act === 'habremove') { S.habDel = null; habPost({ op: 'remove', id: id }); }
    else if (act === 'habadd') {
      var inp = document.getElementById('habin'), name = ((inp || {}).value || '').trim();
      if (!name) { toast('Type a name first.'); render(); return; }
      S.habText = ''; habPost({ op: 'add', name: name }, function () { S.habText = name; });
    }
  }

  root.addEventListener('input', function (e) { if (e.target && e.target.id === 'habin') S.habText = e.target.value; });
  root.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && e.target.id === 'habin') { e.preventDefault(); habTap({ dataset: { act: 'habadd' } }); } });

  function themeBtn() {
    var dark = effTheme() === 'dark';
    return '<button class="tbtn" data-act="theme" aria-label="' + (dark ? 'Light mode' : 'Dark mode') + '" title="' + (dark ? 'Light mode' : 'Dark mode') + '">' + (dark ? IC.ringsun : IC.moon) + '</button>';
  }

  var mqBusy = false;
  function mqLoad() {
    if (!habOn() || mqBusy) return Promise.resolve();
    mqBusy = true;
    return BE.quote().then(function (d) { mqBusy = false; if (d && d.quote) S.mq = d.quote; if (S.view === 'more') render(); },
      function () { mqBusy = false; });
  }
  function viewMore() {
    var st = S.st;
    var r = function (go, ic, t) {
      return '<div class="row" data-go="' + go + '" role="button" tabindex="0"><span class="ic">' + IC[ic] + '</span><div class="g"><div class="t">' + t + '</div></div><span class="chev">›</span></div>';
    };
    var q = S.mq && habOn() ? '<button class="mq" data-act="mquote" aria-label="Next quote"><q>' + esc(S.mq.text) + '</q><span>— ' + esc(S.mq.author) + '</span></button>' : '';
    return '<div class="mpage"><div class="mtop">' + themeBtn() + '</div><div class="list tl morec">' + r('board', 'board', 'Board') +
      (st.owner ? r('team', 'team', 'Team') : '') + (st.guest ? '' : r('activity', 'activity', 'Activity') + r('agents', 'agents', 'Agents')) + (habOn() ? r('habits', 'habits', 'Habits' + LOCKIC.replace('style="', 'aria-label="Only you see this" style="margin-left:6px;opacity:.6;')) : '') + '</div>' +
      '<div class="list tl morec so"><div class="row mph" data-act="myphoto" role="button" tabindex="0">' + av(st.me, 'lg') +
        '<div class="g"><div class="t">Your photo</div></div>' +
        (S.photos[st.me] ? '<button class="rm" data-act="rmphoto">Remove</button>' : '<span class="chev">›</span>') + '</div>' + '</div>' +
      '<div class="mfoot"><span class="sign">Signed in as ' + esc(nameOf(st.me)) + '.</span>' + (st.guest ? '' : ' Opens, tasks and active minutes are counted.') +
      ' Everything is saved only in this browser.</div>' + q + '</div>';
  }

  function lines(all, o) {
    var st = S.st, ids = {};
    var open = all.filter(function (t) { return !t.done; });
    open.forEach(function (t) { if (!t.parent) ids[t.id] = 1; });
    var tops = open.filter(function (t) { return !t.parent || !ids[t.parent]; });
    var done = all.filter(function (t) { return t.done && t.done_day === st.today && !ids[t.parent || '']; });
    done = done.filter(function (t) { return !t.parent || !done.some(function (d) { return d.id === t.parent; }); });
    S.order = tops.filter(function (t) { return !t.parent; }).map(function (t) { return t.id; });
    var fo = {}; for (var k in o) fo[k] = o[k]; fo.fold = true;
    return '<div class="list">' + tops.map(function (t) { return t.parent ? row(t, o) : block(t, o, true); }).join('') +
      done.map(function (t) { return t.parent ? row(t, o) : block(t, fo, S.open[t.id]); }).join('') + '</div>';
  }

  function bars(title, right, rows) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.v || 0; }).concat([1]));
    return sec(title, right, phone() ? 'bsec' : '') + '<div class="card">' + rows.map(function (r) {
      return '<div class="hb"><span class="n">' + esc(r.n) + '</span><span class="bar"><b style="width:' + Math.round(100 * (r.v || 0) / max) + '%"></b></span>' +
        '<span class="v">' + (r.off ? '-' : r.v) + '</span>' + (r.o !== undefined ? '<span class="o">' + r.o + '</span>' : '') + '</div>';
    }).join('') + '</div>';
  }

  var LONGM = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function pct(n, d) { return d ? Math.round(100 * n / d) : 0; }
  function bdName(p) { return esc(p.name); }
  function lastDayOf(ym) { var d = new Date(ym + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1, 1); return addDays(d.toISOString().slice(0, 10), -1); }
  function bdRange() {
    var t = S.st.today;
    if (S.bmode === 'custom' && S.brange) return S.brange;
    if (S.bmode === 'week') { var e = S.bend || t; return [addDays(e, -6), e]; }
    if (S.bmode === 'month') { var m = S.bmonth || t.slice(0, 7); return [m + '-01', m === t.slice(0, 7) ? t : lastDayOf(m)]; }
    var d = S.bday || t;
    return [d, d];
  }
  function bdLabel(r) { return r[0] === r[1] ? nice(r[0]) : nice(r[0]) + ' - ' + nice(r[1]); }
  function bdLive(r) { var t = S.st.today; return S.bmode === 'week' ? r[1] === t : (r[0] === t && r[1] === t); }

  function bdRangeText(r) {
    var t = S.st.today;
    if (S.bmode === 'month') { var mo = +r[0].slice(5, 7) - 1, y = r[0].slice(0, 4); return LONGM[mo] + ' ' + y; }
    if (r[0] === r[1]) return nice(r[0]) + (r[0] === t ? ' · Today' : '');
    var a = dt(r[0]), b = dt(r[1]);
    var sameMonth = a.getUTCMonth() === b.getUTCMonth();
    return WD[a.getUTCDay()] + ' ' + a.getUTCDate() + (sameMonth ? '' : ' ' + MO[a.getUTCMonth()]) + ' - ' + nice(r[1]);
  }
  function bdRangeLine(r) {
    var atEnd = r[1] >= S.st.today, parts = bdRangeText(r).split(' · ');
    var line = '<button class="rline" data-act="bsheetopen"><b>' + esc(parts[0]) + '</b>' + (parts[1] ? ' <span class="rtoday">· ' + esc(parts[1]) + '</span>' : '') + '<span class="rchev" aria-hidden="true">⌄</span></button>';
    return '<div class="rrow">' + line +
      '<button class="barr" data-act="bstep" data-n="-1" aria-label="Earlier">‹</button>' +
      '<button class="barr' + (atEnd ? ' is-dim' : '') + '" data-act="bstep" data-n="1"' + (atEnd ? ' disabled' : '') + ' aria-label="Later">›</button></div>';
  }
  function bdModes() {
    var modes = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['custom', 'Custom']];
    return '<div class="bmodes" role="group" aria-label="Period">' + modes.map(function (m) {
      return '<button class="' + (S.bmode === m[0] ? 'on' : '') + '" data-act="bmode" data-m="' + m[0] + '"' + (S.bmode === m[0] ? ' aria-pressed="true"' : '') + '>' + m[1] + '</button>';
    }).join('') + '</div>';
  }
  function bdSeg() {
    return '<div class="bseg" role="group" aria-label="Show">' + [['people', 'People'], ['projects', 'Projects'], ['done', 'Done']].map(function (v) {
      return '<button class="' + (S.bview === v[0] ? 'on' : '') + '" data-act="bview" data-v="' + v[0] + '"' + (S.bview === v[0] ? ' aria-pressed="true"' : '') + '>' + v[1] + '</button>';
    }).join('') + '</div>';
  }

  function bdTeam() {
    var ps = (S.st.projects || []).filter(function (pr) { return !isAiProj(pr); });
    if (ps.length < 2 || S.bview === 'projects') return '';
    var all = [['', 'All']].concat(ps.map(function (p) { return [p.name, p.name]; }));
    return '<div class="bteam" role="group" aria-label="Team">' + all.map(function (c) {
      return '<button class="chip' + ((S.bfilt || '') === c[0] ? ' on' : '') + '" data-act="bfilt" data-f="' + esc(c[0]) + '"><span class="pill">' + esc(c[1]) + '</span></button>';
    }).join('') + '</div>';
  }

  function rkn(r) { return r ? '<span class="rkn r' + (r <= 3 ? r : 'x') + '" aria-label="Place ' + r + '">' + r + '</span>' : '<span class="rkn r0" aria-label="No place yet">-</span>'; }
  function rkOrd(n) { return !n ? 'starting' : n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'); }
  function rkAv(r, cls) { return r.person ? av(r.person, cls) : '<span class="av' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + esc((r.name || '·').charAt(0).toUpperCase()) + '</span>'; }
  function rkDoc() { return (S.board && S.board.rank) || S.rkteam || null; }
  function rkOn(rank) { return !!(rank && rank.this && rank.this.rows.some(function (r) { return r.done > 0; })); }
  function rkOne(rank, person) { var f = rank && rank.this ? rank.this.rows.filter(function (r) { return r.person === person; }) : []; return f[0] || null; }
  function rkOntime(r) { return r.done && r.on_time != null ? (r.on_time === r.done ? 'All on time' : r.on_time + ' of ' + r.done + ' on time') : ''; }
  function rkCard(rank, meLine) {
    if (!rkOn(rank)) return '';
    var d = rank.this, top = d.rows.filter(function (r) { return r.rank && r.rank <= 3; }).slice(0, 3);
    var me = d.rows.filter(function (r) { return r.you; })[0], tl = d.rows.filter(function (r) { return r.top_last; })[0];
    return '<button class="rkc" data-act="rank" aria-label="This week ranking. Open all">' +
      '<div class="rkh"><span><b>This week</b> &nbsp;' + esc(d.label) + '</span><span class="all">All ›</span></div>' +
      '<div class="rk3">' + top.map(function (r) {
        return '<div class="t"><span class="ph">' + rkAv(r, 'xl') + rkn(r.rank) + '</span><span class="nm">' + esc(r.you ? 'You' : r.name) + '</span><span class="ct"><b>' + r.done + '</b> done</span></div>';
      }).join('') + '</div>' +
      (meLine !== false ? '<div class="rkl">' + (me ? '<span>You: <span class="me">' + rkOrd(me.rank) + '</span> · ' + me.done + ' done</span>' : '<span></span>') +
        (tl ? '<span>Top last week: ' + esc(tl.name) + '</span>' : '') + '</div>' : '') + '</button>';
  }
  function rkSheet() {
    var rank = rkDoc();
    if (!S.rk || !rank) return '';
    var which = S.rkw === 'last' ? 'last' : 'this', d = rank[which];
    var rows = d.rows.filter(function (r) { return r.rank; }), zero = d.rows.filter(function (r) { return !r.rank; });
    var row = function (r) {
      var m = r.done ? rkOntime(r) : (r.off_days ? 'Off ' + r.off_days + ' day' + (r.off_days === 1 ? '' : 's') + (which === 'this' ? ' this week' : '') : 'Nothing ticked yet. Every task counts.');
      if (r.done && r.off_days) m = 'Off ' + r.off_days + ' day' + (r.off_days === 1 ? '' : 's') + ' · ' + rkOntime(r).toLowerCase();
      if (r.done && r.overdue) m += ' · ' + r.overdue + ' overdue';
      var tag = which === 'this' && r.top_last ? '<span class="topw">Top last week</span>' : '';
      return '<div class="rkr' + (r.you ? ' you' : '') + '">' + rkn(r.rank) + rkAv(r, 'lg') + '<div class="g"><div class="t"><span class="n">' + esc(r.you ? 'You' : r.name) + '</span>' + tag + '</div><div class="m">' + esc(m) + '</div></div>' +
        '<div class="c"><b>' + r.done + '</b><small>done</small></div></div>';
    };
    var ties = rows.some(function (r, i) { return i && rows[i - 1].rank === r.rank; });
    var tops = rows.filter(function (r) { return r.rank === 1; }).map(function (r) { return r.name; });
    return '<div class="dim" data-act="rkclose"></div><div class="sheet rks"><div class="grab"></div><h2>' + (which === 'this' ? 'Top of the week' : 'Last week') + '</h2>' +
      '<div class="chips" role="group" aria-label="Week"><button class="chip' + (which === 'this' ? ' on' : '') + '" data-act="rkweek" data-w="this">This week</button><button class="chip' + (which === 'last' ? ' on' : '') + '" data-act="rkweek" data-w="last">Last week</button></div>' +
      '<div class="rsub">' + esc(d.label) + (which === 'this' ? ' · so far' : ' · final') + '</div>' +
      rows.map(row).join('') +
      (zero.length ? '<div class="rkgap">' + (which === 'this' ? 'This week is still open' : 'Nothing ticked') + '</div>' + zero.map(row).join('') : '') +
      '<div class="rknote">' + (ties ? 'Same number = same place. Fewer overdue is listed first. ' : '') +
      (which === 'last' && tops.length ? 'Top last week: <b style="color:var(--ink)">' + esc(tops.join(', ')) + '</b>. ' : '') +
      'Counts the main tasks each person finished in projects. Private tasks are not counted.</div>' +
      '<div class="sfoot"><span>' + (which === 'this' ? 'Starts again Sunday' : '') + '</span><button class="lnk" data-act="rkclose">Close</button></div></div>';
  }
  function bdRow(w) {
    var rk = rkOne(S.board && S.board.rank, w.person), rkOnB = rkOn(S.board && S.board.rank);
    var second = w.off ? '<span class="bs">Off today</span>' : (w.red_overdue ? '<span class="bs red">' + w.red_overdue + ' overdue</span>' : (w.overdue ? '<span class="bs">' + w.overdue + ' overdue</span>' : ''));
    if (rkOnB && rk) second = '<span class="bs">' + rk.done + ' this week' + (w.off ? ' · Off today' : (w.red_overdue ? ' · <span class="red">' + w.red_overdue + ' overdue</span>' : (w.overdue ? ' · ' + w.overdue + ' overdue' : ''))) + '</span>';
    var right;
    if (S.bmode === 'week' && S.days === 7) {
      var mx = Math.max.apply(null, w.week.concat([1]));
      right = '<span class="wk" aria-hidden="true">' + w.week.map(function (v) {
        return '<i style="height:' + Math.max(2, Math.round(100 * v / mx)) + '%"></i>';
      }).join('') + '</span><span class="fr"><b>' + w.week_total + '</b></span>';
    } else if (!w.due) {
      right = '<span class="fr dash">-</span>';
    } else {
      right = '<span class="fr"><b>' + w.done + '</b><small> of ' + w.due + '</small><span class="bb"><i style="width:' + pct(w.done, w.due) + '%"></i></span></span>';
    }
    return '<button class="brow' + (w.you ? ' you' : '') + '" data-act="bperson" data-person="' + esc(w.person) + '">' + (rkOnB && rk ? rkn(rk.rank) : '') + av(w.person, 'lg') +
      '<span class="bl"><span class="bnl"><span class="bn">' + (w.you ? 'You' : bdName(w)) + '</span>' + (rk && rk.top_last && rkOnB ? '<span class="topw">Top last week</span>' : '') + '</span>' + second + '</span>' + right + '<span class="bchev" aria-hidden="true">›</span></button>';
  }
  function bdNothingDue(b) {
    if (!b.nothing_due.length) return '';
    return '<div class="nd">Nothing due: ' + b.nothing_due.map(function (n) { return esc(n.name) + (n.off ? ' (off)' : ''); }).join(', ') + '</div>';
  }

  function bdProjRow(p) {
    var red = p.overdue && !S.pboard.quiet_day;
    var second = p.overdue ? '<span class="bs' + (red ? ' red' : '') + '">' + p.overdue + ' overdue</span>'
                           : (p.open_to_all && S.st.owner ? '<span class="bs">Open to everyone</span>' : '');
    var right;
    if (S.bmode === 'week' && S.days === 7) {
      var mx = Math.max.apply(null, p.week.concat([1]));
      right = '<span class="wk" aria-hidden="true">' + p.week.map(function (v) { return '<i style="height:' + Math.max(2, Math.round(100 * v / mx)) + '%"></i>'; }).join('') +
        '</span><span class="fr"><b>' + p.week_total + '</b></span>';
    } else if (!p.due) {
      right = '<span class="fr dash">-</span>';
    } else {
      right = '<span class="fr"><b>' + p.done + '</b><small> of ' + p.due + '</small><span class="bb"><i style="width:' + pct(p.done, p.due) + '%"></i></span></span>';
    }
    return '<button class="brow" data-act="bproj" data-name="' + esc(p.name) + '"><span class="bl"><span class="bn">' + esc(p.name) + '</span>' + second + '</span>' + right + '<span class="bchev" aria-hidden="true">›</span></button>';
  }

  function bdSummary(b, pb, w, dn) {
    var over = '';
    if (b && S.bmode === 'day' && b.overdue) over = ' · <button class="ovchip" data-act="overdue">' + b.overdue + ' overdue ›</button>';
    if (dn) return '<div class="bsum"><b>' + dn.total + '</b> done</div>';
    if (pb) {
      var done = pb.projects.reduce(function (x, p) { return x + (S.bmode === 'week' ? p.week_total : p.done); }, 0);
      var due = pb.projects.reduce(function (x, p) { return x + p.due; }, 0), pend = due - pb.projects.reduce(function (x, p) { return x + p.done; }, 0);
      return S.bmode === 'day' ? '<div class="bsum"><b>' + done + '</b> of ' + due + ' done' + over + '</div>'
                               : '<div class="bsum"><b>' + done + '</b> done · ' + pend + ' pending</div>';
    }
    if (b) {
      return S.bmode === 'day' ? '<div class="bsum"><b>' + b.done_today + '</b> of ' + b.due + ' done' + over + '</div>'
                               : '<div class="bsum"><b>' + b.week_total + '</b> done · ' + b.pending + ' pending</div>';
    }
    if (w) {
      var lab = w.mode === 'day' ? (w.from === S.st.today ? ' done today' : ' done on ' + nice(w.from)) : ' done';
      return '<div class="bsum"><b>' + w.done_total + '</b>' + lab + (w.pending !== null && w.pending !== undefined ? ' · ' + w.pending + ' pending' : '') + '</div>';
    }
    return '';
  }

  function bdDoneBody() {
    var d = S.done;
    if (!d || d.key !== bdDoneKey()) return '<div class="note">Opening...</div>';
    if (!d.items.length) return '<div class="bnone">Nothing finished in this period.</div>';
    var h = '', cur = null, t = S.st.today;
    d.items.forEach(function (x) {
      if (x.day !== cur) {
        if (cur !== null) h += '</div>';
        cur = x.day;
        h += '<div class="dgrp">' + (x.day === t ? 'Today' : nice(x.day)) + '</div><div class="card dlst">';
      }
      h += '<div class="drow"><span class="dl"><span class="dt">' + esc(x.title) + '</span><span class="dm">' + esc(x.person) +
        (x.project ? ' · ' + esc(x.project) : '') + '</span></span><span class="dtime">' + esc(x.done_at) + '</span></div>';
    });
    h += '</div>';
    if (d.more) h += '<button class="btn dmore" data-act="dmore">Show more</button>';
    return h;
  }
  function bdDoneKey() { var r = bdRange(); return JSON.stringify([r[0], r[1], S.bfilt || '']); }

  function viewBoardProjectsBody(pb) {
    if (!pb) return bdOpening();
    var list = '<div class="card bwho">' + pb.projects.map(bdProjRow).join('') + '</div>' +
      (pb.nothing_due.length ? '<div class="nd">Nothing due: ' + pb.nothing_due.map(esc).join(', ') + '</div>' : '');
    return list;
  }

  function bdCalMonth() { return S.bcal || (S.bsel || bdRange())[1].slice(0, 7); }
  function bdCalendar(sel) {
    var t = S.st.today, cm = bdCalMonth(), first = cm + '-01', n = +lastDayOf(cm).slice(8), off = dt(first).getUTCDay();
    var cells = '';
    for (var k = 0; k < off; k++) cells += '<span class="cday off"></span>';
    for (var d = 1; d <= n; d++) {
      var iso = cm + '-' + (d < 10 ? '0' + d : '' + d), cls = 'cday';
      if (iso >= sel[0] && iso <= sel[1]) cls += ' in';
      if (iso === sel[0] || iso === sel[1]) cls += ' edge';
      var fut = iso > t;
      cells += '<button class="' + cls + (fut ? ' future' : '') + '" data-act="bcal" data-d="' + iso + '"' + (fut ? ' disabled' : '') + '>' + d + '</button>';
    }
    var nowm = t.slice(0, 7), next = addDays(first, 32).slice(0, 7);
    return '<div class="bdcal"><div class="bdcalh"><button class="barr" data-act="bcalm" data-n="-1" aria-label="Earlier month">‹</button>' +
      '<b>' + LONGM[+cm.slice(5, 7) - 1] + ' ' + cm.slice(0, 4) + '</b>' +
      '<button class="barr' + (cm >= nowm ? ' is-dim' : '') + '" data-act="bcalm" data-n="1"' + (cm >= nowm ? ' disabled' : '') + ' aria-label="Later month">›</button></div>' +
      '<div class="bdcalw">' + ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>' +
      '<div class="bdcalg">' + cells + '</div></div>';
  }
  function bdSheet() {
    var t = S.st.today, r = bdRange(), sel = S.bsel || r;
    var show = sel[0] === sel[1] ? nice(sel[0]) : (sel[0].slice(0, 7) === sel[1].slice(0, 7)
      ? (+sel[0].slice(8)) + ' - ' + nice(sel[1]).replace(/^\w+ /, '')
      : nice(sel[0]) + ' - ' + nice(sel[1]));
    return '<div class="dim" data-act="bsheetclose"></div><div class="sheet bdpick"><div class="grab"></div>' +
      '<div class="chips bdsw bdchips"><button class="chip" data-act="bchip" data-c="yday">Yesterday</button>' +
      '<button class="chip" data-act="bchip" data-c="last7">Last 7 days</button><button class="chip" data-act="bchip" data-c="month">This month</button>' +
      '<button class="chip" data-act="bchip" data-c="lastmonth">Last month</button></div>' +
      bdCalendar(sel) +
      '<label class="bdfield">From <input type="date" lang="en-GB" id="bfrom" max="' + t + '" value="' + sel[0] + '"></label>' +
      '<label class="bdfield">To <input type="date" lang="en-GB" id="bto" max="' + t + '" value="' + sel[1] + '"></label>' +
      '<button class="btn dark bdshow" data-act="bshow">Show ' + esc(show) + '</button></div>';
  }
  function viewBoard() {
    return '<div class="bcol">' + viewBoardBody() + '</div>' + (S.bsheet ? bdSheet() : '') + rkSheet();
  }
  function bdLiveNow(r) { var t = S.st.today; return (S.bmode === 'day' && r[0] === t && r[1] === t) || (S.bmode === 'week' && r[1] === t); }
  function viewBoardBody() {
    var b = S.board, st = S.st, wide = !phone(), t = st.today;
    var back = function (label) { return '<div class="hd sm"><a class="back" data-act="bback">‹ ' + label + '</a></div>'; };
    if (S.bo) {

      var ochips = '<div class="chips bdsw">' + [[1, 'Day'], [7, 'Week']].map(function (c) {
        return '<button class="chip' + ((c[0] === 7 ? 'week' : 'day') === S.bmode ? ' on' : '') + '" data-act="days" data-days="' + c[0] + '">' + c[1] + '</button>';
      }).join('') + '</div>';
      var oh = phone() ? back('Board') + '<h1 class="bh1">Overdue</h1>' : '<div class="btop"><div><a class="back" data-act="bback">‹ Board</a><h1>Overdue</h1><div class="sub">' + nice(t) + '</div></div>' + ochips + '</div>';
      if (!b) return oh + bdOpening();
      return oh + bdOverdue(b);
    }
    if (S.bp && phone()) return back('Board') + bdPersonPage();
    if (S.bproj && phone()) return back('Board') + bdProjPage();
    var r = bdRange();
    var top = bdRangeLine(r) + bdModes() + bdSeg() + bdTeam();
    var pv = S.bview === 'projects';
    var rkc = (!pv && S.bview === 'people' && bdLiveNow(r) && S.board) ? rkCard(S.board.rank) : '';
    if (S.bview === 'done') {
      return top + (S.done ? bdSummary(null, null, null, S.done) : '') + bdDoneBody();
    }
    if (!bdLiveNow(r)) {
      var wkey = r[0] + '|' + r[1] + '|' + (pv ? 'projects' : 'people') + '|' + (pv ? '' : (S.bfilt || ''));
      if (!S.win || S.win.key !== wkey) return top + '<div class="note">Opening...</div>';
      if (wide) {
        var wr = S.bp ? bdPersonPage() : S.bproj ? bdProjPage() : '<div class="bnone">Tap ' + (pv ? 'a project' : 'a person') + ' to see ' + (pv ? 'its people and tasks' : 'their tasks') + '.</div>';
        return top + bdSummary(null, null, S.win, null) + '<div class="cols2"><div>' + bdWinView(S.win) + '</div><div>' + wr + '</div></div>';
      }
      return top + bdSummary(null, null, S.win, null) + bdWinView(S.win);
    }
    if (pv) {
      var pb = S.pboard;
      if (!pb) return top + bdOpening();
      var pl = viewBoardProjectsBody(pb);
      if (!wide) return top + bdSummary(null, pb, null, null) + (S.bproj ? bdProjPage() : pl);
      var rp = S.bproj ? bdProjPage() : '<div class="bnone">Tap a project to see its people and tasks.</div>';
      return top + bdSummary(null, pb, null, null) + '<div class="cols2"><div>' + pl + '</div><div>' + rp + '</div></div>';
    }
    if (!b) return top + bdOpening();
    var list = '<div class="card bwho">' + b.who.map(bdRow).join('') + '</div>' + bdNothingDue(b);
    var sum = rkc + bdSummary(b, null, null, null);
    if (!wide) return top + sum + (S.bp ? bdPersonPage() : list);
    var right = S.bp ? bdPersonPage() : '<div class="bnone">Tap a person to see their day.</div>';
    return top + sum + '<div class="cols2"><div>' + list + '</div><div>' + right + '</div></div>';
  }

  function bdLabelOf(f, t) { return f === t ? (f === S.st.today ? 'Today' : nice(f)) : nice(f) + ' - ' + nice(t); }
  function bdPersonPage() {
    var pd = S.pd, r = bdRange();
    if (!pd || pd.person !== S.bp || pd.from !== r[0] || pd.to !== r[1]) return '<div class="note">Opening...</div>';
    var priv = function (n, what) { return n ? '<div class="prow priv"><span class="pt">' + n + ' private task' + (n === 1 ? '' : 's') + ', not named (' + what + ')</span></div>' : ''; };
    var sub = bdLabelOf(pd.from, pd.to) + ' · ' + (pd.due != null ? pd.done + ' of ' + pd.due + ' done' : pd.done + ' done') +
      (pd.red_overdue ? ' · <span class="red">' + pd.red_overdue + ' overdue</span>' : (pd.overdue ? ' · ' + pd.overdue + ' overdue' : '')) + (pd.off ? ' · Off today' : '');
    var h = '<div class="bpage"><div class="bph">' + av(pd.person, 'xl') + '<h2 class="ell">' + esc(pd.name) + '</h2></div><div class="bsub">' + sub + '</div>';
    h += '<div class="sec sc"><span>Done</span><span class="num">' + pd.done_list.length + '</span></div><div class="lst">';
    var lastDay = null;
    h += priv(pd.private.done, 'done') + (pd.done_list.length ? pd.done_list.map(function (t) {
      var head = (pd.from !== pd.to && t.day !== lastDay) ? '<div class="dgrp">' + (t.day === S.st.today ? 'Today' : nice(t.day)) + '</div>' : '';
      lastDay = t.day;
      return head + '<div class="prow done"><span class="pt"><span class="ell">' + esc(t.title) + '</span>' + (t.project ? '<span class="pp">' + esc(t.project) + '</span>' : '') +
        (t.ticked_by ? '<span class="pp">ticked by ' + esc(t.ticked_by) + '</span>' : '') + '</span><span class="ptime num">' + esc(t.time) + '</span></div>';
    }).join('') : (pd.private.done ? '' : '<div class="bnone">Nothing finished in this period.</div>'));
    h += '</div>';
    if (pd.pending_list) {
      h += '<div class="sec sc"><span>Pending</span><span class="num">' + pd.pending_list.length + '</span></div><div class="lst">';
      h += priv(pd.private.pending, 'pending') + (pd.pending_list.length ? pd.pending_list.map(function (t) {
        return '<div class="prow"><span class="pt"><span class="ell">' + esc(t.title) + '</span>' + (t.project ? '<span class="pp">' + esc(t.project) + '</span>' : '') + '</span>' +
          '<span class="plate num' + (t.red ? ' red' : '') + '">' + (t.late ? t.late + ' day' + (t.late === 1 ? '' : 's') + ' late' : 'Today') + '</span>' +
          (t.three ? '<span class="three">Three</span>' : '') + '</div>';
      }).join('') : (pd.private.pending ? '' : '<div class="bnone">Nothing pending.</div>'));
      h += '</div>';
    } else if (pd.pending_count !== null && pd.pending_count !== undefined) {
      h += '<div class="bpend">' + pd.pending_count + ' were pending (list not kept)</div>';
    } else {
      h += '<div class="bpend">-</div>';
    }
    return h + '</div>';
  }
  function bdOverdue(b) {
    var h = '<div class="bsub">' + b.overdue + ' overdue, grouped by person. Oldest first in each group.</div>';
    var groups = b.who.filter(function (w) { return !w.quiet; }).map(function (w) {
      return { name: w.name, items: b.overdue_list.filter(function (o) { return o.person === w.person; }), priv: w.private.overdue };
    }).filter(function (g) { return g.items.length || g.priv; });
    if (!groups.length) return h + '<div class="bnone">Nothing overdue.</div>';
    return h + groups.map(function (g) {
      return '<div class="sec sc"><span>' + esc(g.name) + '</span><span>' + (g.items.length + g.priv) + '</span></div><div class="lst">' +
        g.items.map(function (o) {
          return '<div class="prow"><span class="pt">' + esc(o.title) + (o.project ? '<span class="pp">' + esc(o.project) + '</span>' : '') + '</span>' +
            '<span class="plate red">' + o.late + ' day' + (o.late === 1 ? '' : 's') + ' late</span></div>';
        }).join('') +
        (g.priv ? '<div class="prow priv"><span class="pt">' + g.priv + ' private task' + (g.priv === 1 ? '' : 's') + ', not named</span></div>' : '') + '</div>';
    }).join('');
  }

  function bdProjPage() {
    var pd = S.pdet, r = bdRange();
    if (!pd || pd.name !== S.bproj || pd.from !== r[0] || pd.to !== r[1]) return '<div class="note">Opening...</div>';
    var sub = bdLabelOf(pd.from, pd.to) + ' · ' + (pd.due != null ? pd.done + ' of ' + pd.due + ' done' : pd.done + ' done') +
      (pd.overdue ? ' · <span class="' + (pd.quiet_day ? '' : 'red') + '">' + pd.overdue + ' overdue</span>' : '') +
      (pd.pending_count !== null && pd.pending_count !== undefined ? ' · ' + pd.pending_count + ' were pending (list not kept)' : '');
    var h = '<div class="bpage"><h2 class="ell">' + esc(pd.name) + '</h2><div class="bsub">' + sub + '</div>';
    if (!pd.groups.length) return h + '<div class="bnone">Nothing in this project for this period.</div></div>';
    pd.groups.forEach(function (g) {
      var pend = g.pending_list ? g.pending_list.length + ((g.private && g.private.pending) || 0) : 0;
      h += '<div class="sec sc"><span class="ell">' + esc(g.name) + ' - ' + g.done + ' done' + (g.pending_list ? ' · ' + pend + ' pending' : '') + '</span><span></span></div><div class="lst">';
      h += g.done_list.map(function (t) { return '<div class="prow done"><span class="pt"><span class="ell">' + esc(t.title) + '</span></span><span class="ptime num">' + esc(t.time) + '</span></div>'; }).join('');
      if (g.pending_list) h += g.pending_list.map(function (t) {
        return '<div class="prow"><span class="pt"><span class="ell">' + esc(t.title) + '</span></span><span class="plate num' + (t.red ? ' red' : '') + '">' +
          (t.late ? t.late + ' day' + (t.late === 1 ? '' : 's') + ' late' : 'Today') + '</span></div>';
      }).join('');
      var priv = (g.private.done || 0) + (g.private.pending || 0);
      if (priv) h += '<div class="prow priv"><span class="pt">' + priv + ' private task' + (priv === 1 ? '' : 's') + ', not named</span></div>';
      h += (g.done_list.length || pend || priv) ? '' : '<div class="bnone">Nothing here.</div>';
      h += '</div>';
    });
    return h + '</div>';
  }
  function bdWinView(w) {
    var proj = S.bview === 'projects';
    var h = '';
    if (w.private_done) h += '<div class="bpend">' + w.private_done + ' private, not named</div>';
    var rows = proj ? w.projects : w.people;
    h += '<div class="card bwho">' + rows.map(function (x) {
      var right = (w.mode === 'day' && x.due !== null) ? '<span class="fr"><b>' + x.done + '</b><small> of ' + x.due + '</small></span>'
                                                       : '<span class="fr"><b>' + x.done + '</b></span>';
      if (w.mode === 'day' && x.due === null) right = '<span class="fr"><b>' + x.done + '</b> <small>-</small></span>';

      var tap = proj ? 'data-act="bproj" data-name="' + esc(x.name) + '"' : 'data-act="bperson" data-person="' + esc(x.person) + '"';
      return '<button class="brow" ' + tap + '>' + (proj ? '' : av(x.person, 'lg')) + '<span class="bl"><span class="bn">' + esc(x.name) + '</span></span>' + right + '<span class="bchev" aria-hidden="true">›</span></button>';
    }).join('') + '</div>';
    if (w.mode === 'day' && w.done_list.length) {
      h += '<div class="sec sc"><span>Done</span><span>' + w.done_list.length + '</span></div><div class="lst">' + w.done_list.map(function (t) {
        return '<div class="prow done"><span class="pt">' + (t.name ? esc(t.name) + ' · ' : '') + esc(t.title) + (t.project ? '<span class="pp">' + esc(t.project) + '</span>' : '') +
          '</span><span class="ptime">' + esc(t.time) + '</span></div>';
      }).join('') + '</div>';
    }
    return h;
  }

  function av(p, cls) {
    var ph = S.photos[p];
    if (ph && !/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(ph)) ph = null;
    var c = 'av' + (cls ? ' ' + cls : '') + (ph ? ' ph' : '');
    return '<span class="' + c + '" title="' + esc(nameOf(p)) + '"' + (ph ? ' style="background-image:url(' + ph + ')"' : '') + '>' + (ph ? '' : esc(initial(nameOf(p)))) + '</span>';
  }
  function syncPhotos() {
    var st = S.st.photos || {}, sig = JSON.stringify(st);
    if (sig === S.photoSig) return;
    S.photoSig = sig;
    if (!Object.keys(st).length) { S.photos = {}; return; }
    BE.photos().then(function (j) { if (S.photoSig === sig) { S.photos = j.photos || {}; render(); } },
                                          function () { if (S.photoSig === sig) S.photoSig = ''; });
  }
  function pickPhoto() {
    var f = document.getElementById('phin');
    if (!f) { f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.id = 'phin'; f.hidden = true; document.body.appendChild(f); f.addEventListener('change', function () { photoFile(f.files && f.files[0]); }); }
    f.value = ''; f.click();
  }
  function photoFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type || '')) { toast('Pick a photo.'); render(); return; }
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var w = img.naturalWidth, h = img.naturalHeight, sd = Math.min(w, h), c = document.createElement('canvas'), x;
      c.width = c.height = 256; x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256);
      x.drawImage(img, (w - sd) / 2, (h - sd) / 2, sd, sd, 0, 0, 256, 256);
      URL.revokeObjectURL(url);
      var bot = S.photoFor; S.photoFor = null;
      if (bot) { op({ op: 'bot_photo_set', person: bot, data: c.toDataURL('image/jpeg', 0.85) }, function () { toast('Photo saved.'); loadAgents(); }); return; }
      op({ op: 'photo_set', data: c.toDataURL('image/jpeg', 0.85) }, function () { toast('Photo saved.'); });
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('That photo cannot be used. Pick a JPEG or PNG photo.'); render(); };
    img.src = url;
  }

  function avStack(ids, tapMore) {
    var shown = ids.slice(0, 5), extra = ids.length - shown.length;
    var h = shown.map(av).join('');
    if (extra > 0) h += tapMore ? '<button class="avmore" data-act="people" aria-label="' + extra + ' more. Open People">+' + extra + '</button>'
                                : '<span class="av more">+' + extra + '</span>';
    return '<div class="avs">' + h + '</div>';
  }
  function inProject(pr) {
    return S.st.people.filter(function (p) { return pr.people.length ? pr.people.indexOf(p.person) >= 0 : p.role !== 'guest'; }).map(function (p) { return p.person; });
  }
  function project(name) { for (var i = 0; i < S.st.projects.length; i++) if (S.st.projects[i].name === name) return S.st.projects[i]; return null; }
  function isAiProj(pr) { return !!pr.private && pr.name.indexOf('AI \u00b7 ') === 0; }
  function viewProjects() {
    var st = S.st, plist = st.projects.filter(function (pr) { return !isAiProj(pr); });
    var h = phone() ? '<div class="hd sm"><h1>Projects</h1><div class="sub">Open tasks and who is in</div></div>'
                    : '<div class="ptop"><div><h1>Projects</h1><div class="sub">Open tasks and who is in</div></div>' +
                      (!st.guest ? '<button class="btn" data-act="newproj">New project</button>' : '') + '</div><div style="height:12px"></div>';
    if (!plist.length) h += '<div class="note">No project yet.' + (st.guest ? ' The owner adds you to them.' : '') + '</div>';
    else h += '<div class="list proj">' + plist.map(function (pr) {
      var open = st.tasks.filter(function (t) { return t.brand === pr.name && !t.done; }).length;
      return '<div class="row" data-act="openproj" data-name="' + esc(pr.name) + '" role="button" tabindex="0"><div class="g"><div class="t">' + esc(pr.name) + '</div>' +
        (pr.private ? '<div class="m">Private</div>' : '') + '</div>' + avStack(inProject(pr), false) + '<span class="cnt">' + open + '</span></div>';
    }).join('') + '</div>';
    if (phone() && !st.guest) h += '<div class="ptop" style="padding-top:16px"><span></span><button class="btn" data-act="newproj">New project</button></div>';
    if (S.newp && !st.guest) h += '<div class="dim" data-act="npclose"></div><div class="sheet newp"><div class="grab"></div><h2>New project</h2>' +
      '<div class="addn"><input id="npname" maxlength="40" placeholder="Project name" aria-label="Project name" autocomplete="off"></div>' +
      '<div class="npb"><button class="btn dark" data-act="npmake" data-priv="1">Only me (private)</button><button class="btn" data-act="npmake">With people</button></div>' +
      '<div class="p">Only me: nobody else sees it. With people: you tick who is in next.</div>' +
      '<div class="sfoot"><span></span><button class="lnk" data-act="npclose">Close</button></div></div>';
    return h;
  }
  function viewProject() {
    var st = S.st, pr = project(S.proj);
    if (!pr) return head('Projects', '') + '<div class="note">That project is not here any more. <a class="lnk" data-go="projects">Projects</a></div>';
    var canPeople = !!(st.owner || pr.mine);
    var avs = avStack(inProject(pr), canPeople);
    var people = canPeople ? '<button class="btn' + (S.sheet ? ' dark' : '') + '" data-act="people">People</button>' : '';
    var what = 'Every line here is a task in ' + esc(pr.name) + '.' + (phone() ? '' : ' Type and press Enter.');
    var addb = '<button class="addt" data-act="add" aria-expanded="' + !!S.add + '">+ Add task</button>';
    var menu = S.pmenu ? '<div class="pmenu" role="menu"><button class="pmi" role="menuitem" data-act="delproj">Delete project</button></div>' : '';
    var dots = '<div class="pmwrap"><button class="dots" data-act="pmenu" aria-label="Project options" aria-haspopup="menu" aria-expanded="' + !!S.pmenu + '">' + IC.dots + '</button>' + menu + '</div>';

    var h = phone() ? '<div class="hd sm" style="padding-bottom:6px"><a class="back" data-go="projects">‹ Projects</a><div class="pjt"><h1>' + esc(pr.name) + '</h1>' + dots + '</div></div>' +
                      '<div class="ptop">' + avs + people + '</div><div class="what2">' + what + '</div>'
                    : '<a class="back" data-go="projects">‹ Projects</a><div class="ptop"><h1>' + esc(pr.name) + '</h1>' +
                      '<div style="display:flex;gap:10px;align-items:center">' + avs + people + addb + dots + '</div></div><div class="what2" style="padding-left:0">' + what + '</div>' +
                      (S.add ? quick() : '');
    var all = st.tasks.filter(function (t) { return t.brand === pr.name; });
    h += lines(all, { edit: true, day: true, noBrand: true, who: true, noFrom: true });
    if (S.pmenu) h += '<div class="pmscrim" data-act="pmclose"></div>';
    if (S.sheet) {
      var inn = inProject(pr);
      h += '<div class="dim" data-act="closesheet"></div><div class="sheet"><div class="grab"></div><h2>People in ' + esc(pr.name) + '</h2>' +
        '<div class="p">Tick a name to let them in. In = they see and can change every task here. Out = they do not see this project.</div>' +
        st.people.map(function (p) {

          var own = st.owner ? p.role === 'owner' : p.person === st.me, on = inn.indexOf(p.person) >= 0;
          return '<div class="pr"' + (own ? '' : ' data-act="inout" data-person="' + esc(p.person) + '" role="button" tabindex="0"') + '>' + av(p.person) +
            '<div class="g" style="flex:1">' + esc(p.name) + (own ? '<div class="m">' + (p.role === 'owner' ? 'Owner' : 'You') + ', always in</div>' : p.role === 'guest' ? '<div class="m">Guest</div>' : '') + '</div>' +
            '<span class="cb sq' + (on ? ' tick' : '') + (own ? ' lock' : '') + '">' + (on ? '✓' : '') + '</span></div>';
        }).join('') + '<div class="sfoot"><span>' + inn.length + ' of ' + st.people.length + ' in</span><button class="lnk" data-act="closesheet">Close</button></div></div>';
    }
    return h;
  }

  function copyText(text, said) {
    var done = function () { toast(said); render(); };
    try { navigator.clipboard.writeText(text).then(done, function () { toast('Press and hold the text to copy it.'); render(); }); }
    catch (x) { toast('Press and hold the text to copy it.'); render(); }
  }

  function viewTeam() {
    var st = S.st;
    if (!st.owner) return head('Team', '') + '<div class="note">Only the owner sees this screen.</div>';
    var h = phone() ? '<div class="hd sm"><a class="back" data-go="more">‹ More</a><h1>Team</h1><div class="sub">Only you see this screen.</div></div>'
                    : '<h1>Team</h1><div class="sub">Only you see this screen.</div><div style="height:18px"></div>';
    if (!S.board && !S.rkteam && !S.rkLoading && BE.board) { S.rkLoading = true; BE.board(1, null).then(function (b) { S.rkLoading = false; S.rkteam = b.rank || null; render(); }, function () { S.rkLoading = false; S.rkteam = null; }); }
    h += rkCard(rkDoc(), false) + '<div class="list tm"' + (rkOn(rkDoc()) ? ' style="margin-top:12px"' : '') + '>' + team().map(function (p) {
      var own = p.role === 'owner', off = st.off.indexOf(p.person) >= 0;
      return '<div class="row" style="min-height:54px">' + av(p.person) + '<div class="g">' + (S.ren === p.person ? '<input class="rnin" id="rnin" data-person="' + esc(p.person) + '" maxlength="40" value="' + esc(p.name) + '" aria-label="New name" autocomplete="off">'
          : '<button class="t rn" data-act="rename" data-person="' + esc(p.person) + '" aria-label="Change the name of ' + esc(p.name) + '" title="Change the name">' + esc(p.name) + '</button>') +
        '<div class="m">' + (own ? 'Owner' : p.role === 'guest' ? 'Guest' : 'Member') + '</div></div>' +
        '<button class="sw' + (off ? ' on' : '') + '" data-act="off" data-person="' + esc(p.person) + '" data-off="' + (off ? '' : '1') + '">' + (off ? 'Off today' : 'In today') + '</button>' +
        (own ? '' : '<button class="rm" data-act="rmperson" data-person="' + esc(p.person) + '">Remove</button>') + '</div>';
    }).join('') + '</div>';
    h += '<div class="addn"><input id="addname" maxlength="40" placeholder="Add a name..." aria-label="Add a name" autocomplete="off"><button class="btn dark" data-act="addperson">Add</button></div>';
    h += '<div class="inv">This copy lives in one browser, so there are no invites and no logins.<br>' +
      'If you remove someone, their private tasks and their Blank page are deleted. Their open project tasks stay and show "no one".<br>Tap "In today" to mark someone off for today on the Board.</div>';
    return h + rkSheet();
  }

  function resultCount() { var q = String(S.q || '').toLowerCase(); return q ? N.notes.filter(function (n) { return n.text.toLowerCase().indexOf(q) >= 0; }).length : 0; }
  function searchPaint(scroll) {
    var cnt = document.getElementById('scnt'), n = resultCount();
    if (S.mi >= n || S.mi < 0) S.mi = 0;
    if (cnt) { cnt.textContent = !String(S.q || '').trim() ? '' : n ? (S.mi + 1) + ' of ' + n : 'No match'; cnt.className = 'scnt' + (n || !String(S.q || '').trim() ? '' : ' none'); }
    var sc = document.getElementById('bscroll'), sq = !!(S.sq && String(S.q || '').trim()), pg1 = box();
    if (sc && pg1 && sc.hidden === sq) { sc.hidden = !sq; pg1.hidden = sq; }
    if (sc && sq) { sc.innerHTML = resultsHTML(); if (scroll) { var c = sc.querySelector('.bres.cur'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center' }); } }
  }
  function stepSearch(d) {
    var n = resultCount();
    if (!n) return;
    S.mi = (S.mi + d + n) % n;
    searchPaint(true);
  }
  function closeSearch() {
    S.sq = false; S.q = ''; S.mi = 0; render();
    focusNote(); landAtEnd();
  }
  function searchBox() { return ''; }

  function topLine() {
    var p = phone(), home = window.TASKS_HOME ? '<a class="lnk" href="' + esc(window.TASKS_HOME) + '">\u2039 ' + (p ? 'Blog' : 'Back to blog') + '</a>' : '';
    return '<div class="local demo">' + home + '<span>' + (S.st.sample ? 'Sample data' + (p ? '' : '. Saved only in this browser.') : 'Saved only in this browser') + '</span>' +
      (S.st.sample ? '<button class="lnk" data-act="wipe">Start empty</button>' : '') + '<button class="lnk" data-act="samples">' + (S.st.sample ? 'Reset' : 'Show samples') + '</button></div>';
  }

  var PLACES = [['today', 'Today'], ['list', 'List'], ['blank', 'Blank'], ['projects', 'Projects'], ['more', 'More']];
  var VIEWS = { today: viewToday, list: viewList, blank: viewBlank, more: viewMore, board: viewBoard, projects: viewProjects, project: viewProject, team: viewTeam, activity: viewActivity, habits: viewHabits, agents: viewAgents };
  function navA(p, on, cls) {
    return '<a data-go="' + p[0] + '"' + (cls || on ? ' class="' + (cls || '') + (on ? ' on' : '') + '"' : '') + (on ? ' aria-current="page"' : '') + '>' + IC[p[0]] + '<span>' + p[1] + '</span></a>';
  }

  var THEME_KEY = 'tasksapp.theme.', THEME_LAST = 'tasksapp.theme.last';
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v) window.localStorage.setItem(k, v); else window.localStorage.removeItem(k); } catch (e) {  } }
  function phoneDark() { try { return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; } }
  function savedTheme() { var v = S.st ? lsGet(THEME_KEY + S.st.me) : null; return v === 'light' || v === 'dark' ? v : null; }
  function effTheme() { return savedTheme() || (phoneDark() ? 'dark' : 'light'); }
  function applyTheme() {
    var t = savedTheme(), root = document.documentElement, tc = document.getElementById('tc');
    if (t) root.setAttribute('data-theme', t); else if (root.removeAttribute) root.removeAttribute('data-theme');
    lsSet(THEME_LAST, t || '');
    if (tc) tc.setAttribute('content', effTheme() === 'dark' ? '#111113' : '#f1f1f2');
  }
  function toggleTheme() {
    var next = effTheme() === 'dark' ? 'light' : 'dark';
    var phoneTheme = phoneDark() ? 'dark' : 'light';
    lsSet(THEME_KEY + S.st.me, next === phoneTheme ? '' : next);
    applyTheme(); render();
  }

  function syncQa(show) {
    var h = document.getElementById('qaf');
    if (!show) { if (h) h.parentNode.removeChild(h); return; }
    if (!h) {
      h = document.createElement('div'); h.id = 'qaf'; h.className = 'qaf'; h.innerHTML = quick(); document.body.appendChild(h);
      h.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && e.target.id === 'qin') { e.preventDefault(); addTask(e.target); }
        else if (e.key === 'Escape') { e.preventDefault(); escape(); }
      });
      h.addEventListener('input', function (e) {
        if (e.target.id !== 'qin') return;
        S.addText = e.target.value; var g = document.getElementById('qhint'); if (g) g.textContent = addHint(S.addText);
      });
    }
    var qi = document.getElementById('qin'), inProj = S.view === 'project' && S.proj;
    if (qi) qi.placeholder = inProj ? 'Add a task to ' + S.proj : 'Add a task';
  }
  function render() {
    if (S.st) { applyTheme(); syncPhotos(); }
    if (!S.st) {
      root.innerHTML = '<div class="note" style="padding:40px 20px">' + esc(S.loadErr || 'Opening Tasks...') +
        (S.loadErr ? ' <a class="lnk" data-act="reload">Try again</a>' : '') + '</div>';
      return;
    }
    if (D && D.on) { S.redraw = true; return; }
    S.redraw = false;
    if (S.view === 'habits' && !habOn()) S.view = 'today';
    if (S.view === 'more' && !phone()) S.view = 'board';
    var keepNew = document.getElementById('newin'), typed = keepNew ? keepNew.value : '';
    var pgOld = box(), pgOn = !!pgOld && document.activeElement === pgOld;
    root.classList.toggle('u-bd', S.view === 'board');
    document.documentElement.classList.toggle('onblank', S.view === 'blank');
    var scrollEl = document.querySelector('.main'), sc = scrollEl ? scrollEl.scrollTop : 0, wy = window.pageYOffset || 0;
    var keepTin = keepFields();
    var body = (VIEWS[S.view] || viewToday)();
    var pg = S.view === 'project' ? ' pg' : S.view === 'more' ? ' morepg' : '';
    var blank = S.view === 'blank';
    var keepSin = document.activeElement && document.activeElement.id === 'sin';
    if (!blank) S.sq = false;
    var tabOn;
    if (phone()) tabOn = (S.view === 'board' || S.view === 'team' || S.view === 'activity' || S.view === 'habits' || S.view === 'agents') ? 'more' : S.view === 'project' ? 'projects' : S.view;
    else tabOn = S.view === 'project' ? 'projects' : S.view;
    var adds = S.view === 'today' || S.view === 'list' || S.view === 'project';
    if (!blank) body = topLine() + body;
    var t = S.toast ? '<div class="toast" role="status">' + esc(S.toast.text) + (S.toast.undo ? '<u data-act="undo">' + esc(S.toast.label) + '</u>' : '') +
      (S.toast.key && !phone() ? '<i>' + (MAC ? '⌘ Z' : 'Ctrl Z') + '</i>' : '') + '</div>' : '';
    var html, BODY = '\u0001';
    if (phone()) {
      html = '<div class="phone' + pg + (blank ? ' bl' : '') + (adds && S.add ? ' qo' : '') + '">' + BODY + t +
        (adds && !S.add ? '<button class="fab" data-act="add" aria-label="Add a task">' + IC.plus + '</button>' : '') +
        (adds && S.add ? '<div class="scrim" data-act="addclose"></div>' : '') +
        '<div class="nav">' + PLACES.map(function (p) { return navA(p, tabOn === p[0]); }).join('') + '</div></div>';
    } else {
      html = '<div class="desk"><div class="side"><div class="logo">Tasks</div>' +
        [['today', 'Today'], ['list', 'List'], ['blank', 'Blank'], ['projects', 'Projects']].map(function (p) { return navA(p, tabOn === p[0]); }).join('') +
        navA(['board', 'Board'], tabOn === 'board') +
        (S.st.owner ? [['team', 'Team']] : []).concat(S.st.guest ? [] : [['activity', 'Activity'], ['agents', 'Agents']]).map(function (p) { return navA(p, tabOn === p[0]); }).join('') +
        '<div class="bot"><div class="mrow"><button class="mepic" data-act="myphoto" aria-label="Change your photo" title="Change your photo">' + av(S.st.me) + '</button>' +
        '<div class="me">Signed in as ' + esc(nameOf(S.st.me)) + '</div>' + themeBtn() + '</div>' +
        '</div></div>' +
        '<div class="main' + pg + (S.view === 'board' ? ' wide' : '') + (blank ? ' bl' : '') + '">' + (S.view === 'board' || blank ? BODY : '<div class="col4">' + BODY + '</div>') + '</div>' + t +
        '</div>';
    }
    if (blank && N.frame === html && pgOld && !pgOld.disabled) {
      paintAll(); if (S.focusSin) { var s1 = document.getElementById('sin'); if (s1) s1.focus(); S.focusSin = false; }
      searchPaint(false); return;
    }
    N.frame = blank ? html : null;
    var pgTop = pgOld ? pgOld.scrollTop : 0;
    root.innerHTML = html.replace(BODY, function () { return body; });
    if (blank) {
      var pgNew = box();
      if (pgOld && !pgOld.disabled && pgNew) { pgOld.hidden = pgNew.hidden; pgNew.parentNode.replaceChild(pgOld, pgNew); pgOld.scrollTop = pgTop; if (pgOn) { try { pgOld.focus({ preventScroll: true }); } catch (x) { pgOld.focus(); } } }
      else { N.segs = null; N.pv = ''; }
      paintList(); watchPad();
    }
    var ni = document.getElementById('newin');
    if (ni) { ni.value = typed; if (S.focusNew) ni.focus(); }
    var si = document.getElementById('sin');
    if (si) { si.value = S.q; if (S.focusSin || keepSin) si.focus(); S.focusSin = false; }
    searchPaint(false);
    if (phone()) syncQa(adds && S.add);
    var qi = document.getElementById('qin');
    if (qi) { if (qi.value !== S.addText) qi.value = S.addText; if (document.activeElement !== qi) qi.focus(); }
    if (S.focusEd) {
      var ed = root.querySelector('.ed');
      if (ed) { ed.focus(); try { ed.setSelectionRange(ed.value.length, ed.value.length); } catch (x) {  } }
    }
    if (keepTin && !pgOn) restoreFields(keepTin);
    var m2 = document.querySelector('.main');
    if (m2) m2.scrollTop = sc;
    if (phone() && wy) window.scrollTo(0, wy);
    S.focusNew = false; S.focusEd = false;
  }

  function go(view, same) {
    flushNotes();
    if (view === 'page') view = 'list';
    if (view === 'more' && !phone()) view = 'board';
    if (!VIEWS[view] || (view === 'habits' && !habOn())) view = 'today';
    clearThree();
    S.sq = false; S.q = '';
    S.view = view; S.cur = null; S.add = false; S.toast = null; S.sheet = null; S.newp = null; S.pmenu = false; S.bo = false; S.bp = null; S.pd = null; S.bproj = null; S.pdet = null;
    var hash = '#' + view + (view === 'project' ? '/' + encodeURIComponent(S.proj || '') : '');
    if (location.hash !== hash) history[same || !location.hash ? 'replaceState' : 'pushState'](null, '', hash);
    if (view === 'board') loadMode();
    if (view === 'blank') loadNotes();
    if (view === 'activity') loadActivity();
    if (view === 'agents') loadAgents();
    if (view === 'habits') habLoad();
    if (view === 'more') mqLoad();
    render();
    window.scrollTo(0, 0);
    if (view === 'blank' && N.loaded) { focusNote(); landAtEnd(); refreshNotes(); }
  }
  function boardBack() { S.bo = false; S.bp = null; S.pd = null; S.bproj = null; S.pdet = null; render(); }
  function boardSub() { if (phone() && !(history.state && history.state.sub)) history.pushState({ sub: 1 }, '', location.hash); }
  function loadState(loud) {
    return BE.state().then(function (st) { S.st = st; S.loadErr = null; render(); if (S.view === 'more' && !S.mq) mqLoad(); },
      function (e) {
        if (!S.st) { S.loadErr = e.message; render(); } else if (loud) { toast('Could not refresh: ' + (e.message || 'no internet')); render(); } });
  }
  function samePeriod(r) { var c = bdRange(); return c[0] === r[0] && c[1] === r[1]; }
  function loadPerson(who) {
    var r = bdRange();
    return BE.personRange(who, r[0], r[1]).then(function (pd) { var c = bdRange(); if (S.bp === who && pd.from === c[0] && pd.to === c[1]) { S.pd = pd; render(); } },
      function (e) { if (S.bp === who && samePeriod(r)) { S.bp = null; toast(e.message); render(); } });
  }
  function loadCurrent() { return S.bview === 'projects' ? loadProjects() : loadBoard(); }
  function loadProjects(skipProject) {
    return BE.projectsBoard(S.days).then(function (p) { S.berr = null; S.pboard = p; if (S.view === 'board' && S.bview === 'projects') render(); if (S.bproj && !skipProject) loadProject(S.bproj); }, boardErr);
  }
  function loadProject(name) {
    var r = bdRange();
    return BE.projectRange(name, r[0], r[1]).then(function (pd) { var c = bdRange(); if (S.bproj === name && pd.from === c[0] && pd.to === c[1]) { S.pdet = pd; render(); } },
      function (e) { if (S.bproj === name && samePeriod(r)) { S.bproj = null; toast(e.message); render(); } });
  }
  function loadWindow(f, t) {
    var view = S.bview === 'projects' ? 'projects' : 'people', filt = S.bview === 'projects' ? '' : (S.bfilt || '');
    var key = f + '|' + t + '|' + view + '|' + filt;
    var seq = S.wseq = (S.wseq || 0) + 1;
    return BE.window(f, t, view, filt || null).then(function (w) { if (seq !== S.wseq) return; w.key = key; S.win = w; if (S.view === 'board') render(); },
      function (e) { if (seq !== S.wseq) return; S.bmode = 'day'; S.bday = null; S.bend = null; S.bmonth = null; S.brange = null; S.bsheet = false; S.win = null; S.days = 1; toast(e.message); render(); loadCurrent(); });
  }
  function loadDone(r) {
    var key = bdDoneKey(), filt = S.bfilt || null, seq = S.dseq = (S.dseq || 0) + 1;
    return BE.doneList(r[0], r[1], filt, 0).then(function (d) {
      if (seq !== S.dseq) return; S.done = { items: d.items, more: d.more, next: d.next, total: d.total, key: key }; if (S.view === 'board') render();
    }, function (e) { if (seq !== S.dseq) return; S.bview = 'people'; toast(e.message); render(); loadMode(); });
  }
  function loadMode() {
    var r = bdRange(), today = S.st.today, pv = S.bview === 'projects';
    if (S.bp) loadPerson(S.bp);
    if (S.bproj) loadProject(S.bproj);
    if (S.bview === 'done') return loadDone(r);
    if (S.bmode === 'week' && r[1] === today) { S.days = 7; return pv ? loadProjects(true) : loadBoard(); }
    if (S.bmode === 'day' && r[0] === today && r[1] === today) { S.days = 1; return pv ? loadProjects(true) : loadBoard(); }
    return loadWindow(r[0], r[1]);
  }
  function boardErr(e) { S.berr = e.message; if (S.view === 'board') render(); }
  function bdOpening() { return '<div class="note">' + (S.berr ? esc(S.berr) + ' <a class="lnk" data-act="bretry">Try again</a>' : 'Opening the Board...') + '</div>'; }
  function loadBoard() {
    return BE.board(S.days, S.bfilt || null).then(function (b) { S.berr = null; S.board = b; if (S.view === 'board') render(); }, boardErr);
  }

  function setStatus(text, bad) {
    N.status = text; N.bad = !!bad;
    var el = document.getElementById('nstat');
    if (el) { el.textContent = text; el.className = 'nstat' + (bad ? ' bad' : ''); }
  }

  function nkey() { return 'tasksapp.blank.' + S.st.me; }
  function nidxKey() { return nkey() + '.index'; }
  function nnoteKey(id) { return nkey() + '.n.' + id; }
  function quotaSaid() {
    if (N.quotaSaid) return;
    N.quotaSaid = true;
    setStatus('This phone is too full to keep a copy of your notes. ', true);
  }
  function writeNote(n) {
    try { localStorage.setItem(nnoteKey(n.id), JSON.stringify({ tab: n.tab, text: n.text, created: n.created, at: n.at, base: n.base, dirty: n.dirty, lost: n.dirty && n.lost ? n.lost.slice(-1) : undefined })); if (!N.kept) setStatus(''); N.kept = true; return true; }
    catch (e) { N.kept = false; quotaSaid(); return false; }
  }
  function writeIndex() {
    try { localStorage.setItem(nidxKey(), JSON.stringify({ v: 3, ids: N.notes.map(function (n) { return n.id; }), bottom: N.bottom, tabs: N.tabs })); return true; }
    catch (e) { N.kept = false; quotaSaid(); return false; }
  }
  function flushKeep() {
    clearTimeout(N.keepT); N.keepBy = 0;
    if (!ONLINE || !S.st) return;
    var ids = Object.keys(N.keepIds || {}); N.keepIds = {};
    ids.forEach(function (id) { var n = nAt(id); if (n) writeNote(n); });
    writeIndex();
  }
  function scheduleKeep(id) {
    if (!ONLINE) return;
    N.keepIds = N.keepIds || {}; N.keepIds[id] = 1;
    if (!N.keepBy) N.keepBy = Date.now() + 1500;
    clearTimeout(N.keepT); N.keepT = setTimeout(flushKeep, Math.max(0, Math.min(300, N.keepBy - Date.now())));
  }
  function nreadTabs() { try { return (JSON.parse(localStorage.getItem(nidxKey()) || 'null') || {}).tabs || null; } catch (e) { return null; } }
  function nreadAll() {
    var out = [], idx = null;
    try { idx = JSON.parse(localStorage.getItem(nidxKey()) || 'null'); } catch (e) { idx = null; }
    if (idx && idx.v === 3) {
      (idx.ids || []).forEach(function (id) {
        try { var d = JSON.parse(localStorage.getItem(nnoteKey(id)) || 'null'); if (d) out.push({ id: id, tab: d.tab, text: d.text, created: d.created, at: d.at, base: d.base, dirty: d.dirty, lost: d.lost }); } catch (e) {  }
      });
    }
    var old = null;
    try { old = JSON.parse(localStorage.getItem(nkey()) || 'null'); } catch (e) { old = null; }
    if (old && old.v === 2 && old.notes) old.notes.forEach(function (n) { out.push({ id: n.id, tab: n.tab, text: n.text, created: n.created, at: n.at, base: n.base, dirty: n.dirty }); });
    else if (old && old.dirty && old.text) out.push({ id: genId(), tab: null, text: old.text, created: nowSec(), at: 0, base: null, dirty: true });
    return out;
  }
  function nshow() {
    N.loaded = true;
    if (S.view === 'blank') { render(); focusNote(); landAtEnd(); }
  }

  function refreshNotes() {
    if (!ONLINE || !N.loaded || N.fresh || (N.synced && (N.saving || anyDirty()))) return;
    N.fresh = true; clearTimeout(N.syncT);
    BE.blank().then(function (r) {
      N.fresh = false;
      if (N.synced && (N.saving || anyDirty())) return;
      if (!N.synced) { N.synced = true; if (/^No internet\. Your/.test(N.status)) setStatus(''); }
      (r.notes || []).forEach(function (sn) {
        var l = nAt(sn.id);
        if (!l) N.notes.push({ id: sn.id, tab: sn.tab, text: norm(sn.text), created: sn.created, at: sn.at, base: sn.at, dirty: false });
        else if (!l.dirty && sn.at > l.at) { l.text = norm(sn.text); l.at = l.base = sn.at; }
        else return;
        scheduleKeep(sn.id);
      });
      sortNotes(); fromServer(r); openTabStays();
      if (S.view === 'blank') paintAll();
      flushKeep(); saveNext();
    }, function () { N.fresh = false; if (!N.synced) N.syncT = setTimeout(refreshNotes, 5000); });
  }
  function openTabStays() { if (!N.tabs.some(function (t) { return t.id === N.tab; })) { var lt = lastTab(); N.tab = N.tabs.some(function (t) { return t.id === lt; }) ? lt : N.tabs.length ? N.tabs[0].id : null; } }
  function sortNotes() { N.notes.sort(function (a, b) { return a.created - b.created || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); }); }
  function loadNotes() {
    if (N.loaded) return;
    var local = ONLINE ? nreadAll() : [], kept = ONLINE ? nreadTabs() : null;
    if (kept && local.length) {
      local.forEach(function (l) { l.text = norm(l.text); });
      N.notes = local; N.tabs = kept; N.bottom = null; sortNotes(); openTabStays();
      nshow(); refreshNotes(); return;
    }
    BE.blank().then(function (r) {
      N.synced = true; N.tabs = r.tabs || [];
      var lt = lastTab(); if (lt && N.tabs.some(function (t) { return t.id === lt; })) N.tab = lt;
      var byId = {}; local.forEach(function (l) { byId[l.id] = l; });
      var seen = {}, out = [];
      (r.notes || []).forEach(function (n) {
        var l = byId[n.id]; seen[n.id] = 1;

        out.push(l && l.dirty ? { id: n.id, tab: n.tab, text: norm(l.text), created: n.created, at: n.at, base: l.base, dirty: true, lost: l.lost } : { id: n.id, tab: n.tab, text: norm(n.text), created: n.created, at: n.at, base: n.at, dirty: false });
      });
      local.forEach(function (l) { if (!seen[l.id] && l.dirty) out.push({ id: l.id, tab: l.tab, text: norm(l.text), created: l.created, at: 0, base: null, dirty: true, lost: l.lost }); });
      N.notes = out; sortNotes();
      N.bottom = null;
      setStatus('');
      if (ONLINE) { N.notes.forEach(function (n) { writeNote(n); }); writeIndex(); try { localStorage.removeItem(nkey()); } catch (e) {  } }
      nshow(); saveNext();
    }, function () {
      local.forEach(function (l) { l.text = norm(l.text); }); N.notes = local; sortNotes(); N.bottom = null;
      nshow(); setStatus('No internet. Your notes show when it is back.', true); N.syncT = setTimeout(refreshNotes, 5000);
    });
  }
  function merge(server, mine) {
    if (mine.indexOf(server) >= 0) return mine;
    if (server.indexOf(mine) >= 0) return server;
    return server + '\n\n' + mine;
  }

  function saveNext() {
    clearTimeout(N.timer); N.sendBy = 0;
    if (N.saving) return;
    var n = null;
    for (var i = 0; i < N.notes.length; i++) {
      var c = N.notes[i];
      if (c.dirty && !c.stop && !(c.base == null && c.tab && N.tabWait && N.tabWait[c.tab])) { n = c; break; }
    }
    if (!n) return;
    var sent = n.text, body = { op: 'save', id: n.id, text: sent, created: n.created, base: n.base == null ? undefined : n.base };
    var wasNew = n.base == null, sentTab = n.tab;
    if (wasNew) body.tab = n.tab;
    N.saving = true;
    var late, limit = new Promise(function (_, rej) { late = setTimeout(function () { rej({ network: true, lost: true }); }, window.TASKS_SAVE_WAIT_MS || 20000); });
    Promise.race([BE.blankSave(body), limit]).then(function (r) {
      N.saving = false; clearTimeout(late);
      if (r && r.conflict && n.lost && n.lost.indexOf(r.text) >= 0) {
        n.at = n.base = r.at; n.lost = null;
        if (n.text === r.text) { n.dirty = false; clearStatus(); }
      } else if (r && r.conflict) {
        var typedNow = n.text, mine = { id: genId(), tab: n.tab, text: typedNow, created: n.created + 0.001, at: 0, base: null, dirty: true };
        n.text = norm(r.text); n.at = r.at; n.base = r.at; n.dirty = false;
        if (typedNow.trim()) {
          N.notes.push(mine); sortNotes(); scheduleKeep(mine.id);
          (N.segs || []).forEach(function (g) { if (g.id === n.id) g.id = mine.id; });
          if (N.bottom === n.id) N.bottom = mine.id;
        } else if (N.bottom === n.id) N.bottom = null;
        paintList();
      } else {
        n.at = r && r.at ? r.at : n.at; n.base = n.at || null;
        if (wasNew && r && r.tab !== undefined) n.tab = r.tab;
        else if (!wasNew && r && r.tab !== undefined && n.tab === sentTab && r.tab !== n.tab && !(N.moving && N.moving[n.id])) {
          n.tab = r.tab;
          if (document.activeElement !== box() || selNotes().indexOf(n.id) < 0) paintList();
        }
        n.lost = null;
        if (n.text === sent) { n.dirty = false; clearStatus(); }
      }
      if (ONLINE) scheduleKeep(n.id);
      saveNext();
    }, function (e) {
      N.saving = false; clearTimeout(late);
      if (e && (e.network || e.busy)) { n.lost = (n.lost || []).concat([sent]).slice(-3); if (ONLINE) scheduleKeep(n.id); }
      if (e && e.busy) {
        setStatus('The server is busy. Kept on this device, trying again...', !N.kept);
        N.timer = setTimeout(saveNext, 4000);
        return;
      }
      if (e && e.refused) {
        n.stop = true;
        setStatus(e.message, true);
        if (ONLINE) scheduleKeep(n.id);
        saveNext();
        return;
      }
      setStatus(N.kept ? 'No internet. Kept on this device, sent when it is back.' : 'Not saved. Check the connection. Trying again...', !N.kept);
      N.timer = setTimeout(saveNext, 4000);
    });
  }
  function clearStatus() { if (N.kept && !N.notes.some(function (x) { return x.stop; })) setStatus(''); }
  function flushNotes() { if (N.notes.some(function (n) { return n.dirty; })) saveNext(); }
  function anyDirty() { return N.notes.some(function (n) { return n.dirty; }); }

  var TAB_MAX = 100, TAB_LEN = 24, TAB_WAIT_MS = 8000, TAB_TRIES = 5;

  function lastKey() { return 'tasksapp.blank.lasttab.' + S.st.me; }
  function rememberTab() { try { if (N.tab) window.localStorage.setItem(lastKey(), N.tab); else window.localStorage.removeItem(lastKey()); } catch (e) {  } }
  function lastTab() { try { return window.localStorage.getItem(lastKey()); } catch (e) { return null; } }

  function openTab(id) {
    flushNotes();
    N.tab = id; N.bottom = null; N.menu = null; N.tadd = false;
    rememberTab();
    paintAll();
    landAtEnd();
    if (S.view === 'blank' && N.loaded) focusNote();
  }
  function tabRefuses(name) {
    var low = name.toLowerCase();
    if (!name || name.length > TAB_LEN) return true;
    if (N.tabs.length >= TAB_MAX) return true;
    return N.tabs.some(function (t) { return t.name.toLowerCase() === low; });
  }
  function tabFail(e) {
    setStatus(e && e.network ? 'Changing tabs needs internet. Try again when it is back.' : (e && e.message) || 'Not changed.', true);
    syncTabs();
  }

  function fromServer(r) {
    var gone = N.delPending || {};
    N.tabs = (r.tabs || []).filter(function (t) { return !gone[t.id]; });
    (r.notes || []).forEach(function (sn) { var l = nAt(sn.id); if (l && !l.dirty && !(N.moving && N.moving[l.id]) && !gone[sn.tab]) l.tab = sn.tab; });
  }
  function syncTabs() {
    if (!ONLINE) return;
    BE.blank().then(function (r) {
      fromServer(r);
      if (N.tab !== null && !N.tabs.some(function (t) { return t.id === N.tab; })) N.tab = null;
      if (S.view === 'blank') paintAll();
    }, function () {  });
  }
  function tabAdd(raw) {
    var name = String(raw || '').trim();
    N.tadd = false;
    if (tabRefuses(name)) { paintAll(); return; }
    var id = genId(), done, notesId = null;
    if (!N.tabs.length && N.notes.some(function (n) { return n.tab === null; })) {
      if (name.toLowerCase() === 'notes') notesId = id;
      else { notesId = genId(); N.tabs.push({ id: notesId, name: 'Notes', created: nowSec() - 1 }); }
      N.notes.forEach(function (n) { if (n.tab === null) n.tab = notesId; });
    }
    N.tabs.push({ id: id, name: name, created: nowSec() });
    N.tabWait = N.tabWait || {};
    N.tabWait[id] = new Promise(function (res) { done = res; });
    N.tabWait[id].then(function () { saveNext(); });
    openTab(id);
    var ok = function (r) {
      if (r && r.tabs) N.tabs = r.tabs;
      delete N.tabWait[id]; done();
      if (notesId && (!r || r.notes_tab !== notesId)) syncTabs();
      if (S.view === 'blank') paintAll();
    }, bad = function (e) {
      N.tabs = N.tabs.filter(function (t) { return t.id !== id; });
      if (N.tab === id) N.tab = null;
      if (notesId) {
        N.tabs = N.tabs.filter(function (t) { return t.id !== notesId; });
        N.notes.forEach(function (n) { if (n.tab === notesId) n.tab = null; });
        if (N.tab === notesId) N.tab = null;
      }
      delete N.tabWait[id]; done();
      tabFail(e); if (S.view === 'blank') paintAll();
    };
    var tries = 0, wait = window.TASKS_TAB_WAIT_MS || TAB_WAIT_MS;
    var send = function () {
      tries += 1;
      var timer, limit = new Promise(function (_, rej) { timer = setTimeout(function () { rej({ timeout: true }); }, wait); });
      Promise.race([BE.blankSave({ op: 'tab_add', id: id, name: name, notes_id: notesId }), limit]).then(function (r) { clearTimeout(timer); ok(r); }, function (e) {
        clearTimeout(timer);
        if (e && e.timeout && tries < TAB_TRIES) return send();
        bad(e && e.timeout ? { network: true, message: 'Changing tabs needs internet. Try again when it is back.' } : e);
      });
    };
    send();
  }
  function tabRename(id, raw) {
    var name = String(raw || '').trim(), t = N.tabs.filter(function (x) { return x.id === id; })[0];
    N.menu = null;
    if (!t || !name || name === t.name || tabRefuses(name)) { paintAll(); return; }
    var old = t.name; t.name = name; paintAll();
    BE.blankSave({ op: 'tab_rename', id: id, name: name }).then(function (r) { if (r && r.tabs) N.tabs = r.tabs; paintAll(); },
      function (e) { t.name = old; tabFail(e); paintAll(); });
  }
  function tabDelete(id, to) {
    var gone = N.tabs.filter(function (x) { return x.id === id; })[0], moved = [];
    N.menu = null;
    if (!gone) { paintAll(); return; }
    var wasOpen = N.tab === id;
    var rest = N.tabs.filter(function (x) { return x.id !== id; });
    var target = rest.length ? (rest.filter(function (x) { return x.id === to; })[0] || rest[0]).id : null;
    N.tabs = rest;
    N.delPending = N.delPending || {}; N.delPending[id] = 1;
    N.notes.forEach(function (n) { if (n.tab === id) { n.tab = target; moved.push(n.id); } });
    if (N.tab === id) N.tab = target;
    paintAll();
    BE.blankSave({ op: 'tab_del', id: id, to: target }).then(function (r) { delete N.delPending[id]; if (r && r.tabs) N.tabs = r.tabs; syncTabs(); if (S.view === 'blank') paintAll(); },
      function (e) { delete N.delPending[id];
        if (!(e && e.refused) && !N.tabs.some(function (t) { return t.id === id; })) { N.tabs.push(gone); N.tabs.sort(function (a, b) { return a.created - b.created; }); }
        if (!(e && e.refused)) {
          moved.forEach(function (nid) { var n = nAt(nid); if (n && n.tab === target) n.tab = id; });
          if (wasOpen && N.tab === target) N.tab = id;
        }
        tabFail(e); if (S.view === 'blank') paintAll();
      });
  }
  function noteMove(id, to) {
    var n = nAt(id); N.menu = null;
    if (!n) { paintAll(); return; }
    var old = n.tab; n.tab = to || null; if (N.bottom === id) N.bottom = null; paintAll();
    N.moving = N.moving || {}; N.moving[id] = (N.moving[id] || 0) + 1;
    var moved = function () { N.moving[id] -= 1; if (!N.moving[id]) delete N.moving[id]; };
    BE.blankSave({ op: 'move', id: id, tab: to || null }).then(function () { moved(); },
      function (e) { moved(); n.tab = old; tabFail(e); paintAll(); });
  }

  function openSearchResult(id) {
    var show = function () {
      var rn = nAt(id), ok = !!(rn && rn.tab && N.tabs.some(function (t) { return t.id === rn.tab; }));
      N.tab = ok ? rn.tab : null;
      var off = rn ? Math.max(0, rn.text.toLowerCase().indexOf(String(S.q || '').toLowerCase())) : 0; S.sq = false; S.q = ''; S.mi = 0; N.menu = null;
      render(); cleanPage(); showNote(id, off);
    };
    flushNotes();
    show();
    if (!ONLINE || N.opening) return;
    N.opening = true;
    BE.blank().then(function (r) {
      N.opening = false;
      fromServer(r);
      var rn = nAt(id), ok = !!(rn && rn.tab && N.tabs.some(function (t) { return t.id === rn.tab; }));
      if (rn && N.tab !== (ok ? rn.tab : null) && S.view === 'blank' && !S.sq && !anyDirty()) { N.tab = ok ? rn.tab : null; paintAll(); }
    }, function () { N.opening = false; });
  }

  function holdStart(el, kind) {
    clearTimeout(N.holdT);
    N.holdT = setTimeout(function () {
      N.holdUntil = Date.now() + 800;
      var r = el.getBoundingClientRect();
      if (kind === 'tab') N.menu = menuAt('tab', el.getAttribute('data-tab'), r.left, r.top, r.bottom);
      else N.menu = menuAt('note', el.getAttribute('data-id'), r.left, r.top, r.bottom);
      paintAll();
    }, 500);
  }
  function holdCancel() { clearTimeout(N.holdT); }

  root.addEventListener('click', function (e) {
    if (S.noClick) { e.stopPropagation(); e.preventDefault(); return; }
    var a = e.target.closest('[data-act],[data-go]');
    if (N.menu && !e.target.closest('#bmenu,#bconfirm') && !(a && a.dataset.act === 'tabopen')) { if (N.holdUntil && Date.now() < N.holdUntil) return; N.menu = null; if (!a) { paintAll(); return; } }
    if (!a || !root.contains(a)) { if (!tapPaper(e)) tapOutside(e.target); return; }
    if (a.dataset.go) { go(a.dataset.go); return; }
    var act = a.dataset.act, id = a.dataset.id;
    if (N.holdUntil && Date.now() < N.holdUntil && act !== 'tmcancel') { e.preventDefault(); return; }
    if (act === 'untick') op({ op: act, id: id });
    else if (act === 'tick') op({ op: 'tick', id: id }, null, function (x) { if (isLock(x.message)) { door(id); render(); } });
    else if (act === 'locked') { door(id); render(); }
    else if (act === 'gowait') { go('list'); var wr = root.querySelector('.wt .blk'); if (wr && wr.scrollIntoView) wr.scrollIntoView({ block: 'center' }); }
    else if (act === 'theme') toggleTheme();
    else if (act === 'mquote') mqLoad();
    else if (act.indexOf('hab') === 0) habTap(a);
    else if (act === 'search') { S.sq = true; S.q = ''; S.mi = 0; S.focusSin = true; N.menu = null; render(); }
    else if (act === 'tabopen') { var tb = a.getAttribute('data-tab') || null; if (tb && N.tab === tb) { var tr0 = a.getBoundingClientRect(); N.menu = menuAt('tab', tb, tr0.left, tr0.top, tr0.bottom); paintAll(); } else openTab(tb); }
    else if (act === 'tadd') { N.tadd = !N.tadd; N.menu = null; paintAll(); if (N.tadd) { var ti = document.getElementById('tin'); if (ti) ti.focus(); } }
    else if (act === 'tmrename') { N.menu = null; N.tren = id; paintAll(); var tr = document.getElementById('tren'); if (tr) { tr.focus(); tr.select(); } }
    else if (act === 'tmdelete') { N.menu = { kind: 'confirm', id: id }; paintAll(); }
    else if (act === 'tmcancel') { N.menu = null; paintAll(); }
    else if (act === 'tmconfirm') { var mt = document.getElementById('bmoveto'); tabDelete(id, mt ? mt.value : null); }
    else if (act === 'tmmove') { N.menu.ids = selNotes(); N.menu.kind = 'note'; paintAll(); }
    else if (act === 'mvto') { var mids = (N.menu && N.menu.ids) || []; N.menu = null; mids.forEach(function (mid) { noteMove(mid, a.getAttribute('data-to') || null); }); }
    else if (act === 'nres') openSearchResult(id);
    else if (act === 'sclose') closeSearch();
    else if (act === 'sprev') stepSearch(-1);
    else if (act === 'snext') stepSearch(1);
    else if (act === 'later') { S.later = !S.later; render(); }
    else if (act === 'add') { S.add = !S.add; S.cur = null; S.toast = null; render(); }
    else if (act === 'addclose') { S.add = false; render(); }
    else if (act === 'undo') { var u = S.toast && S.toast.undo; S.toast = null; if (u) u(); else render(); }
    else if (act === 'kids') { S.open[id] = !S.open[id]; render(); }
    else if (act === 'indent') moveIn(id);
    else if (act === 'outdent') op({ op: 'outdent', id: id });
    else if (act === 'samples') { if (window.confirm('Bring back the sample data? Your own tasks here are deleted.')) { BE.startSample(); location.reload(); } }
    else if (act === 'wipe') { if (window.confirm('Start empty? The tasks, notes and habits here are deleted.')) { BE.startEmpty(); location.reload(); } }
    else if (act === 'sel') { if (S.cur !== id) { S.cur = id; S.add = false; render(); var pk = root.querySelector('.pick'); if (pk && phone()) pk.scrollIntoView({ block: 'nearest' }); var ed = root.querySelector('.ed'); if (ed && e.target.closest('.t')) { ed.focus(); ed.setSelectionRange(ed.value.length, ed.value.length); } } }
    else if (act === 'day') op({ op: 'edit', id: id, day: a.dataset.day || null });
    else if (act === 'pickday') { try { a.showPicker(); } catch (x) {  } }
    else if (act === 'remove') { S.cur = null; op({ op: 'remove', id: id }); }
    else if (act === 'days') { S.days = +a.dataset.days; S.bmode = S.days === 7 ? 'week' : 'day'; S.bday = null; S.bend = null; S.brange = null; S.bsheet = false; S.win = null; S.board = null; S.pboard = null; S.bo = false; render(); loadMode(); }
    else if (act === 'bretry') { S.berr = null; render(); loadMode(); }
    else if (act === 'overdue') { S.bo = true; boardSub(); render(); }
    else if (act === 'agpick') { S.agOn = a.dataset.p; render(); }
    else if (act === 'agphoto') { S.photoFor = a.dataset.p; pickPhoto(); }
    else if (act === 'agproof') toast(a.dataset.proof);
    else if (act === 'agback') { var why = window.prompt('Back to Doing. Why?'); if (why && why.trim()) op({ op: 'agent_back', id: a.dataset.id, reason: why }, function () { toast('Back to Doing.'); loadAgents(); }); }
    else if (act === 'amode') { S.amode = a.dataset.m; S.act = null; render(); loadActivity(); }
    else if (act === 'bmode') {
      var m = a.dataset.m;
      if (m === 'custom') { S.brange = bdRange(); S.bmode = 'custom'; S.bsheet = true; S.win = null; render(); return; }
      S.bmode = m; S.bsheet = false; S.brange = null; S.bday = null; S.bend = null; S.bmonth = null; S.win = null; S.board = null; S.pboard = null; S.done = null; render(); loadMode();
    }
    else if (act === 'bsheetopen') { S.bsheet = true; S.bsel = null; S.bpick = null; S.bcal = null; render(); }
    else if (act === 'bcal') {
      var cd = a.dataset.d;
      if (!S.bpick) { S.bpick = cd; S.bsel = [cd, cd]; }
      else { S.bsel = cd < S.bpick ? [cd, S.bpick] : [S.bpick, cd]; S.bpick = null; }
      render();
    }
    else if (act === 'bcalm') { var cmd = dt(bdCalMonth() + '-01'); cmd.setUTCMonth(cmd.getUTCMonth() + (+a.dataset.n), 1); var cmo = cmd.toISOString().slice(0, 7); S.bcal = cmo > S.st.today.slice(0, 7) ? null : cmo; render(); }
    else if (act === 'bstep') {
      var sr = bdRange(), sn = +a.dataset.n, st = S.st.today, step;
      if (S.bmode === 'week') { step = addDays(S.bend || st, sn * 7); if (step > st) return; S.bend = step === st ? null : step; }
      else if (S.bmode === 'month') { var sm = S.bmonth || st.slice(0, 7), md = new Date(sm + '-01T00:00:00Z'); md.setUTCMonth(md.getUTCMonth() + sn, 1); step = md.toISOString().slice(0, 7); if (step > st.slice(0, 7)) return; S.bmonth = step === st.slice(0, 7) ? null : step; }
      else if (S.bmode === 'custom') { var span = Math.round((dt(sr[1]) - dt(sr[0])) / 86400000) + 1, nf = addDays(sr[0], sn * span), nt = addDays(sr[1], sn * span); if (nt > st) return; S.brange = [nf, nt]; }
      else { step = addDays(sr[0], sn); if (step > st) return; S.bday = step === st ? null : step; }
      S.win = null; S.done = null; render(); loadMode();
    }
    else if (act === 'bfilt') { S.bfilt = a.dataset.f || ''; S.win = null; S.board = null; S.done = null; S.bo = false; S.bp = null; S.pd = null; render(); loadMode(); }
    else if (act === 'dmore') {
      if (!S.done || !S.done.more) return;
      var dk = S.done.key, dr = JSON.parse(dk), dseq = S.dseq = (S.dseq || 0) + 1;
      BE.doneList(dr[0], dr[1], dr[2] || null, S.done.next).then(function (d) {
        if (dseq !== S.dseq || !S.done || S.done.key !== dk) return;
        S.done.items = S.done.items.concat(d.items); S.done.more = d.more; S.done.next = d.next; render();
      }, function (e) { toast(e.message); });
    }
    else if (act === 'bsheetclose') { S.bsheet = false; S.bsel = null; S.bpick = null; S.bcal = null; render(); loadMode(); }
    else if (act === 'bchip') {
      var today = S.st.today, c = a.dataset.c, rg;
      S.bsheet = false; S.win = null; S.done = null;
      if (c === 'month') { S.bmode = 'month'; S.bmonth = null; S.brange = null; }
      else if (c === 'lastmonth') { var pm = addDays(today.slice(0, 8) + '01', -1).slice(0, 7); S.bmode = 'month'; S.bmonth = pm; S.brange = null; }
      else { rg = c === 'yday' ? [addDays(today, -1), addDays(today, -1)] : [addDays(today, -6), today]; S.brange = rg; S.bmode = 'custom'; }
      render(); loadMode();
    }
    else if (act === 'bshow') {
      var fv = (document.getElementById('bfrom') || {}).value, tv = (document.getElementById('bto') || {}).value;
      if (!fv || !tv || fv > tv || tv > S.st.today) { toast('Pick a day from before the end, and not after today.'); return; }
      S.brange = [fv, tv]; S.bsheet = false; S.bmode = 'custom'; S.win = null; S.done = null; render(); loadMode();
    }
    else if (act === 'rank') { S.rk = true; S.rkw = 'this'; render(); }
    else if (act === 'rkweek') { S.rkw = a.dataset.w === 'last' ? 'last' : 'this'; render(); }
    else if (act === 'rkclose') { S.rk = false; render(); }
    else if (act === 'bback') { if (history.state && history.state.sub) history.back(); else boardBack(); }
    else if (act === 'bview') { S.bview = a.dataset.v; S.bo = false; S.bp = null; S.pd = null; S.bproj = null; S.pdet = null; S.win = null; S.done = null; render(); loadMode(); }
    else if (act === 'bproj') { S.bproj = a.dataset.name; S.pdet = null; S.bo = false; S.bp = null; boardSub(); render(); loadProject(S.bproj); }
    else if (act === 'bperson') { S.bp = a.dataset.person; S.pd = null; S.bo = false; boardSub(); render(); loadPerson(S.bp); }
    else if (act === 'reload') { S.loadErr = null; render(); loadState(); }
    else if (act === 'openproj') { S.proj = a.dataset.name; go('project'); }
    else if (act === 'newproj') { S.newp = { name: '' }; render(); var npi = document.getElementById('npname'); if (npi) npi.focus(); }
    else if (act === 'npclose') { S.newp = null; render(); }
    else if (act === 'npmake') {
      var npn = document.getElementById('npname'), nv = npn ? npn.value.trim() : '', priv = !!a.dataset.priv;
      if (!nv) { toast('Type the project name first.'); render(); var np2 = document.getElementById('npname'); if (np2) np2.focus(); return; }
      op({ op: 'project_add', name: nv, private: priv }, function (r) { S.newp = null; S.proj = nv.replace(/\s+/g, ' '); go('project'); if (!priv) { S.sheet = true; render(); } });
    }
    else if (act === 'myphoto') pickPhoto();
    else if (act === 'rmphoto') { if (window.confirm('Remove your photo?')) op({ op: 'photo_remove' }, function () { toast('Photo removed.'); }); }
    else if (act === 'people') { S.sheet = !S.sheet; render(); }
    else if (act === 'closesheet') { S.sheet = null; render(); }
    else if (act === 'inout') {
      var pr = project(S.proj), who = a.dataset.person, inn = inProject(pr), k = inn.indexOf(who);
      if (k >= 0) inn.splice(k, 1); else inn.push(who);
      op({ op: 'project_people', name: pr.name, people: inn });
    }
    else if (act === 'addperson') { var an = document.getElementById('addname'), v2 = an.value.trim(); if (v2) { an.value = ''; op({ op: 'team_add', name: v2 }, null, function () { var a2 = document.getElementById('addname'); if (a2 && !a2.value) a2.value = v2; }); } }
    else if (act === 'rmperson') {
      if (window.confirm('Remove ' + nameOf(a.dataset.person) + '? Their open tasks stay and show "no one".')) op({ op: 'team_remove', person: a.dataset.person });
    }
    else if (act === 'rename') { S.ren = a.dataset.person; render(); var rn = document.getElementById('rnin'); if (rn) { rn.focus(); rn.select(); } }
    else if (act === 'pmenu') { S.pmenu = !S.pmenu; render(); }
    else if (act === 'pmclose') { S.pmenu = false; render(); }
    else if (act === 'update') { location.replace(location.pathname + '?v=' + encodeURIComponent(S.build ? S.build.build : Date.now()) + location.hash); }
    else if (act === 'delproj') {
      var dp = project(S.proj);
      S.pmenu = false;
      if (dp && !dp.mine) { toast('Only the person who created this project can delete it.'); render(); return; }
      if (dp && window.confirm('Delete ' + dp.name + '? Its tasks are hidden with it, not erased.')) {
        var dn = dp.name;
        op({ op: 'project_remove', name: dn }, function () {
          S.proj = null; go('projects', true);
          toast('Project deleted.', function () { op({ op: 'project_restore', name: dn }, function () { toast('Project is back.'); }); }, 'Undo', 8000);
        });
      }
    }
    else if (act === 'off') op({ op: 'off', person: a.dataset.person, off: !!a.dataset.off });
  });

  function tapOutside(el) {
    if (el && el.closest && el.closest('.blk.cur,.row.cur,.pick,.toast,.sheet,.qa')) return;
    if (!S.cur && !S.add) return;
    S.cur = null; S.add = false; render();
  }

  function escape() {
    if (S.sq) { closeSearch(); return true; }
    if (S.ren) { S.ren = null; render(); return true; }
    if (S.add) { S.add = false; render(); return true; }
    if (S.sheet) { S.sheet = null; render(); return true; }
    if (S.cur) { S.cur = null; render(); return true; }
    return false;
  }
  function addTask(el) {
    var raw = el.value.trim();
    if (!raw) { S.add = false; S.addText = ''; render(); return; }
    var p = parseAdd(raw, S.st.today, S.st.projects);
    var b = { op: 'add', title: p.title, day: p.day };
    if (p.brand) b.brand = p.brand;
    else if (S.view === 'project') b.brand = S.proj;
    var hint = addHint(raw);
    S.addText = ''; el.value = '';
    var g = document.getElementById('qhint'); if (g) g.textContent = 'Added · ' + hint;
    op(b, null, function () { S.addText = raw; S.add = true; render(); var g2 = document.getElementById('qhint'); if (g2) g2.textContent = qhint(raw); });
  }
  function commitEd(el) {
    var t = task(el.dataset.id), v = el.value.trim(), view = S.view;
    if (t && v && v !== t.title) op({ op: 'edit', id: t.id, title: v }, null, function () {
      if (S.view !== view || (S.cur && S.cur !== t.id) || S.add) return;
      S.cur = t.id; render();
      var e2 = root.querySelector('.ed'); if (e2) { e2.value = v; e2.focus(); }
    }); else if (t) el.value = t.title;
  }

  function moveIn(id) {
    var t = task(id), i = S.order.indexOf(id);
    if (!t || t.parent) return;
    if (i < 1) { toast('Nothing above to move it under.'); render(); return; }
    op({ op: 'indent', id: id, under: S.order[i - 1] });
  }

  function keyMove(e, el) {
    var id = el.classList && el.classList.contains('ed') ? el.dataset.id : S.cur, t = id && task(id);
    if (!t || t.parent || t.owner !== S.st.me || t.done && !t.star) return false;
    var td = S.st.today, my = S.st.tasks.filter(function (x) { return x.owner === S.st.me && !x.parent; });
    var box = my.filter(function (x) { return x.star; }).map(function (x) { return x.id; });
    var wait = my.filter(function (x) { return !x.star && !x.done && x.day && x.day <= td; }).map(function (x) { return x.id; });
    var up = e.key === 'ArrowUp', bi = box.indexOf(id), wi = wait.indexOf(id), body = null;
    if (bi >= 0) {
      if (up) { if (bi > 0) body = { box: true, before: box[bi - 1] }; }
      else if (bi < box.length - 1) body = { box: true, before: box[bi + 2] || null };
      else body = { box: false, before: wait[0] || null };
    } else if (wi >= 0) {
      if (up) body = wi > 0 ? { box: false, before: wait[wi - 1] } : { box: true, before: null };
      else if (wi < wait.length - 1) body = { box: false, before: wait[wi + 2] || null };
    }
    e.preventDefault();
    if (!body) return true;
    if (el.classList && el.classList.contains('ed')) commitEd(el);
    S.focusEd = true;
    op({ op: 'move', id: id, box: body.box, before: body.before });
    return true;
  }
  root.addEventListener('keydown', function (e) {
    var el = e.target;
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && S.view === 'list') { if (keyMove(e, el)) return; }
    if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var isEd = el.classList.contains('ed'), tid = isEd ? el.dataset.id : (el.id === 'newin' && !el.value ? S.cur : null);
      var tt = tid && task(tid);
      if (!tt) return;
      e.preventDefault();
      if (isEd) commitEd(el); else S.focusNew = true;
      if (e.shiftKey) { if (tt.parent) op({ op: 'outdent', id: tid }); } else moveIn(tid);
      if (!isEd) S.focusNew = true;
      return;
    }
    if (e.key !== 'Enter' || e.isComposing) return;
    if (el.id === 'sin') { e.preventDefault(); stepSearch(e.shiftKey ? -1 : 1); return; }
    if (el.id === 'qin') { e.preventDefault(); addTask(el); return; }
    if (el.id === 'newin') {
      e.preventDefault();
      var title = el.value.trim();
      if (!title) return;
      el.value = '';
      S.focusNew = true;
      var proj = S.view === 'project';
      op({ op: 'add', title: title, brand: proj ? S.proj : null, day: proj ? undefined : S.st.today }, function (r) { if (S.view !== 'today') S.cur = r.id; S.focusNew = true; },
        function () {
          var ni = document.getElementById('newin');
          if (ni && !ni.value) { ni.value = title; ni.focus(); }
        });
    } else if (el.classList.contains('ed')) { e.preventDefault(); el.blur(); }
    else if (el.id === 'rnin') {
      e.preventDefault();
      var rp = el.dataset.person, rv = el.value.trim();
      S.ren = null;
      if (rv) op({ op: 'team_rename', person: rp, name: rv }); else render();
    }
    else if (el.id === 'addname') { e.preventDefault(); root.querySelector('[data-act=addperson]').click(); }
    else if (el.getAttribute('role') === 'button') { e.preventDefault(); el.click(); }
  });
  root.addEventListener('change', function (e) {
    var el = e.target, id = el.dataset.id;
    if (el.classList.contains('ed')) commitEd(el);
    else if (el.dataset.ch === 'date') op({ op: 'edit', id: id, day: el.value || null });
    else if (el.dataset.ch === 'owner') { if (el.value) op({ op: 'edit', id: id, owner: el.value }); }
    else if (el.dataset.ch === 'brand') {
      if (el.value === '__new_project__') {
        var name = (window.prompt('Name of the new project') || '').trim();
        if (name) op({ op: 'edit', id: id, brand: name }); else render();
      } else op({ op: 'edit', id: id, brand: el.value });
    }
  });
  root.addEventListener('keydown', function (e) {
    if (e.target.id === 'tin') {
      if (e.key === 'Enter') { e.preventDefault(); tabAdd(e.target.value); }
      else if (e.key === 'Escape') { N.tadd = false; paintAll(); }
    } else if (e.target.id === 'tren') {
      if (e.key === 'Enter') { e.preventDefault(); var tid = N.tren; N.tren = null; tabRename(tid, e.target.value); }
      else if (e.key === 'Escape') { N.tren = null; paintAll(); }
    }
  });
  root.addEventListener('pointerdown', function (e) {
    N.px = e.clientX; N.py = e.clientY;
    if (e.button !== 0) return;
    var h = e.target.closest && e.target.closest('[data-hold="tab"]');
    if (h) holdStart(h, 'tab');
  });
  ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach(function (ev) { root.addEventListener(ev, function (e) {
    if (ev === 'pointermove' && e.pointerType !== 'mouse' && Math.abs(e.clientX - N.px) < 10 && Math.abs(e.clientY - N.py) < 10) return;
    holdCancel();
  }); });
  root.addEventListener('contextmenu', function (e) {
    var h = e.target.closest && e.target.closest('[data-hold="tab"]');
    if (!h) return;
    e.preventDefault(); holdCancel();
    var r = h.getBoundingClientRect();
    N.menu = menuAt('tab', h.getAttribute('data-tab'), r.left, r.top, r.bottom);
    paintAll();
  });
  root.addEventListener('input', function (e) {
    if (e.target.id === 'sin') { S.q = e.target.value; S.mi = 0; searchPaint(true); return; }
    if (e.target.id === 'qin') { S.addText = e.target.value; var qh = document.getElementById('qhint'); if (qh) qh.textContent = qhint(S.addText); return; }
    if (e.target.id !== 'notes') return;
    typed(e.target);
    if (!N.sendBy) N.sendBy = Date.now() + 4000;
    clearTimeout(N.timer);
    N.timer = setTimeout(saveNext, Math.max(0, Math.min(500, N.sendBy - Date.now())));
  });
  root.addEventListener('focusin', function (e) {
    if (e.target.id === 'notes' && (N.tadd || N.tren)) {
      N.tadd = false; N.tren = null; paintTabRow();
    }
  });
  root.addEventListener('compositionstart', function (e) { if (e.target.id === 'notes') N.composing = true; });
  root.addEventListener('compositionend', function (e) { if (e.target.id !== 'notes') return; N.composing = false; if (N.refill) { N.refill = false; setTimeout(paintList, 0); } });
  root.addEventListener('focusout', function (e) {
    if (e.target.id === 'notes') { N.composing = false; flushNotes(); }
    else if (e.target.id === 'rnin' && S.ren) { S.ren = null; render(); }
  });
  window.addEventListener('pagehide', function () { flushKeep(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushKeep(); });
  window.addEventListener('beforeunload', function (e) { flushKeep(); if (anyDirty()) { flushNotes(); if (!N.kept) { e.preventDefault(); e.returnValue = ''; } } });
  window.addEventListener('online', function () { flushNotes(); refreshNotes(); if (S.st && S.view === 'board') loadMode(); });

  function kids(sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function mid(el) { var r = el.getBoundingClientRect(); return r.top + r.height / 2; }
  function dragDown(e) {
    if (D && !D.on) dragEnd(false);
    if (D || !S.st || S.view !== 'list' || !e.isPrimary) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var tg = e.target, el = tg && tg.closest ? tg.closest('.blk.dr') : null;
    if (!el || !root.contains(el)) return;
    if (tg.closest('.hit,.ed,input,select,textarea,button,.kn,.pick,.subt') || S.add) return;
    if (S.cur === el.dataset.blk) return;
    D = { id: el.dataset.blk, zone: el.dataset.zone, el: el, pid: e.pointerId, type: e.pointerType, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY,
          on: false, timer: null, tick: null, lift: null, line: null, offY: 0 };
    if (e.pointerType !== 'mouse') D.timer = setTimeout(function () { if (D && !D.on) dragStart(); }, 350);
  }
  function dragStart() {
    var d = D, r = d.el.querySelector('.row').getBoundingClientRect();
    clearTimeout(d.timer);
    d.on = true; d.offY = d.y - r.top;
    var host = root.firstChild;
    var lift = document.createElement('div');
    lift.className = 'tl lift';
    var rc = d.el.querySelector('.row').cloneNode(true);
    rc.removeAttribute('data-row');
    lift.appendChild(rc);
    lift.style.left = r.left + 'px'; lift.style.width = r.width + 'px'; lift.style.top = (d.y - d.offY) + 'px'; lift.style.height = r.height + 'px';
    host.appendChild(lift);
    var line = document.createElement('div');
    line.className = 'dline'; line.style.display = 'none';
    host.appendChild(line);
    d.lift = lift; d.line = line;
    d.el.classList.add('gap');
    document.documentElement.classList.add('dragging');
    try { d.el.setPointerCapture(d.pid); } catch (x) {  }
    d.tick = setInterval(dragScroll, 16);
    S.noClick = true;
    dragUpdate();
  }

  function dropTarget() {
    var box = root.querySelector('.box'), wt = root.querySelector('.wt');
    if (!box || !wt) return null;
    var br = box.getBoundingClientRect(), y = D.y;
    var zone = (y >= br.top - 28 && y <= br.bottom) ? 'box' : (D.zone === 'later' ? null : 'wait');
    if (!zone) return null;
    var cont = zone === 'box' ? box : wt, cr = cont.getBoundingClientRect();
    var list = kids(zone === 'box' ? '.box .blk' : '.wt .blk').filter(function (b) { return b !== D.el; });
    var before = null, ly = null;
    for (var i = 0; i < list.length; i++) { if (mid(list[i]) > y) { before = list[i].dataset.blk; ly = list[i].getBoundingClientRect().top; break; } }
    if (ly === null) ly = list.length ? list[list.length - 1].getBoundingClientRect().bottom : cr.top + (zone === 'box' ? 8 : 0);
    return { zone: zone, before: before, y: ly, left: cr.left + 8, width: cr.width - 16, count: list.length, list: list };
  }
  function dragUpdate() {
    if (!D || !D.on) return;
    D.lift.style.top = (D.y - D.offY) + 'px';
    var t = dropTarget(), box = root.querySelector('.box');
    if (box) box.classList.toggle('hot', !!t && t.zone === 'box');
    kids('.box .blk.stepout').forEach(function (b) { b.classList.remove('stepout'); });
    if (t && t.zone === 'box' && D.zone !== 'box' && t.count >= 3) {
      var open = t.list.filter(function (b) { return !b.querySelector('.row').classList.contains('done'); });
      if (open.length) open[open.length - 1].classList.add('stepout');
    }
    if (t) { D.line.style.display = 'block'; D.line.style.top = (t.y - 1) + 'px'; D.line.style.left = t.left + 'px'; D.line.style.width = t.width + 'px'; }
    else D.line.style.display = 'none';
  }
  function dragScroll() {
    if (!D || !D.on) return;
    var h = window.innerHeight, dy = 0;
    if (D.y < 60) dy = -Math.ceil((60 - D.y) / 4); else if (D.y > h - 60) dy = Math.ceil((D.y - (h - 60)) / 4);
    if (!dy) return;
    var sc = phone() ? null : document.querySelector('.main');
    if (sc) sc.scrollTop += dy; else window.scrollBy(0, dy);
    dragUpdate();
  }
  function dragMove(e) {
    if (!D || e.pointerId !== D.pid) return;
    D.x = e.clientX; D.y = e.clientY;
    if (!D.on) {
      var dist = Math.max(Math.abs(D.x - D.x0), Math.abs(D.y - D.y0));
      if (D.type === 'mouse') { if (dist > 6) dragStart(); }
      else if (dist > 8) dragEnd(false);
      return;
    }
    if (D.type === 'mouse' && e.buttons === 0) { dragEnd(false); return; }
    if (e.cancelable) e.preventDefault();
    dragUpdate();
  }
  function dragEnd(commit) {
    var d = D;
    if (!d) return;
    D = null;
    clearTimeout(d.timer); clearInterval(d.tick);
    var move = null;
    if (d.on) {
      D = d;
      var t = commit ? dropTarget() : null;
      var sibs = kids('[data-zone="' + d.zone + '"].blk'), at = sibs.indexOf(d.el), nx = sibs[at + 1] ? sibs[at + 1].dataset.blk : null;
      D = null;
      if (t && !(t.zone === (d.zone === 'box' ? 'box' : 'wait') && t.before === nx)) move = { op: 'move', id: d.id, box: t.zone === 'box', before: t.before };
      if (d.lift && d.lift.parentNode) d.lift.parentNode.removeChild(d.lift);
      if (d.line && d.line.parentNode) d.line.parentNode.removeChild(d.line);
      d.el.classList.remove('gap');
      var box = root.querySelector('.box'); if (box) box.classList.remove('hot');
      kids('.box .blk.stepout').forEach(function (b) { b.classList.remove('stepout'); });
      document.documentElement.classList.remove('dragging');
      try { d.el.releasePointerCapture(d.pid); } catch (x) {  }
      setTimeout(function () { S.noClick = false; }, 120);
    }
    if (move) op(move);
    else if (S.redraw) render();
  }
  root.addEventListener('pointerdown', dragDown);
  window.addEventListener('pointermove', dragMove);
  window.addEventListener('pointerup', function (e) { if (D && e.pointerId === D.pid) dragEnd(D.on); });
  window.addEventListener('blur', function () { if (D) dragEnd(false); });
  window.addEventListener('pointercancel', function (e) { if (D && e.pointerId === D.pid) dragEnd(false); });
  window.addEventListener('keydown', function (e) { if (D && D.on && e.key === 'Escape') { e.preventDefault(); dragEnd(false); } });
  document.addEventListener('touchmove', function (e) { if (D && D.on && e.cancelable) e.preventDefault(); }, { passive: false });

  var PULL = { y0: null, x0: 0, on: false, d: 0, busy: false }, PULL_AT = 64, PULL_MAX = 96;
  function ptrEl() {
    var el = document.getElementById('ptr');
    if (!el) { el = document.createElement('div'); el.id = 'ptr'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<i></i>'; document.body.appendChild(el); }
    return el;
  }
  function ptrShow(d, cls) {
    var el = ptrEl();
    el.className = cls || '';
    el.style.transform = 'translateY(' + Math.round(d - 70) + 'px)';
    el.style.opacity = d > 4 ? '1' : '0';
    el.firstChild.style.transform = 'rotate(' + Math.round(d * 4) + 'deg)';
  }
  function lineOpen() { return S.cur && root.querySelector('.pick'); }
  function pullBlocked(t) {
    var a = document.activeElement, typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
    return !phone() || S.view === 'blank' || PULL.busy || typing || lineOpen() || S.add || S.sheet || S.newp || S.pmenu || S.bo ||
      N.menu || (D && D.on) || (window.pageYOffset || document.documentElement.scrollTop || 0) > 0 ||
      !!(t && t.closest && t.closest('.sheet,.dim,.scrim,.pmenu,.bdcal,input,textarea,select,[contenteditable]')) || !!document.querySelector('.sheet,.scrim');
  }
  function pullRefresh() {
    if (!S.st) { location.reload(); return; }
    PULL.busy = true; ptrShow(PULL_AT, 'go');
    var t0 = Date.now(), over = false, done = function () {
      if (over) return; over = true;
      setTimeout(function () { PULL.busy = false; ptrShow(0, ''); }, Math.max(0, 450 - (Date.now() - t0)));
    };
    setTimeout(done, 12000);
    queue = queue.then(function () { return Promise.all([loadState(true), S.view === 'board' ? Promise.resolve(loadMode()) : null, S.view === 'activity' ? loadActivity() : null, S.view === 'more' ? mqLoad() : null]); }).then(done, done);
  }
  document.addEventListener('touchstart', function (e) {
    PULL.on = false; PULL.d = 0;
    PULL.y0 = (e.touches.length === 1 && !pullBlocked(e.target)) ? e.touches[0].clientY : null;
    if (PULL.y0 !== null) PULL.x0 = e.touches[0].clientX;
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (PULL.y0 === null) return;
    var dy = e.touches[0].clientY - PULL.y0, dx = e.touches[0].clientX - PULL.x0;
    if (!PULL.on) {
      if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
      if (dy <= 0 || Math.abs(dx) > dy || pullBlocked(null)) { PULL.y0 = null; return; }
      PULL.on = true;
    }
    if (e.cancelable) e.preventDefault();
    PULL.d = Math.min(PULL_MAX, Math.max(0, dy * 0.5));
    ptrShow(PULL.d, 'drag' + (PULL.d >= PULL_AT ? ' ready' : ''));
  }, { passive: false });
  function pullEnd() {
    if (PULL.y0 === null) return;
    var go = PULL.on && PULL.d >= PULL_AT;
    PULL.y0 = null; PULL.on = false;
    if (go) pullRefresh(); else ptrShow(0, '');
  }
  document.addEventListener('touchend', pullEnd, { passive: true });
  document.addEventListener('touchcancel', function () { PULL.y0 = null; PULL.on = false; ptrShow(0, ''); }, { passive: true });
  document.addEventListener('selectstart', function (e) { if (D) e.preventDefault(); });
  root.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('.blk.dr .row') && !e.target.closest('.ed')) e.preventDefault(); });
  root.addEventListener('click', function (e) { if (S.noClick) { e.stopPropagation(); e.preventDefault(); } }, true);

  document.addEventListener('keydown', function (e) {
    if (!S.st || (D && D.on)) return;
    if (e.key === 'Escape') { if (escape()) e.preventDefault(); return; }
    var a = document.activeElement, typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT');
    if (String(e.key).toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing && !phone() && (S.view === 'today' || S.view === 'list')) {
      e.preventDefault(); S.add = true; S.cur = null; render();
    }
  });
  document.addEventListener('click', function (e) { if (e.target === document.body || e.target === document.documentElement) { tapOutside(null); } });

  function kb() {
    var v = window.visualViewport;
    if (!v) return;
    var px = Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop));
    document.documentElement.style.setProperty('--kb', px + 'px');
    if (px > 120) (window.requestAnimationFrame || setTimeout)(revealCaret);
    document.documentElement.classList.toggle('kbup', px > 120);
  }
  if (window.visualViewport) { window.visualViewport.addEventListener('resize', kb); window.visualViewport.addEventListener('scroll', kb); }

  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || String(e.key).toLowerCase() !== 'z' || !S.st) return;
    var a = document.activeElement;
    if (a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.value !== a.defaultValue))) return;
    e.preventDefault();
    undo();
  });

  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || String(e.key).toLowerCase() !== 'b' || !S.st) return;
    e.preventDefault();
    if (S.view === 'blank') go(S.back && S.back !== 'blank' ? S.back : 'today');
    else { S.back = S.view; go('blank'); }
  });

  var wasPhone = phone();
  window.addEventListener('resize', function () { if (phone() !== wasPhone) { wasPhone = phone(); render(); } });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { flushNotes(); return; }
    if (S.view === 'blank') refreshNotes();
    var a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return;
    queue = queue.then(loadState);
    if (S.view === 'board') loadMode();
  });
  setInterval(function () { if (!document.hidden && S.view === 'board') loadMode(); }, 60000);
  setInterval(function () {
    var a = document.activeElement, typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT');
    if (!document.hidden && S.st && !typing && !lineOpen() && !S.add && !S.sheet && !S.toast && !S.three && !D) queue = queue.then(loadState);
  }, 45000);

  function fromHash() {
    var v = (location.hash || '').replace('#', '');
    if (v.indexOf('project/') === 0) { try { S.proj = decodeURIComponent(v.slice(8)); } catch (x) { return null; } return 'project'; }
    if (v === 'page') return 'list';
    return VIEWS[v] && v !== 'project' ? v : null;
  }
  window.addEventListener('hashchange', function () { var was = S.proj, v = fromHash(); if (v && (v !== S.view || was !== S.proj) && S.st) go(v, true); });
  window.addEventListener('popstate', function () { if (S.view === 'board' && phone() && (S.bp || S.bproj || S.bo) && !(history.state && history.state.sub)) boardBack(); });
  if (fromHash()) S.view = fromHash();
  window.TASKS_UI = { parseAdd: parseAdd, pullRefresh: pullRefresh, paintList: paintList, S: S, render: render, paintAll: paintAll, places: PLACES, go: go, op: op, esc: esc, row: row, sec: sec,
                      head: head, phone: phone, nameOf: nameOf, plural: plural, toast: toast, BE: BE, views: {},
                      act: ACT, actTick: actTick, actSend: actSend };
  loadState().then(function () { if (S.st) { go(S.view); actStart(); } });
})();
