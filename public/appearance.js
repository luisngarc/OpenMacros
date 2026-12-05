try {
  const theme = localStorage.getItem('om.theme') || 'light';
  document.documentElement.dataset.skin=theme;
  document.documentElement.dataset.theme = theme === 'phosphor' ? 'dark' : theme === 'coral' ? 'light' : theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
  document.querySelector('meta[name="theme-color"]').content = theme==='phosphor'?'#102019':theme==='coral'?'#f5e5d9':document.documentElement.dataset.theme === 'dark' ? '#141414' : '#ece8df';
  document.documentElement.lang = localStorage.getItem('om.locale') || (navigator.language.startsWith('es') ? 'es' : 'en');
} catch { /* The default appearance also works with browser storage disabled. */ }
