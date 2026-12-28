/* Runs first: the light or dark theme you picked, before anything is drawn. */
try {
  var t = localStorage.getItem('tasksapp.theme.last');
  if (t === 'light' || t === 'dark') {
    document.documentElement.setAttribute('data-theme', t);
    document.getElementById('tc').setAttribute('content', t === 'dark' ? '#111113' : '#f1f1f2');
  }
} catch (e) { /* no saved theme */ }
