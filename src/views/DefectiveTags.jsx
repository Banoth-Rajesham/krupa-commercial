import { useEffect, useState } from 'react';
import { Button, Empty, PageHeader } from '../components/ui';

const FOLDER = '/defective-tags/';

async function readTool() {
  const [page, style, code] = await Promise.all(['index.html', 'style.css', 'app.js'].map(async name => {
    const response = await fetch(FOLDER + name);
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    return response.text();
  }));
  const html = new DOMParser().parseFromString(page, 'text/html');
  const put = (selector, tag, text) => {
    const old = html.querySelector(selector);
    if (!old) throw new Error(`${selector} is missing in index.html`);
    const element = html.createElement(tag);
    element.textContent = text;
    old.replaceWith(element);
  };
  put('link[href^="style.css"]', 'style', style);
  put('script[src^="app.js"]', 'script', code);
  return `<!DOCTYPE html>${html.documentElement.outerHTML}`;
}

// The tag generator is a separate page in public/defective-tags. The sandbox lets it run and download files, but keeps
// it away from this website's sign-in and saved data, because it loads its Excel and PDF tools from other websites.
// A sandboxed page has no sign-in of its own, so on a protected address it could not load its own files. This page
// therefore reads the three files and hands them over as one.
export default function DefectiveTags() {
  const [tool, setTool] = useState({ html: '', failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let open = true;
    readTool()
      .then(html => open && setTool({ html, failed: false }))
      .catch(error => { console.error('Tag generator:', error); if (open) setTool({ html: '', failed: true }); });
    return () => { open = false; };
  }, [attempt]);

  return (
    <div className="tags-page">
      <PageHeader title="Defective tags" description="Upload the RMR Excel sheet and download the tags as a PDF" />
      {tool.html
        ? <iframe srcDoc={tool.html} title="Defective Tag Generator" sandbox="allow-scripts allow-downloads" />
        : <section className="card">
            <Empty title={tool.failed ? 'The tag generator could not be opened' : 'Opening the tag generator…'}>
              {tool.failed && <Button onClick={() => { setTool({ html: '', failed: false }); setAttempt(attempt + 1); }}>Try again</Button>}
            </Empty>
          </section>}
    </div>
  );
}
