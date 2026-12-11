import { useState } from 'react';
import { fetchPrivateAsset } from '../lib/api';

export function PrivateDownload({ reference, children, className }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function download() {
    setError('');
    setBusy(true);
    try {
      const url = await fetchPrivateAsset(reference);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.rel = 'noreferrer';
      anchor.download = 'Jobify-file';
      anchor.click();
      if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return <><button type="button" className={className} disabled={busy} onClick={download}>{children}</button>
    {error && <span role="alert">{error}</span>}</>;
}
