import { useEffect, useState } from 'react';

// The messages on the Home banner, shown one after another. Change, add or remove lines here.
const MESSAGES = [
  ['This month at a glance', 'AC and water purifier sales, GST and documents'],
  ['Cool homes, happy customers', 'Every good service brings the next call'],
  ['Pure water, pure trust', 'Do it right the first time, every time'],
  ['Small steps, big growth', 'One more invoice today, a stronger month ahead'],
  ['Great teams build great days', 'Start on time, finish with a smile'],
];
const SECONDS = 5;

export default function HeroText() {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = setInterval(() => setShown(n => (n + 1) % MESSAGES.length), SECONDS * 1000);
    return () => clearInterval(timer);
  }, []);

  // Screen readers get one steady title instead of the changing ones.
  return (
    <>
      <h1 className="sr-only">Home</h1>
      <div className="hero-text" aria-hidden="true">
        {MESSAGES.map(([title, detail], i) => (
          <div key={title} className={i === shown ? 'is-shown' : undefined}><p className="hero-title">{title}</p><p>{detail}</p></div>
        ))}
      </div>
    </>
  );
}
