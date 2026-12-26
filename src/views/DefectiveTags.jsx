import { PageHeader } from '../components/ui';

// The tag generator is a separate page in public/defective-tags. The sandbox lets it run and download files, but keeps
// it away from this website's sign-in and saved data, because it loads its Excel and PDF tools from other websites.
export default function DefectiveTags() {
  return (
    <div className="tags-page">
      <PageHeader title="Defective tags" description="Upload the RMR Excel sheet and download the tags as a PDF" />
      <iframe src="/defective-tags/index.html" title="Defective Tag Generator" sandbox="allow-scripts allow-downloads" />
    </div>
  );
}
