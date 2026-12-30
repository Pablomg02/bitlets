/** The menu of chapters is always open on wide screens and folds on narrow ones. Without this script it is simply open. */
const menu = document.querySelector<HTMLDetailsElement>('.side')!, narrow = matchMedia('(max-width:900px)'), fit = () => { menu.open = !narrow.matches; };
fit(); narrow.addEventListener('change', fit);
menu.querySelector('summary')!.addEventListener('click', (e) => { if (!narrow.matches) e.preventDefault(); });

export {};
