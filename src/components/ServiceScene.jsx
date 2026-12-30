import { useEffect, useRef, useState } from 'react';
import picture from '../assets/service.svg';
import { LOOP, START, STILL } from '../lib/technicians';

const FRAME = 1000 / 30; // 30 pictures a second look smooth and spare the phone's battery

// The technicians on the Home banner, in 3D. Decoration only, so screen readers skip it.
// The 3D part is loaded after the page, and a browser that cannot show 3D gets the old picture.
export default function ServiceScene() {
  const holder = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (failed) return undefined;
    const box = holder.current;
    const canvas = document.createElement('canvas'); // a new one each time, because a closed 3D canvas cannot be used again
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let scene, frame, start, closed = false, visible = true, last = 0, now = still ? STILL : START;
    const tick = time => {
      frame = requestAnimationFrame(tick);
      start ??= time - START * 1000;
      if (!visible || time - last < FRAME - 4) return;
      last = time;
      now = ((time - start) / 1000) % LOOP;
      scene.draw(now);
    };
    const watcher = new IntersectionObserver(entries => { visible = entries.at(-1).isIntersecting; });
    const sizes = new ResizeObserver(() => { scene.resize(); scene.draw(now); });
    const lost = () => setFailed(true);

    box.append(canvas);
    import('../lib/scene3d').then(({ createScene }) => (closed ? null : createScene(canvas))).then(made => {
      if (!made) return;
      if (closed) { made.dispose(); return; }
      scene = made;
      canvas.addEventListener('webglcontextlost', lost);
      watcher.observe(box);
      sizes.observe(box);
      scene.draw(now);
      if (!still) frame = requestAnimationFrame(tick);
    }).catch(error => {
      console.warn('The 3D picture could not be shown:', error);
      if (!closed) setFailed(true);
    });

    return () => {
      closed = true;
      cancelAnimationFrame(frame);
      watcher.disconnect();
      sizes.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      scene?.dispose();
      canvas.remove();
    };
  }, [failed]);

  return <div ref={holder} className="service-scene" aria-hidden="true">{failed && <img src={picture} alt="" />}</div>;
}
