/* Where the tasks live: this browser only (localStorage). No server, no login, nothing is sent anywhere.
   engine.js holds the rules, app.js draws the screens, this file saves and brings the sample data.
   To use your own server, give app.js an object with the same functions as the one returned here. */
(function () {
  'use strict';
  var KEY = 'tasks.v1', ME = 'me', X = window.TasksEngine, TZ = X.TZ, db, E, last = '';
  function now() { return Date.now() / 1000; }
  function today() { return X.today(now()); }
  function addDays(day, n) { var d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function weekday(day) { return new Date(day + 'T00:00:00Z').getUTCDay(); }
  function startOf(day) { return Date.parse(day + 'T00:00:00Z') / 1000 - TZ; }
  function hhmm(ts) { return ts ? new Date((ts + TZ) * 1000).toISOString().slice(11, 16) : ''; }
  function no(msg) { var e = new Error(msg); e.refused = true; throw e; }
  function extra() { return { sample: false, habits: [], marks: {}, act: {}, seen: {}, agents: [], photos: {}, quote: 0 }; }

  /* ---------- saving ---------- */
  function use(next) { Object.keys(db).forEach(function (k) { delete db[k]; }); Object.assign(db, next); }
  function read() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function parse(raw) { try { var d = JSON.parse(raw); return d && Array.isArray(d.tasks) && d.x ? d : null; } catch (e) { return null; } }
  function save() {
    var raw = JSON.stringify(db);
    if (raw === last) return;
    try { localStorage.setItem(KEY, raw); last = raw; } catch (e) { no('This browser could not save. Not saved.'); }
  }
  function sync() { var raw = read(); if (raw && raw !== last) { var d = parse(raw); if (d) { use(d); last = raw; } } }   /* another tab saved something */
  function run(fn) {
    return new Promise(function (ok, bad) {
      try { sync(); var r = fn(); save(); ok(r); }
      catch (e) { var er = new Error(e.refused ? e.message : 'Something went wrong. Not saved.'); er.refused = true; if (!e.refused) console.error(e); bad(er); }
    });
  }
  function fresh() { var d = X.empty(); d.x = extra(); return d; }
  function startEmpty() { use(fresh()); E.syncPeople([{ actor: ME, name: 'You', role: 'owner' }]); save(); }
  function startSample() { use(fresh()); sample(); save(); }

  /* ---------- sample data: made-up people, made-up work ---------- */
  function sample() {
    var day = today(), t0 = now(), seed = 7, P = {};
    function rnd(n) { seed = (seed * 16807) % 2147483647; return seed % n; }
    E.syncPeople([{ actor: ME, name: 'Maya', role: 'owner' }]);
    ['Asha', 'Bikram', 'Rohan', 'Sita'].forEach(function (n) { P[n] = E.teamAdd(ME, n); });
    E.projectAdd(ME, 'Shop', false, [P.Asha, P.Bikram, P.Rohan, P.Sita]);
    E.projectAdd(ME, 'Website', false, [P.Asha, P.Rohan]);
    E.projectAdd(ME, 'Videos', false, [P.Asha, P.Sita]);
    E.projectAdd(ME, 'Stock', false, [P.Bikram, P.Sita]);
    E.projectAdd(ME, 'Home', true);
    function put(who, title, d, brand, o) {
      o = o || {};
      var t, id = E.add(o.by || who, title, d, brand || null, who);
      t = E.db.tasks.filter(function (x) { return x.id === id; })[0];
      t.created = o.created || Math.max(startOf(day) + 1, t0 - 7200); t.star = o.star ? 1 : 0;
      if (o.done) { t.done_at = o.done; t.done_day = X.today(o.done); t.done_by = who; t.done_focus = o.star || o.focus ? 1 : 0; }
      return id;
    }
    var WORK = {
      Shop: ['Reply to customers', 'Pack the orders', 'Call the box supplier', 'Check the refunds', 'Update the opening hours', 'Send the invoices'],
      Website: ['Fix the menu on phones', 'New photos for the front page', 'Test the checkout', 'Write the FAQ', 'Make the page faster'],
      Videos: ['Film the packing clip', 'Pick the music', 'Write the captions', 'Edit the short video', 'Plan next week’s videos'],
      Stock: ['Count box 3', 'Order more tape', 'Label the new shelf', 'Check the delivery', 'Move the winter stock'],
      Home: ['Water the garden', 'Pay the internet bill', 'Fix the bike']
    };
    var TEAM = [[ME, ['Shop', 'Website', 'Home'], 3], [P.Asha, ['Shop', 'Website', 'Videos'], 4], [P.Bikram, ['Shop', 'Stock'], 3], [P.Rohan, ['Website', 'Shop'], 2], [P.Sita, ['Videos', 'Stock'], 3]];
    for (var i = 34; i >= 1; i--) {   /* the last weeks, so the Board has a past */
      var d = addDays(day, -i), rest = weekday(d) === 6;
      TEAM.forEach(function (w) {
        for (var k = 0, n = rest ? rnd(2) : rnd(w[2] + 1); k < n; k++) {
          var pr = w[1][rnd(w[1].length)], at = startOf(d) + 9 * 3600 + rnd(8 * 3600), late = rnd(9) === 0;
          put(w[0], WORK[pr][rnd(WORK[pr].length)], late ? addDays(d, -1) : d, pr, { done: at, created: at - 20000, focus: rnd(3) > 0 });
        }
        var a = E.db.x.act[d] || (E.db.x.act[d] = {});
        if (!rest || rnd(2)) a[w[0]] = { opens: 1 + rnd(6), s: 60 * (4 + rnd(24)) };
      });
    }
    function ago(min) { return Math.max(startOf(day) + 1, t0 - min * 60); }
    /* today */
    var clip;
    put(ME, 'Choose the new packaging', day, 'Shop', { star: 1, done: ago(95) });
    put(ME, 'Check the new front page', day, 'Website', { star: 1 });
    put(ME, 'Decide the video budget', day, 'Shop', { star: 1 });
    put(ME, 'Water the garden', day, 'Home');
    put(ME, 'Call the bank', day);
    put(ME, 'Plan the next trek', null, 'Home');
    put(ME, 'Write one page', addDays(day, 1));
    put(P.Asha, 'Reply to customers', day, 'Shop', { star: 1, done: ago(40) });
    clip = put(P.Asha, 'Edit the short video', day, 'Videos', { star: 1 });
    ['Pick the music', 'Write the captions'].forEach(function (s) { E.indent(P.Asha, put(P.Asha, s, null), clip); });
    put(P.Asha, 'New photos for the front page', day, 'Website', { star: 1 });
    put(P.Asha, 'Test the checkout', addDays(day, 2), 'Website');
    put(P.Bikram, 'Pack the orders', day, 'Shop', { star: 1, done: ago(70) });
    put(P.Bikram, 'Count box 3', day, 'Stock', { star: 1 });
    put(P.Bikram, 'Check the delivery', addDays(day, -1), 'Stock', { star: 1, created: startOf(addDays(day, -1)) + 30000 });
    put(P.Rohan, 'Fix the menu on phones', day, 'Website', { star: 1, done: ago(130), by: ME });
    put(P.Rohan, 'Make the page faster', day, 'Website', { star: 1 });
    put(P.Sita, 'Film the packing clip', day, 'Videos', { star: 1 });
    put(P.Sita, 'Label the new shelf', day, 'Stock');
    var x = E.db.x, a0 = x.act[day] = {};
    TEAM.forEach(function (w, n) { if (w[0] !== ME) { a0[w[0]] = { opens: 2 + n, s: 60 * (6 + 5 * n) }; x.seen[w[0]] = ago(8 + 17 * n); } });
    a0[ME] = { opens: 3, s: 60 * 14 }; x.seen[ME] = t0;
    /* Blank: notes */
    E.db.blankMigrated[ME] = 1;
    E.db.blankTabs.push({ id: 'ideas', person: ME, name: 'Ideas', created: t0 - 90000 });
    [['n1', null, 'Blank is one page for everything.\nJust type. It saves by itself.'], ['n2', 'ideas', 'Video idea: from order to doorstep in 30 seconds'], ['n3', null, 'Ask Rohan about the new menu\nBank opens at 10']]
      .forEach(function (n, k) { E.db.blankNotes.push({ id: n[0], person: ME, tab: n[1], text: n[2], created: t0 - 80000 + k * 20000, at: t0 - 80000 + k * 20000 }); });
    /* Habits */
    ['Wake up early', 'Exercise', 'Read 10 pages', 'No phone at dinner'].forEach(function (n, k) {
      x.habits.push({ id: k + 1, name: n });
      week().forEach(function (d2, j) { if (d2 < day && (k + j) % 4 !== 3 || d2 === day && k < 2) x.marks[(k + 1) + '|' + d2] = 1; });
    });
    /* Agents: AI helpers with their own list */
    x.agents = [
      { person: 'bot:writer', name: 'Writer', tasks: [
        { id: 'a1', title: 'Draft the packing video captions', project: 'Videos', status: 'waiting', start: 5400, waited: 1500, proof: 'draft: captions, version 2', check: 'ok', note: 'Pick caption A or B.' },
        { id: 'a2', title: 'Write the FAQ from customer questions', project: 'Website', status: 'doing', start: 2400 },
        { id: 'a3', title: 'Shorten the return policy', project: 'Shop', status: 'done', start: 90000, proof: 'draft: return policy', check: 'ok' }] },
      { person: 'bot:research', name: 'Research', tasks: [
        { id: 'a4', title: 'Compare 5 box suppliers', project: 'Stock', status: 'doing', start: 4100 },
        { id: 'a5', title: 'Find 10 packing video examples', project: 'Videos', status: 'todo' }] },
      { person: 'bot:designer', name: 'Designer', tasks: [
        { id: 'a6', title: 'Front page picture, 2 versions', project: 'Website', status: 'waiting', start: 7800, waited: 3000, proof: 'picture: front page, version 1', check: 'ok', note: 'Which one do you like?' },
        { id: 'a7', title: 'Label for the new shelf', project: 'Stock', status: 'todo' }] }];
    x.agents.forEach(function (l) { l.tasks.forEach(function (t) { if (t.start) t.start = t0 - t.start; }); });
    x.sample = true;
  }

  /* ---------- the pages the engine does not know ---------- */
  function week() { var d = today(), sun = addDays(d, -weekday(d)), out = []; for (var i = 0; i < 7; i++) out.push(addDays(sun, i)); return out; }
  function habitsPage() {
    var x = db.x, days = week(), t = today(), up = days.filter(function (d) { return d <= t; }).length, marks = {}, n = {};
    x.habits.forEach(function (h) { n[h.id] = 0; days.forEach(function (d) { if (x.marks[h.id + '|' + d]) { marks[h.id + '|' + d] = 1; n[h.id]++; } }); });
    var filled = x.habits.reduce(function (s, h) { return s + n[h.id]; }, 0), total = x.habits.length * up;
    var rows = x.habits.map(function (h) { return { id: h.id, name: h.name, n: n[h.id] }; });
    return { today: t, days: days, elapsed: up, habits: x.habits.map(function (h) { return { id: h.id, name: h.name }; }), marks: marks,
      week: { hit: total ? Math.round(100 * filled / total) : 0, filled: filled, total: total, good: rows.filter(function (r) { return r.n >= 5; }).length, of: rows.length,
        best: rows.slice().sort(function (a, b) { return b.n - a.n; }).slice(0, 3), lacking: rows.slice().sort(function (a, b) { return a.n - b.n; }).slice(0, 3),
        tasks_done: db.tasks.filter(function (k) { return !k.gone && k.owner === ME && k.done_day >= days[0] && k.done_day <= days[6]; }).length } };
  }
  function habitsPost(b) {
    var x = db.x, h = x.habits.filter(function (k) { return k.id === b.id; })[0];
    if (b.op === 'add') {
      var name = String(b.name || '').trim().replace(/\s+/g, ' ');
      if (!name || name.length > 40) no('Give the habit a name (1 to 40 letters).');
      if (x.habits.length >= 30) no('You have 30 habits. Remove one first.');
      x.habits.push({ id: x.habits.reduce(function (m, k) { return Math.max(m, k.id); }, 0) + 1, name: name });
    } else if (!h) no('That habit is not here any more.');
    else if (b.op === 'set') { if (week().indexOf(b.day) < 0 || b.day > today()) no('That day is not on the page.'); if (b.done) x.marks[b.id + '|' + b.day] = 1; else delete x.marks[b.id + '|' + b.day]; }
    else if (b.op === 'remove') { x.habits = x.habits.filter(function (k) { return k !== h; }); Object.keys(x.marks).forEach(function (k) { if (k.indexOf(b.id + '|') === 0) delete x.marks[k]; }); }
    return habitsPage();
  }
  function mains() { return db.tasks.filter(function (t) { return !t.gone && !t.parent; }); }
  function activity(from, to) {
    var t = today(), rows = E.people().map(function (p) {
      var o = { person: p.person, name: p.name, you: p.person === ME, opens: 0, added: 0, done: 0, active_min: 0 }, s = 0, at = db.x.seen[p.person];
      Object.keys(db.x.act).forEach(function (d) { var a = db.x.act[d][p.person]; if (a && d >= from && d <= to) { o.opens += a.opens; s += a.s; } });
      mains().forEach(function (k) { var c = X.today(k.created); if (k.by === p.person && c >= from && c <= to) o.added++; if (k.owner === p.person && k.done_day && k.done_day >= from && k.done_day <= to) o.done++; });
      o.active_min = Math.round(s / 60); o.last_day = at ? X.today(at) : null; o.last_time = at ? hhmm(at) : null;
      return o;
    });
    var use4 = function (r) { return [r.active_min, r.opens, r.done, r.added]; }, place = 0, prev = '';
    rows.sort(function (a, b) { var p = use4(a), q = use4(b); for (var i = 0; i < 4; i++) if (p[i] !== q[i]) return q[i] - p[i]; return a.name < b.name ? -1 : 1; });
    rows.forEach(function (r) { var u = use4(r).join(); if (u === '0,0,0,0') { r.rank = 0; return; } if (u !== prev) { place++; prev = u; } r.rank = place; });
    return { from: from, to: to, today: t, owner: true, people: rows };
  }
  function ping(b) {
    var d = today(), day = db.x.act[d] || (db.x.act[d] = {}), a = day[ME] || (day[ME] = { opens: 0, s: 0 });
    a.s += Math.max(0, Math.min(3600, +b.active_s || 0)); if (b.open) a.opens++;
    db.x.seen[ME] = now();
    var cut = addDays(d, -90); Object.keys(db.x.act).forEach(function (k) { if (k < cut) delete db.x.act[k]; });
    return { ok: true };
  }
  var LABEL = { todo: 'To do', doing: 'Doing', waiting: 'Waiting for you', done: 'Done' };
  function agents() {
    var t = now(), waiting = 0, lanes = db.x.agents.map(function (l) {
      return { person: l.person, name: l.name, photo: (db.x.photos[l.person] || {}).data || null, tasks: l.tasks.map(function (k) {
        if (k.status === 'waiting') waiting++;
        return { id: k.id, title: k.title, project: k.project, status: k.status, label: LABEL[k.status], proof: k.proof || null, note: k.note || null, check: k.check || null,
                 check_reason: k.check ? 'proof is there' : null, elapsed_s: k.start ? Math.round(t - k.start) : null, waited_s: k.waited || 0 }; }) };
    });
    return { lanes: lanes, waiting: waiting, owner: true, now: t };
  }
  function rank() {   /* the week goes from Sunday to Saturday; only tasks in a project count */
    var d = today(), sun = addDays(d, -weekday(d)), MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var live = {}; db.projects.forEach(function (p) { if (!p.gone) live[p.name] = 1; });
    function lab(x) { return MO[+x.slice(5, 7) - 1] + ' ' + +x.slice(8); }
    function one(from, to, cur) {
      var rows = E.people().map(function (p) {
        var r = { person: p.person, name: p.name, you: p.person === ME, rank: 0, done: 0, on_time: 0, overdue: 0, off_days: 0, top_last: false };
        mains().forEach(function (k) {
          if (k.owner !== p.person || !live[k.brand]) return;
          if (k.done_day && k.done_day >= from && k.done_day <= to) { r.done++; if (!k.day || k.done_day <= k.day) r.on_time++; else r.overdue++; }
          else if (cur && k.done_at == null && k.day && k.day < d) r.overdue++;
        });
        Object.keys(db.off).forEach(function (o) { if (o >= from && o <= to && db.off[o].indexOf(p.person) >= 0) r.off_days++; });
        return r;
      });
      rows.sort(function (a, b) { return b.done - a.done || a.overdue - b.overdue || (a.name < b.name ? -1 : 1); });
      var place = 0, prev = null; rows.forEach(function (r) { if (r.done) { if (r.done !== prev) { place++; prev = r.done; } r.rank = place; } });
      return { from: from, to: to, label: lab(from) + ' - ' + lab(to), rows: rows };
    }
    var a = one(sun, addDays(sun, 6), true), b = one(addDays(sun, -7), addDays(sun, -1), false);
    a.rows.forEach(function (r) { r.top_last = b.rows.some(function (q) { return q.person === r.person && q.rank === 1; }); });
    return { this: a, last: b };
  }
  function doneIn(from, to, ok) {
    return mains().filter(function (k) { return k.done_at != null && k.done_day >= from && k.done_day <= to && ok(k); }).sort(function (a, b) { return a.done_at - b.done_at; });
  }
  function personRange(who, from, to) {
    var t = today(), n = E.personDay(ME, who);
    if (from === t && to === t) { n.from = from; n.to = to; n.today = t; return n; }
    var list = doneIn(from, to, function (k) { return k.owner === who; }), seen = list.filter(function (k) { return k.brand || who === ME; });
    var out = { person: who, name: n.name, you: who === ME, from: from, to: to, today: t, done: list.length, private: { done: list.length - seen.length },
      done_list: seen.map(function (k) { return { id: k.id, title: k.title, project: k.brand, time: hhmm(k.done_at), day: k.done_day, ticked_by: null }; }),
      off: null, quiet: null, pending_list: null, pending_count: null, overdue: null, red_overdue: null, due: null };
    if (to === t) { ['off', 'quiet', 'pending_list', 'overdue', 'red_overdue'].forEach(function (k) { out[k] = n[k]; }); out.private.pending = n.private.pending; out.private.overdue = n.private.overdue; }
    return out;
  }
  function projectRange(name, from, to) {
    var t = today(), n = E.projectDay(ME, name);
    if (from === t && to === t) { n.from = from; n.to = to; n.today = t; return n; }
    var key = name === 'No project' ? '' : name, names = {}, g = {};
    E.people().forEach(function (p) { names[p.person] = p.name; });
    function grp(o) { var k = names[o] ? o : ''; return g[k] || (g[k] = { person: k || null, name: names[o] || 'No one', done: 0, private: { done: 0, pending: 0 }, done_list: [], pending_list: [] }); }
    var list = doneIn(from, to, function (k) { return (k.brand || '') === key; });
    list.forEach(function (k) { var q = grp(k.owner); q.done++; q.done_list.push({ id: k.id, title: k.title, time: hhmm(k.done_at), day: k.done_day }); });
    if (to === t) n.groups.forEach(function (q) { if (q.pending_list.length || q.private.pending) { var w = grp(q.person); w.pending_list = q.pending_list; w.private.pending = q.private.pending; } });
    return { name: name, key: key, from: from, to: to, today: t, done: list.length, private_done: 0, due: null, overdue: to === t ? n.overdue : null, quiet_day: n.quiet_day, pending_count: null,
      groups: Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return b.done - a.done; }) };
  }
  var QUOTES = [['Little by little, a little becomes a lot.', 'Tanzanian proverb'], ['A journey of a thousand miles begins with a single step.', 'Chinese proverb'], ['Fall seven times, stand up eight.', 'Japanese proverb'], ['Well begun is half done.', 'Greek proverb']];
  function photo(p, data) {
    if (!data) { delete db.x.photos[p]; return; }
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(data) || data.length > 200000) no('That photo cannot be used.');
    db.x.photos[p] = { data: data, at: now() };
  }
  function op(b) {
    var r = { id: b.id };
    if (b.op === 'photo_set') photo(ME, b.data);
    else if (b.op === 'photo_remove') photo(ME, null);
    else if (b.op === 'bot_photo_set') photo(String(b.person), b.data);
    else if (b.op === 'agent_back') db.x.agents.forEach(function (l) { l.tasks.forEach(function (k) { if (k.id === b.id) { k.status = 'doing'; k.note = 'Sent back: ' + String(b.reason || '').slice(0, 200); k.proof = null; k.check = null; } }); });
    else r = E.op(ME, b);
    r.state = state();
    return r;
  }
  function state() {
    var st = E.state(ME), ph = {};
    Object.keys(db.x.photos).forEach(function (p) { ph[p] = db.x.photos[p].at; });
    st.photos = ph; st.habits = true; st.sample = !!db.x.sample;
    return st;
  }

  var first = parse(read()), broken = !first && read();
  if (broken) { try { localStorage.setItem(KEY + '.broken', broken); } catch (e) { /* no room for a copy */ } }
  db = first || fresh();
  E = X.create(db);
  if (first) last = read(); else { try { startSample(); } catch (e) { console.error(e); } }   /* a browser that cannot save still shows the app */
  window.TasksData = {
    startEmpty: startEmpty, startSample: startSample,
    state: function () { return run(state); },
    op: function (b) { return run(function () { return op(b); }); },
    board: function (days, project) { return run(function () { var b = E.board(ME, days, project == null ? undefined : project); b.rank = rank(); return b; }); },
    projectsBoard: function (days) { return run(function () { return E.projectsBoard(ME, days); }); },
    window: function (from, to, view, project) { return run(function () { return E.window(ME, from, to, view, project == null ? undefined : project); }); },
    doneList: function (from, to, project, offset) { return run(function () { return E.doneList(ME, from, to, project == null ? null : project, offset || 0); }); },
    personRange: function (who, from, to) { return run(function () { return personRange(who, from, to); }); },
    projectRange: function (name, from, to) { return run(function () { return projectRange(name, from, to); }); },
    blank: function () { return run(function () { return E.blank(ME); }); },
    blankSave: function (b) { return run(function () { return E.blankSave(ME, b); }); },
    habits: function () { return run(habitsPage); },
    habitsPost: function (b) { return run(function () { return habitsPost(b); }); },
    activity: function (from, to) { return run(function () { return activity(from, to); }); },
    ping: function (b) { return run(function () { return ping(b); }); },
    agents: function () { return run(agents); },
    photos: function () { return run(function () { var o = {}; Object.keys(db.x.photos).forEach(function (p) { o[p] = db.x.photos[p].data; }); return { photos: o }; }); },
    quote: function () { return run(function () { var q = QUOTES[db.x.quote++ % QUOTES.length]; return { quote: { text: q[0], author: q[1] } }; }); }
  };
})();
