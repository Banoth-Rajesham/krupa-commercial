// Chrome remembers a zoom level for each profile, so the same laptop can show the site at 80% in one
// Google account and 100% in another. On scaled laptop screens this evens out zoom levels from 80% to
// 100%. Zooming in further still makes everything bigger. Phones and ordinary monitors are not changed.
const SMALLEST = 0.8;
const FULL_WIDTH = 1600;
const FULL_DENSITY = 1.2;

export function keepSize() {
  const mouse = window.matchMedia('(hover: hover) and (pointer: fine)');
  const update = () => {
    const width = window.innerWidth;
    const size = mouse.matches && width > 1140
      ? Math.min(1, Math.max(SMALLEST, width / FULL_WIDTH, FULL_DENSITY / window.devicePixelRatio))
      : 1;
    document.documentElement.style.setProperty('--ui', size.toFixed(4));
  };
  update();
  window.addEventListener('resize', update);
}
