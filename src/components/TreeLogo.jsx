import { useEffect, useRef } from 'react';
import { BUSINESS } from '../business';
import trunk from '../assets/logo-trunk.webp';
import { LEAVES } from './logoLeaves';

const SECONDS = 18; // same as the leaf animation in index.css
const FRAME = 80;

// The logo with living leaves: each one changes colour, falls and grows back in its own time.
// "full" includes the name written under the tree; without it the logo is decoration beside the name.
export default function TreeLogo({ full = false }) {
  const svg = useRef(null);

  // The small tree is on screen all day, so it moves 12 times a second instead of 60 to spare the computer.
  useEffect(() => {
    if (full) return;
    const leaves = svg.current.getAnimations({ subtree: true });
    leaves.forEach(leaf => leaf.pause());
    const timer = setInterval(() => {
      if (!document.hidden) leaves.forEach(leaf => { leaf.currentTime += FRAME; });
    }, FRAME);
    return () => clearInterval(timer);
  }, [full]);

  const label = full ? { role: 'img', 'aria-label': BUSINESS.displayName } : { 'aria-hidden': true };
  return (
    <svg ref={svg} className="tree-logo" viewBox={`0 0 308 ${full ? 280 : 203}`} {...label}>
      <image href={trunk} width="308" height="280" />
      {LEAVES.map(([shape, ground], i) => (
        <path key={i} d={shape} style={{
          '--ground': `${ground}px`,
          '--drift': `${(i * 37) % 41 - 20}px`,
          // Golden-ratio steps spread the start times evenly, so leaves never fall all together.
          animationDelay: `${(-SECONDS * ((i * 0.618034) % 1)).toFixed(2)}s`,
        }} />
      ))}
    </svg>
  );
}
