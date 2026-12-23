// Keep the docs sidebar in step with the native disclosure and preserve links into older releases.
(() => {
  const root = document.querySelector('.dx-releases');
  for (const history of root.querySelectorAll('.dx-history')) {
    const older = [...document.querySelectorAll('#dxToc a')].filter(a =>
      history.contains(document.getElementById(a.hash.slice(1))));
    const sync = () => { for (const link of older) link.parentElement.hidden = !history.open; };
    history.addEventListener('toggle', sync);
    sync();
  }

  function reveal() {
    const target = document.getElementById(location.hash.slice(1));
    if (!target || !root.contains(target)) return;
    const history = target.closest('.dx-history');
    if (history) history.open = true;
    const release = target.closest('.dx-release');
    if (release) release.querySelector('details').open = true;
    target.scrollIntoView();
  }
  window.addEventListener('hashchange', reveal);
  reveal();
})();
