import { BadgeCheck, ClipboardCheck, ShieldCheck, Wrench } from 'lucide-react';
import showroom from '../assets/team/showroom.webp';
import thumbs from '../assets/team/thumbs.webp';
import crew from '../assets/team/crew.webp';
import store from '../assets/team/store.webp';
import team from '../assets/team/team.webp';
import office from '../assets/team/office.webp';

const PROMISES = [
  [BadgeCheck, 'Quality', 'Careful, neat work on every job.'],
  [ClipboardCheck, 'Standard', 'A clear written price, with GST shown.'],
  [Wrench, 'Service', 'Installation, service and support for ACs and purifiers.'],
  [ShieldCheck, 'Safety', 'Care for your family, your home and our team.'],
];

// Width and height keep the place free while a photo loads, so the page does not jump.
const PHOTOS = [
  [showroom, 'Our team in an AC showroom with a Blue Star Service banner', 323, 308, true],
  [thumbs, 'Our team giving a thumbs up', 249, 347],
  [crew, 'Our team in uniform', 360, 240],
  [store, 'Our team at a Blue Star store', 243, 204],
  [team, 'Our team with a Blue Star banner', 468, 267],
  [office, 'Our team working in the office', 417, 180, true],
];

// Tells the customer who we are, under their quotation.
export default function AboutUs() {
  return (
    <section className="card about-us">
      <div>
        <h2>Who we are</h2>
        <p>A trusted service partner supporting Blue Star customers with installation, service, and support across purifier and AC categories.</p>
      </div>
      <ul className="promises">
        {PROMISES.map(([icon, title, text]) => {
          const Icon = icon;
          return <li key={title}><Icon size={28} aria-hidden="true" /><h3>{title}</h3><p>{text}</p></li>;
        })}
      </ul>
      <div className="team-photos">
        {PHOTOS.map(([src, alt, width, height, wide]) => <img key={src} src={src} alt={alt} width={width} height={height} loading="lazy" className={wide ? 'is-wide' : undefined} />)}
      </div>
    </section>
  );
}
