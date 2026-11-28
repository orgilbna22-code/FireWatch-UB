try {
  if (localStorage.getItem('firewatch_theme') === 'dark') {
    document.documentElement.classList.add('dark');
  }
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', document.documentElement.classList.contains('dark') ? '#070B16' : '#F3F5F9');
} catch (e) {}
