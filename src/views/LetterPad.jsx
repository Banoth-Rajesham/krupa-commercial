import { FileText, Printer } from 'lucide-react';
import { Button, PageHeader } from '../components/ui';
import blankPicture from '../assets/letter-pad.webp';
import balancePicture from '../assets/balance-letter.webp';

// The files are in public/letter-pad. They hold only the letterhead and empty places, never a filled-in letter,
// because files in public can be opened without signing in.
const FOLDER = '/letter-pad/';
const LETTERS = [
  { name: 'Blank letter pad', detail: 'Write any letter on it in Word, or print it and write by hand.', picture: blankPicture, word: 'Letter-pad.docx', pdf: 'Letter-pad.pdf' },
  { name: 'Blue Star balance letter', detail: 'Balance Confirmation / No Due Certificate. Fill in the dates and the pending work orders.', picture: balancePicture, word: 'Blue-Star-balance-letter.docx' },
];

export default function LetterPad() {
  return (
    <>
      <PageHeader title="Letter pad" description="Your letterhead, ready to write on or print" />
      <div className="letters">
        {LETTERS.map(({ name, detail, picture, word, pdf }) => (
          <section className="card letter" key={word}>
            <img src={picture} alt={`${name}, first page`} width="560" height="792" />
            <div>
              <h2>{name}</h2>
              <p className="muted">{detail}</p>
              <Button variant="primary" icon={FileText} href={FOLDER + word} download={word}>Download Word file</Button>
              {pdf && <Button icon={Printer} href={FOLDER + pdf} target="_blank" rel="noopener">Open PDF to print</Button>}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
