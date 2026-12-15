// "Generate shift report" — asks the server for the AI shift report (works with
// or without a language model key) and opens it in the Document Studio, so it
// downloads as PDF / Excel like every other page.
import React, { useState } from 'react';
import { FileText } from 'lucide-react';
import { post } from '../lib/api';
import { useStudio } from '../lib/studio';
import { useToast } from '../lib/toast';
import { shiftReportSpec } from '../lib/doc';

export default function ShiftReportButton({ plant }) {
  const studio = useStudio();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { studio.open(shiftReportSpec(await post('/sia/shift-report', { plant: plant || undefined }))); } catch (e) { toast('danger', 'Could not build the shift report', e.message); }
    setBusy(false);
  };
  return <button type="button" className="app-ai-btn btn-md" onClick={run} disabled={busy} aria-busy={busy}><FileText size={14} /> {busy ? 'Building report…' : 'Generate shift report'}</button>;
}
