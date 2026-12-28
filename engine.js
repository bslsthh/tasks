/* Tasks: the rules (who sees what, the three for today, undo). It never touches the page or the network. */
(function (global) {
  'use strict';
  var TZ = -new Date().getTimezoneOffset() * 60;
  var MAX_STARS = 3, MAX_TITLE = 200, MAX_NOTES = 200000, LOCKED = 'Finish the three first.', GONE = 'That task is gone.', MAX_UNDO = 10;
  var NOT_IN_PROJECT = 'That person is not in this project.', NOT_ALLOWED = 'Not allowed here.';
  var COLS = ['id', 'title', 'owner', 'by', 'day', 'brand', 'star', 'done_day', 'done_at', 'done_by', 'done_focus', 'done_out', 'created', 'gone', 'parent', 'pos'];

  function Refused(msg) { this.message = msg; this.refused = true; }
  function no(msg) { throw new Refused(msg); }
  function today(now) { return new Date((now + TZ) * 1000).toISOString().slice(0, 10); }
  function addDays(day, n) { var p = day.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function squash(s) { return String(s == null ? '' : s).trim().split(/\s+/).join(' '); }
  function dayOk(day) {
    if (day == null || day === '') return null;
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(day));
    if (!m) no('That is not a day.');
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) no('That is not a day.');
    return d.toISOString().slice(0, 10);
  }
  function lastDoneText(last, now) {
    if (!last) return 'No task done yet';
    var gap = Math.max(0, Math.floor(now - last));
    if (gap < 3600) return 'Last done ' + Math.max(1, Math.floor(gap / 60)) + ' min ago';
    if (gap < 86400) return 'Last done ' + Math.floor(gap / 3600) + 'h ago';
    return 'Last done ' + Math.floor(gap / 86400) + ' days ago';
  }
  function byName(a, b) { var x = a.name.toLowerCase(), y = b.name.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; }

  function oldIdOf(p) { var h = 0; for (var i = 0; i < p.length; i++) h = (h * 31 + p.charCodeAt(i)) | 0; return 'old-' + (h >>> 0).toString(16) + p.length; }
  function blankMigrate(me, db) {
    if (db.blankMigrated[me]) return;
    var old = db.notes[me];
    if (old && old.text) db.blankNotes.push({ id: oldIdOf(me), person: me, tab: null, text: old.text, created: old.at || 0, at: old.at || 0 });
    db.blankMigrated[me] = 1;
  }
  function empty() { return { people: [], tasks: [], rounds: [], notes: {}, blankTabs: [], blankNotes: [], blankMigrated: {}, projects: [], members: {}, off: {}, seq: 0, undo: [], rseq: 0 }; }

  function create(db, clock) {
    db = db || empty();
    clock = clock || function () { return Date.now() / 1000; };
    db.undo = db.undo || []; db.rseq = db.rseq || 0;
    db.tasks.forEach(function (t) { if (t.parent === undefined) t.parent = null; if (t.done_out === undefined) t.done_out = 0; if (t.pos == null) t.pos = t.created; });

    function person(p) { for (var i = 0; i < db.people.length; i++) if (db.people[i].person === p) return db.people[i]; return null; }
    function people() { return db.people.filter(function (p) { return !p.gone; }).sort(byName).map(function (p) { return { person: p.person, name: p.name, role: p.role }; }); }
    function isOwner(me) { var p = person(me); return !!(p && !p.gone && p.role === 'owner'); }
    function proj(name) { for (var i = 0; i < db.projects.length; i++) if (db.projects[i].name === name) return db.projects[i]; return null; }
    function hiddenFor(me) {
      var h = {};
      db.projects.forEach(function (p) { var ms = db.members[p.name] || []; if (p.gone || (ms.length && ms.indexOf(me) < 0)) h[p.name] = 1; });
      return h;
    }
    function task(id) {
      for (var i = 0; i < db.tasks.length; i++) if (db.tasks[i].id === String(id) && !db.tasks[i].gone) return db.tasks[i];
      no(GONE);
    }
    function raw(id) { for (var i = 0; i < db.tasks.length; i++) if (db.tasks[i].id === id) return db.tasks[i]; return null; }
    function kids(id) { return db.tasks.filter(function (t) { return t.parent === id && !t.gone; }); }
    function main(t) { return t.parent ? (raw(t.parent) || t) : t; }
    function visible(me, t, hid) {
      var m = main(t);
      return m.brand ? !hid[m.brand] : (me === m.owner || me === m.by);
    }
    function inScope(me, t, hid) { return visible(me, t, hid || hiddenFor(me)); }
    function can(me, t) { if (!inScope(me, t)) no(GONE); }
    function peersOf(me) {
      var all = people();
      if (isOwner(me)) return all;
      var hid = hiddenFor(me), team = all.filter(function (x) { return x.role !== 'guest'; }).map(function (x) { return x.person; }), seen = {};
      seen[me] = 1;
      db.projects.forEach(function (p) {
        if (p.gone || hid[p.name]) return;
        var ms = db.members[p.name] || [];
        (ms.length ? ms : team).forEach(function (x) { seen[x] = 1; });
      });
      return all.filter(function (x) { return seen[x.person]; });
    }
    function knows(me, person) { return peersOf(me).some(function (x) { return x.person === person; }); }
    function newProject(me, name, list, priv) {
      var inn = [me], seen = peersOf(me).map(function (x) { return x.person; });
      if (!priv) (list || []).forEach(function (x) { if (seen.indexOf(x) >= 0) inn.push(x); });
      inn = inn.filter(function (x, i) { return inn.indexOf(x) === i; }).sort();
      db.projects.push({ name: name, private: priv ? 1 : 0, by: me, created: clock() });
      db.members[name] = inn;
    }
    function title(s) { var t = squash(s); if (!t) no('Type the task first.'); return t.slice(0, MAX_TITLE); }
    function stars(p) { return db.tasks.filter(function (t) { return t.owner === p && t.star && !t.gone; }); }
    function openStar(p) { return stars(p).some(function (t) { return t.done_at == null; }); }
    function locked(t, day, open) { return !!(open && t.owner && !t.star && !t.parent && t.done_at == null && t.day && t.day <= day); }
    function byPos(a, b) { return a.pos - b.pos || a.created - b.created; }
    function maxPos(skip) { var m = null; db.tasks.forEach(function (t) { if (t.id !== skip && (m === null || t.pos > m)) m = t.pos; }); return m; }
    function fill(p, day) {
      if (!p) return 0;
      var box = stars(p);
      if (box.length >= MAX_STARS || box.some(function (t) { return t.done_at != null; })) return 0;
      day = day || today(clock());
      var hid = hiddenFor(p);
      var r = db.tasks.filter(function (t) { return t.owner === p && !t.gone && !t.parent && !t.star && t.done_at == null && t.day && t.day <= day && !(t.brand && hid[t.brand]); })
        .sort(byPos).slice(0, MAX_STARS - box.length);
      r.forEach(function (t) { t.star = 1; });
      return r.length;
    }
    function place(id, before) {
      var nw;
      if (before) {
        var b = task(before).pos, prev = null;
        db.tasks.forEach(function (t) { if (t.id !== id && t.pos < b && (prev === null || t.pos > prev)) prev = t.pos; });
        nw = prev === null ? b - 1 : (prev + b) / 2;
        if (!(nw < b && (prev === null || prev < nw))) {
          db.tasks.slice().sort(byPos).forEach(function (t, i) { t.pos = i * 16; });
          return place(id, before);
        }
      } else nw = (maxPos(id) || 0) + 1;
      raw(id).pos = nw;
    }
    function roundCheck(p) {
      var st = stars(p);
      if (!st.length || st.some(function (t) { return t.done_at == null; })) return false;
      var now = clock();
      st.forEach(function (t) { t.star = 0; });
      db.rounds.push({ id: ++db.rseq, person: p, day: today(now), at: now });
      return true;
    }
    function ownerOf(owner, me) {
      if (owner == null || owner === '') return me;
      var p = person(owner);
      if (!p || p.gone || !knows(me, owner)) no(NOT_IN_PROJECT);
      return owner;
    }
    function inProject(who, brand) {
      var rows = db.members[brand] || [];
      if (rows.length) return rows.indexOf(who) >= 0;
      var p = person(who); return !!p && !p.gone && p.role !== 'guest';
    }
    function checkMember(who, brand) { if (who == null || !brand) return; if (!inProject(who, brand)) no(NOT_IN_PROJECT); }
    function brandOf(me, brand, owner, strict) {
      var b = squash(brand).slice(0, 40);
      if (!b) return null;
      if (!proj(b)) { needMaker(me); newProject(me, b, owner && owner !== me ? [owner] : null, false); return b; }
      if (hiddenFor(me)[b]) no(NOT_ALLOWED);
      if (strict !== false) checkMember(owner, b);
      return b;
    }
    function needMaker(me) { var p = person(me); if (!p || p.gone || (p.role !== 'owner' && p.role !== 'member')) no('Only the team can make a project.'); }
    function mayDelete(me, name) {
      var p = proj(name), mine = p && (isOwner(me) || (p.by && p.by === me));
      if (!p || (!mine && hiddenFor(me)[name])) no('That project is gone.');
      if (!mine) no('Only the person who created this project can delete it.');
      return p;
    }
    function needOwner(me) { if (!isOwner(me)) no('Only the owner can do that.'); }
    function rows() { var m = {}; db.tasks.forEach(function (t) { var c = {}; COLS.forEach(function (k) { c[k] = t[k]; }); m[t.id] = c; }); return m; }
    function same(a, b) { return COLS.every(function (k) { return a[k] === b[k]; }); }

    var E = {
      db: db,
      syncPeople: function (list) {
        (list || []).forEach(function (p) { if (!person(p.actor)) db.people.push({ person: p.actor, name: p.name, role: p.role === 'owner' ? 'owner' : 'member', gone: 0 }); });
      },
      people: people,
      add: function (me, t, day, brand, owner) {
        var id = 't' + (++db.seq) + Math.random().toString(36).slice(2, 8);
        var ti = title(t), ow = ownerOf(owner, me), d = dayOk(day), b = brandOf(me, brand, ow);
        db.tasks.push({ id: id, title: ti, owner: ow, by: me, day: d, brand: b, star: 0, done_day: null, done_at: null, done_by: null, done_focus: 0, done_out: 0, created: clock(), gone: 0, parent: null, pos: (maxPos(null) || 0) + 1 });
        return id;
      },
      edit: function (me, id, f) {
        var t = task(id);
        can(me, t);
        var ti = ('title' in f) ? title(f.title) : null, had = t.star, old = t.owner;
        var d = ('day' in f) ? dayOk(f.day) : null;
        var nw = ('owner' in f) ? ownerOf(f.owner, me) : t.owner;
        var wb = ('brand' in f) ? (squash(f.brand).slice(0, 40) || null) : t.brand;
        if (wb !== t.brand && t.parent) no('Move it out first.');
        if (nw !== t.owner && t.parent) no('Move it out first.');
        if (wb !== t.brand) { wb = brandOf(me, wb, nw, false); if (nw != null && !inProject(nw, wb)) nw = null; }
        else if (nw !== t.owner) checkMember(nw, wb);
        if (ti !== null) t.title = ti;
        if ('day' in f) {
          t.day = d;
          if (had && (!t.day || t.day > today(clock()))) { t.star = 0; t.done_focus = 0; if (old) roundCheck(old); }
        }
        if (wb !== t.brand) { t.brand = wb; kids(t.id).forEach(function (k) { k.brand = wb; }); }
        if (nw !== old) {
          t.owner = nw; t.by = me; t.star = 0; t.done_focus = 0;
          kids(t.id).forEach(function (k) { k.owner = nw; });
          if (had && old) roundCheck(old);
        }
      },
      indent: function (me, id, under) {
        var t = task(id);
        can(me, t);
        var p = task(under);
        can(me, p);
        if (p.id === t.id || p.parent) no('It can only go under a main task.');
        if (t.parent === p.id) return;
        if (kids(t.id).length) no('It has sub tasks. Move them out first.');
        var had = t.star, old = t.owner;
        t.parent = p.id; t.brand = p.brand; t.owner = p.owner; t.star = 0; t.done_focus = 0; t.done_out = 0;
        if (had && old) roundCheck(old);
      },
      outdent: function (me, id) { var t = task(id); can(me, t); t.parent = null; },
      tick: function (me, id, force) {
        var t = task(id);
        can(me, t);
        if (t.done_at != null) return false;
        var now = clock(), out = 0;
        if (me === t.owner && locked(t, today(now), openStar(me))) { if (!force) no(LOCKED); out = 1; }
        t.done_at = now; t.done_day = today(now); t.done_by = me; t.done_focus = t.star ? 1 : 0; t.done_out = out;
        kids(t.id).forEach(function (k) { if (k.done_at == null) { k.done_at = now; k.done_day = today(now); k.done_by = me; } });
        return !!t.star && roundCheck(t.owner);
      },
      untick: function (me, id) { var t = task(id); can(me, t); t.done_at = null; t.done_day = null; t.done_by = null; t.done_focus = 0; t.done_out = 0; },
      star: function (me, id) {
        var t = task(id); can(me, t);
        if (t.owner !== me) no('You can star only your own tasks.');
        if (t.parent) no('Only main tasks can be starred.');
        if (t.star) return;
        if (t.done_at != null) no('That task is already done.');
        if (stars(me).length >= MAX_STARS) no('3 at a time. Finish one or un-star one first.');
        t.star = 1;
      },
      unstar: function (me, id) {
        var t = task(id); can(me, t);
        if (t.owner !== me) no('You can un-star only your own tasks.');
        if (!t.star) return false;
        t.star = 0; t.done_focus = 0;
        return roundCheck(me);
      },
      move: function (me, id, box, before) {
        var t = task(id), b = null;
        can(me, t);
        if (t.parent) no('Only main tasks can be moved.');
        if (before) { b = task(before); can(me, b); if (b.id === t.id) return false; }
        if (!box) {
          place(t.id, before);
          if (!t.star) return false;
          t.star = 0; t.done_focus = 0;
          return !!t.owner && roundCheck(t.owner);
        }
        if (t.owner !== me) no('Only your own tasks go in the three.');
        if (!t.star && t.done_at != null) no('That task is already done.');
        var day = today(clock()), inBox = !!(b && b.star && b.owner === me);
        if (!t.day || t.day > day) t.day = day;
        t.star = 1;
        place(t.id, inBox ? before : null);
        var rowsIn = stars(me).sort(byPos);
        if (rowsIn.length > MAX_STARS) {
          var cand = rowsIn.filter(function (r) { return r.id !== t.id && r.done_at == null; }), out = cand[cand.length - 1];
          if (out) {
            out.star = 0;
            var top = db.tasks.filter(function (r) { return r.owner === me && !r.gone && !r.parent && !r.star && r.done_at == null && r.day && r.day <= day && r.id !== out.id; }).sort(byPos)[0];
            if (top) place(out.id, top.id);
          }
        }
        return false;
      },
      remove: function (me, id) {
        var t = task(id), had = t.star;
        can(me, t);
        kids(t.id).forEach(function (k) { k.gone = 1; k.star = 0; });
        t.gone = 1; t.star = 0;
        if (had && t.owner) roundCheck(t.owner);
      },

      blank: function (me) {
        blankMigrate(me, db);
        var notes = db.blankNotes.filter(function (n) { return n.person === me; }).sort(function (a, b) { return a.created - b.created || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); });
        var tabs = db.blankTabs.filter(function (t) { return t.person === me; }).sort(function (a, b) { return a.created - b.created; });
        var first = notes.filter(function (n) { return n.tab == null; })[0];
        return { tabs: tabs.map(function (t) { return { id: t.id, name: t.name, created: t.created }; }),
          notes: notes.map(function (n) { return { id: n.id, tab: n.tab, text: n.text, created: n.created, at: n.at }; }),
          text: first ? first.text : '', at: first ? first.at : 0 };
      },
      blankSave: function (me, b) {

        var baseOf = function (x) { if (x.base == null || x.base === '') return 0; var v = Number(x.base); return isNaN(v) ? -1 : v; };
        blankMigrate(me, db);
        var now = clock(), text, r, tab;
        var tabOf = function (v) { if (v == null || v === '') return null; var t = db.blankTabs.filter(function (x) { return x.id === String(v) && x.person === me; })[0]; if (!t) no('That tab is not here any more.'); return t.id; };
        var noteOf = function (id) { var n = db.blankNotes.filter(function (x) { return x.id === id; })[0]; if (n && n.person !== me) no('That note is not here.'); return n; };
        if (!('op' in b)) {
          text = String(b.text == null ? '' : b.text);
          if (text.length > MAX_NOTES) no('The page is full. Move old notes somewhere else.');
          var first = db.blankNotes.filter(function (x) { return x.person === me && x.tab == null; }).sort(function (a, c) { return a.created - c.created; })[0];
          if (!first) { if (!text) return { at: 0 }; db.blankNotes.push({ id: oldIdOf(me) + '-' + (++db.seq), person: me, tab: null, text: text, created: now, at: now }); return { at: now }; }
          if (first.at !== baseOf(b) && first.text !== text) return { conflict: true, text: first.text, at: first.at };
          first.text = text; first.at = now; return { at: now };
        }
        if (b.op === 'save') {
          var nid = String(b.id || ''); if (!/^[A-Za-z0-9_-]{1,64}$/.test(nid)) no('Bad note id.');
          text = String(b.text == null ? '' : b.text);
          if (text.length > MAX_NOTES) no('The page is full. Move old notes somewhere else.');
          r = noteOf(nid);
          if (!r) { if (!text) return { at: 0, id: nid }; var c = Number(b.created); if (!(c > 0 && c <= now + 60)) c = now;
            var tg = b.tab == null || b.tab === '' ? null : db.blankTabs.filter(function (x) { return x.id === String(b.tab) && x.person === me; })[0];
            tab = tg ? tg.id : null;
            db.blankNotes.push({ id: nid, person: me, tab: tab, text: text, created: c, at: now }); return { at: now, id: nid }; }
          if (r.at !== baseOf(b) && r.text !== text) return { conflict: true, id: nid, text: r.text, at: r.at };
          r.text = text; r.at = now; return { at: now, id: nid };
        }
        if (b.op === 'tab_add') {
          var tid = String(b.id || ('tab' + (++db.seq) + Math.random().toString(36).slice(2, 8)));
          if (!db.blankTabs.some(function (x) { return x.id === tid && x.person === me; })) {
            var name = String(b.name || '').trim(); if (!name) no('Give the tab a name.');
            if (name.length > 24) no('A tab name is up to 24 letters.');
            if (name.toLowerCase() === 'all') no('All is already there.');
            if (db.blankTabs.some(function (x) { return x.person === me && x.name.toLowerCase() === name.toLowerCase(); })) no('There is already a tab with that name.');
            if (db.blankTabs.filter(function (x) { return x.person === me; }).length >= 12) no('You can have up to 12 tabs. Delete one first.');
            db.blankTabs.push({ id: tid, person: me, name: name, created: now });
          }
          return { tabs: this.blank(me).tabs };
        }
        if (b.op === 'tab_rename') { var t1 = tabOf(b.id); var nm = String(b.name || '').trim().slice(0, 60); if (t1 == null || !nm) no('Give the tab a name.');
          db.blankTabs.forEach(function (x) { if (x.id === t1) x.name = nm; }); return { tabs: this.blank(me).tabs }; }
        if (b.op === 'tab_del') { var t2 = tabOf(b.id); if (t2 == null) no('That tab is not here any more.');
          db.blankNotes.forEach(function (x) { if (x.tab === t2 && x.person === me) x.tab = null; });
          db.blankTabs = db.blankTabs.filter(function (x) { return x.id !== t2; }); return { tabs: this.blank(me).tabs }; }
        if (b.op === 'move') { r = noteOf(String(b.id || '')); if (!r) no('That note is not here any more.'); tab = tabOf(b.tab); r.tab = tab; return { at: r.at, id: r.id }; }
        no('Unknown Blank action.');
      },
      notes: function (me) { var n = db.notes[me]; return n ? { text: n.text, at: n.at } : { text: '', at: 0 }; },
      saveNotes: function (me, text) {
        text = String(text == null ? '' : text);
        if (text.length > MAX_NOTES) no('The page is full. Move old notes somewhere else.');
        var now = clock();
        db.notes[me] = { text: text, at: now };
        return now;
      },
      state: function (me) {
        var day = today(clock()), hid = hiddenFor(me), since = addDays(day, -31);
        fill(me, day);
        var open = openStar(me), mineOpen = function (t) { return !t.gone && t.owner === me && !t.parent && t.done_at == null && visible(me, t, hid); };
        var peers = peersOf(me), known = function (x) { return peers.some(function (q) { return q.person === x; }); };
        var tasks = db.tasks.slice().sort(byPos).filter(function (t) { return !t.gone && (t.done_day == null || t.done_day >= since) && visible(me, t, hid); })
          .map(function (t) {
            return { id: t.id, title: t.title, owner: known(t.owner) ? t.owner : null, by: known(t.by) ? t.by : 'someone', day: t.day, brand: t.brand, star: !!t.star,
                     done_day: t.done_day, done_focus: !!t.done_focus, parent: t.parent, done: t.done_day != null,
                     done_by: t.done_by == null ? null : (known(t.done_by) ? t.done_by : 'someone'),
                     locked: t.owner === me && locked(t, day, open) };
          });
        return {
          me: me, owner: isOwner(me), guest: false, today: day, people: peers, tasks: tasks, photos: {},
          undo: db.undo.filter(function (u) { return u.person === me; }).length, invites_on: false, invites: [],
          rounds_today: db.rounds.filter(function (r) { return r.person === me && r.day === day; }).length,
          projects: db.projects.slice().sort(byName).filter(function (p) { return !hid[p.name]; })
            .map(function (p) { return { name: p.name, private: !!p.private, mine: !!(isOwner(me) || (p.by && p.by === me)), people: (db.members[p.name] || []).slice().sort() }; }),
          off: (db.off[day] || []).filter(known).sort(),
          waiting: db.tasks.filter(function (t) { return mineOpen(t) && !t.star && t.day && t.day <= day; }).length,
          later: db.tasks.filter(function (t) { return mineOpen(t) && !t.star && (!t.day || t.day > day); }).length
        };
      },
      board: function (me, days, project) {
        days = (days === 1 || days === 7 || days === 30) ? days : 1;
        if (project != null && project !== '' && (hiddenFor(me)[project] || !db.projects.some(function (p) { return p.name === project && !p.gone; }))) no('Not allowed here.');
        var day = today(clock()), since = addDays(day, -(days - 1)), week = addDays(day, -6), hid = hiddenFor(me), offDay = db.off[day] || [];
        var owner = isOwner(me), guest = !!(person(me) && person(me).role === 'guest');
        var floor = since < week ? since : week;
        var peers = peersOf(me), names = {}, ids = [];
        peers.forEach(function (x) { if (!guest || x.person === me) { names[x.person] = x.name; ids.push(x.person); } });
        var gap = function (later, earlier) { return Math.round((Date.parse(later + 'T00:00:00Z') - Date.parse(earlier + 'T00:00:00Z')) / 86400000); };
        var hhmm = function (ts) { return ts ? new Date((ts + TZ) * 1000).toISOString().slice(11, 16) : ''; };
        var isQuietOff = function (p) { return offDay.indexOf(p) >= 0; };
        var weekend = new Date(day + 'T00:00:00Z').getUTCDay() === 6;
        var quiet = function (p) { return weekend || isQuietOff(p); };
        var rows = db.tasks.filter(function (t) {
          return !t.gone && !t.parent && t.owner != null && ids.indexOf(t.owner) >= 0 &&
            ((t.done_day != null && t.done_day >= floor) || (t.done_at == null && t.day && t.day <= day) || t.star) &&
            (owner || visible(me, t, hid)) && (project == null || (t.brand || '') === project);
        });
        var acc = {};
        ids.forEach(function (p) { acc[p] = { focus: 0, other: 0, out: 0, done: 0, pending: 0, overdue: 0, week: [0, 0, 0, 0, 0, 0, 0], now: [], brands: {}, pd: 0, pp: 0, po: 0 }; });
        var named = [];
        rows.forEach(function (r) {
          var a = acc[r.owner], inSc = visible(me, r, hid);
          if (r.done_day != null && r.done_day >= since) {
            if (r.done_focus) { a.focus++; var k = inSc ? (r.brand || 'Private') : (r.brand ? 'Another project' : 'Private'); a.brands[k] = (a.brands[k] || 0) + 1; } else a.other++;
            if (r.done_out) a.out++;
          }
          if (r.done_day === day) { a.done++; if (!inSc) a.pd++; }
          if (r.done_day != null && r.done_day >= week && r.done_day <= day) a.week[6 - gap(day, r.done_day)]++;
          if (r.done_at == null && r.day && r.day <= day) { a.pending++; if (!inSc) a.pp++; if (r.day < day) { a.overdue++; if (!inSc) a.po++; } }
          if (r.star && inSc) a.now.push(r);
          if (inSc) named.push(r);
        });
        var who = ids.map(function (p) {
          var a = acc[p], wk = a.week.slice(), tot = wk.reduce(function (x, y) { return x + y; }, 0);
          var q = quiet(p);
          return { person: p, name: names[p], you: p === me, off: isQuietOff(p), quiet: q,
            now: a.now.slice().sort(byPos).map(function (r) { return { title: r.title, done: r.done_at != null, brand: r.brand }; }),
            focus: a.focus, other: a.other, out: a.out, done: a.done, pending: a.pending, overdue: a.overdue,
            red_overdue: q ? 0 : a.overdue, due: a.done + a.pending, week: wk, week_total: tot,
            private: { done: a.pd, pending: a.pp, overdue: a.po } };
        });
        var order;
        if (owner) order = who.slice().sort(function (x, y) { return (x.off - y.off) || (y.red_overdue - x.red_overdue) || byName({ name: x.name }, { name: y.name }); });
        else order = who.slice().sort(function (x, y) { return (y.you - x.you) || (x.off - y.off) || byName({ name: x.name }, { name: y.name }); });
        var index = {}; order.forEach(function (w, i) { index[w.person] = i; });
        var just = named.filter(function (r) { return r.done_day === day && r.done_at != null; }).sort(function (x, y) { return y.done_at - x.done_at; }).slice(0, 5);
        var quietOf = {}; who.forEach(function (w) { quietOf[w.person] = w.quiet; });
        var over = named.filter(function (r) { return r.done_at == null && r.day && r.day < day && !quietOf[r.owner]; })
          .sort(function (x, y) { return (index[x.owner] - index[y.owner]) || (x.day < y.day ? -1 : x.day > y.day ? 1 : (x.pos - y.pos)); });
        var brands = {};
        ids.forEach(function (p) { Object.keys(acc[p].brands).forEach(function (k) { brands[k] = (brands[k] || 0) + acc[p].brands[k]; }); });
        var sum = function (f) { return order.reduce(function (x, w) { return x + f(w); }, 0); };
        return { days: days, today: day, quiet_day: weekend,
          done_today: sum(function (w) { return w.done; }), due: sum(function (w) { return w.due; }),
          pending: sum(function (w) { return w.pending; }), overdue: sum(function (w) { return w.red_overdue; }),
          week_total: sum(function (w) { return w.week_total; }),
          focus: sum(function (w) { return w.focus; }), other: sum(function (w) { return w.other; }), out: sum(function (w) { return w.out; }),
          who: order,
          nothing_due: order.filter(function (w) { return w.due === 0; }).map(function (w) { return { name: w.name, off: w.off }; }),
          just_done: just.map(function (r) { return { person: r.owner, name: names[r.owner], title: r.title, project: r.brand, done_at: r.done_at, time: hhmm(r.done_at) }; }),
          overdue_list: over.map(function (r) { return { person: r.owner, name: names[r.owner], title: r.title, project: r.brand, day: r.day, late: gap(day, r.day) }; }),
          brands: Object.keys(brands).map(function (k) { return [k, brands[k]]; }).sort(function (x, y) { return y[1] - x[1] || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0); })
        };
      },
      personDay: function (me, who) {
        var day = today(clock()), hid = hiddenFor(me), owner = isOwner(me), names = {};
        var meP = person(me), guest = !!(meP && meP.role === 'guest');
        peersOf(me).forEach(function (x) { names[x.person] = x.name; });
        if (!names[who] || (guest && who !== me)) no(NOT_IN_PROJECT);
        var weekend = new Date(day + 'T00:00:00Z').getUTCDay() === 6;
        var isOff = (db.off[day] || []).indexOf(who) >= 0, q = weekend || isOff;
        var mine = db.tasks.filter(function (t) { return !t.gone && !t.parent && t.owner === who && (t.done_day === day || (t.done_at == null && t.day && t.day <= day)); })
          .filter(function (t) { return owner || visible(me, t, hid); })
          .map(function (t) { return { r: t, n: visible(me, t, hid) }; });
        var hhmm = function (ts) { return ts ? new Date((ts + TZ) * 1000).toISOString().slice(11, 16) : ''; };
        var done = mine.filter(function (x) { return x.r.done_day === day && x.r.done_at != null; }).sort(function (x, y) { return x.r.done_at - y.r.done_at; });
        var pend = mine.filter(function (x) { return x.r.done_at == null && x.r.day && x.r.day <= day; })
          .sort(function (x, y) { return (x.r.day < y.r.day ? -1 : x.r.day > y.r.day ? 1 : x.r.pos - y.r.pos); });
        var overdue = pend.filter(function (x) { return x.r.day < day; }).length;
        var byOf = function (r) { if (r.done_by == null || r.done_by === who) return null; return names[r.done_by] || 'someone'; };
        return { person: who, name: names[who], off: isOff, quiet: q,
          done: done.length, due: done.length + pend.length, overdue: overdue, red_overdue: q ? 0 : overdue,
          private: { done: done.filter(function (x) { return !x.n; }).length, pending: pend.filter(function (x) { return !x.n; }).length,
                     overdue: pend.filter(function (x) { return x.r.day < day && !x.n; }).length },
          done_list: done.filter(function (x) { return x.n; }).map(function (x) { return { id: x.r.id, title: x.r.title, project: x.r.brand, time: hhmm(x.r.done_at), ticked_by: byOf(x.r) }; }),
          pending_list: pend.filter(function (x) { return x.n; }).map(function (x) {
            var late = Math.round((Date.parse(day + 'T00:00:00Z') - Date.parse(x.r.day + 'T00:00:00Z')) / 86400000);
            return { id: x.r.id, title: x.r.title, project: x.r.brand, day: x.r.day, late: late, red: (x.r.day < day && !q), three: !!x.r.star }; }) };
      },
      projectsBoard: function (me, days) {
        days = (days === 1 || days === 7 || days === 30) ? days : 1;
        var now = clock(), day = today(now), owner = isOwner(me), hid = hiddenFor(me);
        var weekFrom = addDays(day, -6), meta = {};
        db.projects.forEach(function (p) { if (!p.gone) meta[p.name] = db.members[p.name] || []; });
        var keys = Object.keys(meta).filter(function (k) { return !hid[k]; });
        if (owner) keys.push('');
        var acc = {};
        keys.forEach(function (k) { acc[k] = { done: 0, pending: 0, overdue: 0, week: [0, 0, 0, 0, 0, 0, 0], last: null }; });
        db.tasks.forEach(function (r) {
          if (r.gone || r.parent) return;
          var k = r.brand || '';
          if (!(k in acc)) return;
          if (!k && !owner) return;
          if (k && hid[k]) return;
          var a = acc[k];
          if (r.done_at != null && (a.last == null || r.done_at > a.last)) a.last = r.done_at;
          if (r.done_day === day) a.done++;
          if (r.done_day != null && r.done_day >= weekFrom && r.done_day <= day) {
            a.week[6 - Math.round((Date.parse(day + 'T00:00:00Z') - Date.parse(r.done_day + 'T00:00:00Z')) / 86400000)]++;
          }
          if (r.done_at == null && r.day && r.day <= day) { a.pending++; if (r.day < day) a.overdue++; }
        });
        var out = keys.filter(function (k) { return !(k === '' && !(acc[k].done || acc[k].pending || acc[k].last)); }).map(function (k) {
          var a = acc[k], open = k !== '' && !(meta[k] && meta[k].length);
          var lastTxt = lastDoneText(a.last, now);
          if (open) lastTxt = 'Open to everyone - ' + lastTxt.charAt(0).toLowerCase() + lastTxt.slice(1);
          var wk = a.week.slice(), tot = wk.reduce(function (x, y) { return x + y; }, 0);
          return { name: k === '' ? 'No project' : k, key: k, open_to_all: open, done: a.done, due: a.done + a.pending, overdue: a.overdue,
            week: wk, week_total: tot, last_done_at: a.last, second: a.overdue ? (a.overdue + ' overdue') : lastTxt };
        });
        out.sort(function (x, y) { return (y.overdue - x.overdue) || (x.name.toLowerCase() < y.name.toLowerCase() ? -1 : x.name.toLowerCase() > y.name.toLowerCase() ? 1 : 0); });
        return { days: days, today: day, quiet_day: new Date(day + 'T00:00:00Z').getUTCDay() === 6, projects: out,
          nothing_due: out.filter(function (x) { return x.due === 0; }).map(function (x) { return x.name; }).sort() };
      },
      window: function (me, from, to, view, project) {
        var now = clock(), nowDay = today(now), owner = isOwner(me), hid = hiddenFor(me);
        var ok = function (d) { return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d; };
        if (!ok(from) || !ok(to) || from > to) no('That is not a day.');
        if (to > nowDay) no('That day has not come yet.');
        var span = Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000) + 1;
        if (span > 366) no('That range is too long.');
        var calMonth = (function () {
          if (from.slice(8) !== '01') return false;
          var nx = new Date(from + 'T00:00:00Z'); nx.setUTCMonth(nx.getUTCMonth() + 1, 1);
          var last = addDays(nx.toISOString().slice(0, 10), -1);
          return to === last || (to === nowDay && from.slice(0, 7) === nowDay.slice(0, 7));
        })();

        if (project != null && project !== '' && (hid[project] || !db.projects.some(function (p) { return p.name === project && !p.gone; }))) no('Not allowed here.');
        var meP = person(me), guest = !!(meP && meP.role === 'guest');
        var names = {};
        if (owner) db.people.forEach(function (x) { names[x.person] = x.name; });
        else if (guest) names[me] = meP.name;
        else peersOf(me).forEach(function (x) { names[x.person] = x.name; });
        var label = function (o) { if (o == null) return 'No one'; var n = names[o] || 'someone'; var pp = person(o); return (owner && pp && pp.gone) ? n + ' (left)' : n; };
        var perDay = {}, people = {}, projs = {}, named = [], privDone = 0;
        var binnedP = {}; db.projects.forEach(function (p) { if (p.gone) binnedP[p.name] = 1; });
        db.tasks.forEach(function (r) {
          if (r.gone || r.parent || r.done_day == null || r.done_day < from || r.done_day > to) return;
          if (project != null && (r.brand || '') !== project) return;
          var vis = visible(me, r, hid);
          if (r.brand && binnedP[r.brand]) return;
          if (!owner && !vis) return;
          if (!owner && r.brand == null && r.owner !== me) return;
          if (!owner && r.owner != null && names[r.owner] === undefined) return;
          if (guest && r.owner !== me) return;
          perDay[r.done_day] = (perDay[r.done_day] || 0) + 1;
          var pk = r.owner == null ? '\u0000' : r.owner;
          people[pk] = (people[pk] || 0) + 1;
          var k = r.brand || ''; projs[k] = (projs[k] || 0) + 1;
          if (vis && span === 1) named.push(r);
          if (!vis) privDone++;
        });
        var bars = null;
        if (span <= 31) { bars = []; for (var i = 0; i < span; i++) { var d = addDays(from, i); bars.push(perDay[d] || 0); } }
        var total = Object.keys(perDay).reduce(function (x, k) { return x + perDay[k]; }, 0);
        var hhmm = function (ts) { return ts ? new Date((ts + TZ) * 1000).toISOString().slice(11, 16) : ''; };
        return { view: view, from: from, to: to, today: nowDay, mode: span === 1 ? 'day' : 'range', record_start: null,
          before_record: true, no_record: false, pending: null, done_total: total, private_done: privDone, bars: bars,
          done_list: named.sort(function (x, y) { return x.done_at - y.done_at; }).map(function (r) {
            return { person: (r.owner != null && names[r.owner] !== undefined) ? r.owner : null, name: label(r.owner), title: r.title, project: r.brand, time: hhmm(r.done_at) }; }),
          people: Object.keys(people).filter(function (k) { return k !== '\u0000' && names[k] !== undefined; }).map(function (k) {
            return { person: k, name: label(k), you: k === me, done: people[k], due: null, overdue: null }; }),
          projects: Object.keys(projs).filter(function (k) { return owner || k !== ''; }).map(function (k) { return { name: k || 'No project', key: k, done: projs[k], due: null, overdue: null }; }) };
      },
      doneList: function (me, from, to, project, offset) {
        var nowDay = today(clock()), owner = isOwner(me), hid = hiddenFor(me), guest = !!(person(me) && person(me).role === 'guest');
        var ok = function (d) { return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d; };
        if (!ok(from) || !ok(to) || from > to) no('That is not a day.');
        if (to > nowDay) no('That day has not come yet.');
        if (project != null && project !== '' && (hid[project] || !db.projects.some(function (p) { return p.name === project && !p.gone; }))) no('Not allowed here.');
        var names = {}, meP = person(me);
        if (owner) db.people.forEach(function (x) { names[x.person] = x.name; });
        else if (guest) names[me] = meP.name;
        else peersOf(me).forEach(function (x) { names[x.person] = x.name; });
        var binnedP = {}; db.projects.forEach(function (p) { if (p.gone) binnedP[p.name] = 1; });
        var hhmm = function (ts) { return ts ? new Date((ts + TZ) * 1000).toISOString().slice(11, 16) : ''; };
        var rows = db.tasks.filter(function (r) {
          if (r.gone || r.parent || r.done_at == null || r.done_day == null || r.done_day < from || r.done_day > to) return false;
          if (r.brand && binnedP[r.brand]) return false;
          if (project != null && (r.brand || '') !== project) return false;
          if (owner) return visible(me, r, hid);
          if (!visible(me, r, hid)) return false;
          if (r.brand == null && r.owner !== me) return false;
          if (guest && r.owner !== me) return false;
          return r.owner == null || names[r.owner] !== undefined;
        }).sort(function (x, y) { return y.done_at - x.done_at; });
        var start = Math.max(0, +offset || 0), items = rows.slice(start, start + 200);
        return { from: from, to: to, today: nowDay, project: project == null ? null : project, more: rows.length > start + 200, total: rows.length,
          next: rows.length > start + 200 ? start + 200 : null,
          items: items.map(function (r) {
            return { id: r.id, title: r.title, person: r.owner == null ? 'No one' : (names[r.owner] || 'someone'),
              person_id: (r.owner != null && names[r.owner] !== undefined) ? r.owner : null, project: r.brand, done_at: hhmm(r.done_at), day: r.done_day }; }) };
      },
      projectDay: function (me, name) {
        var now = clock(), day = today(now), owner = isOwner(me), hid = hiddenFor(me);
        var key = name === 'No project' ? '' : name;
        if (key === '' && !owner) no('That project is gone.');
        if (key && (hid[key] || !proj(key) || proj(key).gone)) no('That project is gone.');
        var peers = {}; peersOf(me).forEach(function (x) { peers[x.person] = x.name; });
        var offDay = db.off[day] || [];
        var weekend = new Date(day + 'T00:00:00Z').getUTCDay() === 6;
        var quietFor = function (p) { return weekend || (p != null && peers[p] !== undefined && offDay.indexOf(p) >= 0); };
        var groups = {}, overdue = 0;
        var hhmm = function (ts) { return ts ? new Date((ts + TZ) * 1000).toISOString().slice(11, 16) : ''; };
        db.tasks.forEach(function (r) {
          if (r.gone || r.parent || (r.brand || '') !== key) return;
          var named = visible(me, r, hid);
          if (!owner && !named) return;
          if (r.done_at == null && r.day && r.day < day) overdue++;

          var out = r.owner != null && !peers[r.owner];
          var ok = r.owner == null ? '\u0000' : (out ? '\u0001out' : r.owner);
          var g = groups[ok] || (groups[ok] = { owner: out ? '\u0001out' : r.owner, out: out, done: 0, pending: 0, pdone: 0, ppend: 0, dl: [], pl: [] });
          var shown = named && !out;
          if (r.done_day === day && r.done_at != null) { g.done++; if (shown) g.dl.push(r); else g.pdone++; }
          if (r.done_at == null && r.day && r.day <= day) { g.pending++; if (shown) g.pl.push(r); else g.ppend++; }
        });
        var label = function (o) { return o == null ? 'No one' : (o === '\u0001out' ? 'someone' : (peers[o] || 'someone')); };
        var list = Object.keys(groups).map(function (k) { return groups[k]; });
        list.sort(function (x, y) { return (y.done - x.done) || (label(x.owner).toLowerCase() < label(y.owner).toLowerCase() ? -1 : 1); });
        var done = 0, due = 0;
        list.forEach(function (g) { done += g.done; due += g.done + g.pending; });
        return { name: name, key: key, today: day, done: done, due: due, overdue: overdue, quiet_day: weekend, groups: list.map(function (g) {
          var shownId = (g.owner == null || (!g.out && peers[g.owner])) ? (g.owner == null ? null : g.owner) : null;
          var q = quietFor(g.owner);
          return { person: shownId, name: label(g.owner), done: g.done, due: g.done + g.pending,
            private: { done: g.pdone, pending: g.ppend },
            done_list: g.dl.slice().sort(function (x, y) { return x.done_at - y.done_at; }).map(function (r) { return { id: r.id, title: r.title, time: hhmm(r.done_at) }; }),
            pending_list: g.pl.slice().sort(function (x, y) { return x.day < y.day ? -1 : x.day > y.day ? 1 : x.pos - y.pos; }).map(function (r) {
              return { id: r.id, title: r.title, day: r.day, late: Math.round((Date.parse(day + 'T00:00:00Z') - Date.parse(r.day + 'T00:00:00Z')) / 86400000), red: (r.day < day && !q), three: !!r.star }; }) };
        }) };
      },
      projectAdd: function (me, name, priv, list) {
        needMaker(me);
        var n = squash(name).slice(0, 40);
        if (!n) no('Type the project name first.');
        if (n === 'No project') no(NOT_ALLOWED);
        var ex = proj(n);
        if (ex) {
          if (hiddenFor(me)[n]) { if (ex.gone && isOwner(me)) no('That project was deleted. Undo it, or use another name.'); no(NOT_ALLOWED); }
          if (priv) { needOwner(me); E.projectPeople(me, n, [me]); }
          return n;
        }
        newProject(me, n, list, !!priv);
        return n;
      },
      projectRemove: function (me, name) {
        var p = mayDelete(me, name);
        if (hiddenFor(me)[name]) no('That project is gone.');
        p.gone = 1; p.gone_by = me;
        people().forEach(function (x) {
          stars(x.person).forEach(function (s) { if (s.brand === name) { s.star = 0; s.done_focus = 0; } });
          roundCheck(x.person);
        });
      },
      projectRestore: function (me, name) {
        var p = mayDelete(me, name);
        if (!db.members[name] && !people().some(function (x) { return x.person === p.gone_by && !x.gone; }))
          no('That project is gone.');
        if (!(isOwner(me) || (p.gone_by && p.gone_by === me))) no('Only the owner can bring that project back.');
        p.gone = 0;
      },
      teamRename: function (me, who, name) {
        needOwner(me);
        var p = person(who);
        if (!p || p.gone) no('That person is not in the team.');
        var n = squash(name).slice(0, 40);
        if (!n) no('Type the name first.');
        if (people().some(function (x) { return x.person !== who && x.name.toLowerCase() === n.toLowerCase(); })) no('Someone has that name already.');
        p.name = n;
      },
      projectPeople: function (me, name, list) {
        var p = proj(name);
        if (!p || p.gone || hiddenFor(me)[name]) no('That project is gone.');
        var ownerActs = isOwner(me);
        if (!ownerActs && p.by !== me) no('Only the owner can do that.');
        var all = people().map(function (x) { return x.person; });
        var owners = people().filter(function (x) { return x.role === 'owner'; }).map(function (x) { return x.person; });
        var seen = peersOf(me).map(function (x) { return x.person; });
        if (!ownerActs) {
          var had = db.members[name];
          if (!had) return;
          db.members[name] = had.concat(all.filter(function (x) { return seen.indexOf(x) >= 0 && (list || []).indexOf(x) >= 0 || x === me; }))
            .filter(function (x, i, a) { return a.indexOf(x) === i; }).sort();
          if (db.members[name].some(function (x) { return x !== me; })) p.private = 0;
          return;
        }
        var inn = all.filter(function (x) { return ((list || []).indexOf(x) >= 0 && seen.indexOf(x) >= 0) || owners.indexOf(x) >= 0 || (!ownerActs && x === me); });
        if (ownerActs && inn.length === all.length) delete db.members[name]; else db.members[name] = inn.slice().sort();
        if (ownerActs) p.private = (inn.length === owners.length) ? 1 : 0;
        all.filter(function (x) { return inn.indexOf(x) < 0; }).forEach(function (x) {
          stars(x).forEach(function (s) { if (s.brand === name) { s.star = 0; s.done_focus = 0; } });
          roundCheck(x);
        });
      },
      teamAdd: function (me, name) {
        needOwner(me);
        var n = squash(name).slice(0, 40);
        if (!n) no('Type the name first.');
        var id = 'team:' + n, p = person(id);
        if (p) p.gone = 0; else db.people.push({ person: id, name: n, role: 'member', gone: 0 });
        return id;
      },
      teamRemove: function (me, who) {
        needOwner(me);
        var p = person(who);
        if (!p || p.gone) no('That person is not in the team.');
        if (p.role === 'owner') no('The owner stays.');
        p.gone = 1;
        db.tasks = db.tasks.filter(function (t) { return !(t.owner === who && t.brand == null); });
        db.tasks = db.tasks.filter(function (t) { return !t.parent || raw(t.parent); });
        delete db.notes[who];
        db.blankNotes = db.blankNotes.filter(function (x) { return x.person !== who; }); db.blankTabs = db.blankTabs.filter(function (x) { return x.person !== who; }); delete db.blankMigrated[who];
        db.undo = db.undo.filter(function (u) { return u.person !== who; });
        db.tasks.forEach(function (t) { if (t.owner === who && t.done_at == null && !t.gone) { t.owner = null; t.star = 0; } });
        Object.keys(db.members).forEach(function (k) {
          var was = db.members[k].indexOf(who) >= 0;
          db.members[k] = db.members[k].filter(function (x) { return x !== who; });
          if (!db.members[k].length) { delete db.members[k]; var pj = proj(k); if (was && pj) { pj.gone = 1; pj.gone_by = who; } }
        });
      },
      setOff: function (me, who, off) {
        if (who !== me) needOwner(me);
        var day = today(clock()), l = db.off[day] || (db.off[day] = []), i = l.indexOf(who);
        if (off && i < 0) l.push(who);
        if (!off && i >= 0) l.splice(i, 1);
      },

      undoable: function (me, fn) {
        var before = rows(), r0 = db.rseq, out = fn();
        fill(me);
        var after = rows(), changed = [], made = [], hid = hiddenFor(me);
        Object.keys(before).forEach(function (i) { if (after[i] && !same(before[i], after[i]) && visible(me, before[i], hid) && visible(me, after[i], hid)) changed.push([before[i], after[i]]); });
        Object.keys(after).forEach(function (i) { if (!before[i] && visible(me, after[i], hid)) made.push(after[i]); });
        if (changed.length || made.length) {
          db.undo.push({ person: me, data: { changed: changed, made: made, rounds: db.rounds.filter(function (r) { return r.id > r0; }).map(function (r) { return r.id; }) } });
          var mine = db.undo.filter(function (u) { return u.person === me; });
          if (mine.length > MAX_UNDO) db.undo.splice(db.undo.indexOf(mine[0]), 1);
        }
        return out;
      },
      undo: function (me) {
        var e = null;
        for (var i = db.undo.length - 1; i >= 0 && !e; i--) if (db.undo[i].person === me) e = db.undo[i];
        if (!e) no('Nothing to undo.');
        db.undo.splice(db.undo.indexOf(e), 1);
        var d = e.data, now = rows();
        var hid = hiddenFor(me);
        if (d.changed.some(function (c) { return !visible(me, c[0], hid) || !visible(me, c[1], hid); }) || d.made.some(function (a) { return !visible(me, a, hid); })) no(GONE);
        var stale = function (a) { return !now[a.id] || !same(now[a.id], a); };
        if (d.changed.some(function (c) { return stale(c[1]); }) || d.made.some(stale)) no('That changed since. It cannot be undone.');
        d.changed.forEach(function (c) { var t = raw(c[0].id); COLS.forEach(function (k) { t[k] = c[0][k]; }); });
        d.made.forEach(function (a) { db.tasks.splice(db.tasks.indexOf(raw(a.id)), 1); });
        db.rounds = db.rounds.filter(function (r) { return d.rounds.indexOf(r.id) < 0; });
        var back = {}, who = {};
        d.changed.forEach(function (c) { back[c[0].id] = 1; if (c[0].star && c[0].owner) who[c[0].owner] = 1; });
        Object.keys(who).forEach(function (p) {
          var box = stars(p).sort(function (a, b) { return (back[a.id] ? 1 : 0) - (back[b.id] ? 1 : 0) || a.pos - b.pos; });
          box.slice(0, Math.max(0, box.length - MAX_STARS)).forEach(function (t) { t.star = 0; });
        });
      },

      op: function (me, b) {
        if (['add', 'edit', 'tick', 'untick', 'move', 'star', 'unstar', 'remove', 'indent', 'outdent'].indexOf(b.op) >= 0) return E.undoable(me, function () { return E.run(me, b); });
        return E.run(me, b);
      },
      run: function (me, b) {
        var id = b.id, done = false, f = {};
        if (b.op === 'undo') E.undo(me);
        else if (b.op === 'indent') E.indent(me, id, b.under);
        else if (b.op === 'outdent') E.outdent(me, id);
        else if (b.op === 'add') id = E.add(me, b.title, b.day, b.brand, b.owner);
        else if (b.op === 'edit') { ['title', 'day', 'brand', 'owner'].forEach(function (k) { if (k in b) f[k] = b[k]; }); E.edit(me, id, f); }
        else if (b.op === 'tick') done = E.tick(me, id, !!b.force);
        else if (b.op === 'untick') E.untick(me, id);
        else if (b.op === 'move') done = E.move(me, id, !!b.box, b.before);
        else if (b.op === 'star') E.star(me, id);
        else if (b.op === 'unstar') done = E.unstar(me, id);
        else if (b.op === 'remove') E.remove(me, id);
        else if (b.op === 'project_add') E.projectAdd(me, b.name, !!b.private, Array.isArray(b.people) ? b.people : null);
        else if (b.op === 'project_remove') E.projectRemove(me, String(b.name || ''));
        else if (b.op === 'project_restore') E.projectRestore(me, String(b.name || ''));
        else if (b.op === 'team_rename') E.teamRename(me, String(b.person || ''), b.name);
        else if (b.op === 'project_people') E.projectPeople(me, b.name, Array.isArray(b.people) ? b.people : []);
        else if (b.op === 'team_add') E.teamAdd(me, b.name);
        else if (b.op === 'team_remove') E.teamRemove(me, b.person);
        else if (b.op === 'off') E.setOff(me, b.person || me, !!b.off);
        else if (b.op === 'photo_set' || b.op === 'photo_remove') no('Photos are kept on the server only.');
        else no('Unknown action.');
        return { id: id, round_done: !!done };
      }
    };
    return E;
  }

  var api = { create: create, empty: empty, today: today, TZ: TZ };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.TasksEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
