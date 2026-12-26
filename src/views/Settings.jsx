import GstStatus from '../components/GstStatus';
import { Field, PageHeader } from '../components/ui';
import { gstinProblem } from '../lib/gst';

export default function Settings({ doc, onChange, notify }) {
  const bind = field => ({ value: doc[field] ?? '', onChange: e => onChange({ [field]: e.target.value }) });
  return (
    <div className="narrow">
      <PageHeader title="Settings" description="Printed on the current draft and every new invoice. Changes are kept as you type." />
      <GstStatus gstin={doc.fromGstn || ''} valid={Boolean(doc.fromGstn) && !gstinProblem(doc.fromGstn)} notify={notify} />
      <section className="card">
        <h2>Business details</h2>
        <div className="fields">
          <Field label="Your GSTIN" className="wide" {...bind('fromGstn')} warning={gstinProblem(doc.fromGstn)} onChange={e => onChange({ fromGstn: e.target.value.toUpperCase() })} />
          <Field label="Phone numbers" {...bind('fromPhone')} />
          <Field label="Email" type="email" {...bind('fromEmail')} />
        </div>
      </section>
      <section className="card">
        <h2>Bank details</h2>
        <div className="fields">
          <Field label="Account holder name" className="wide" {...bind('bankHolder')} />
          <Field label="Account number" inputMode="numeric" {...bind('acNo')} />
          <Field label="IFSC code" {...bind('ifsc')} />
        </div>
      </section>
    </div>
  );
}
