import { useId, useRef, useState } from 'react';
import Button from '../ui/Button';
import Icon from '../ui/Icon';
import UploadState, { type UploadStatus } from './UploadState';

type FileUploadProps = { label: string };

export default function FileUpload({ label }: FileUploadProps) {
  const [status, setStatus] = useState<UploadStatus | { kind: 'idle' }>({ kind: 'idle' });
  const [dragging, setDragging] = useState(false);
  const reader = useRef<FileReader | null>(null);
  const id = useId();

  function read(file: File) {
    if (reader.current?.readyState === FileReader.LOADING) reader.current.abort();
    if (!/\.(csv|xls|xlsx|pdf)$/i.test(file.name) || !file.size || file.size > 10 * 1024 * 1024) {
      setStatus({ kind: 'failure', file: file.name, message: 'Choose a non-empty CSV, Excel or PDF file under 10 MB.' });
      return;
    }
    const current = new FileReader();
    reader.current = current;
    setStatus({ kind: 'progress', file: file.name, percent: 0 });
    current.onprogress = event => setStatus({ kind: 'progress', file: file.name, percent: event.lengthComputable ? Math.round(event.loaded / event.total * 100) : 0 });
    current.onload = () => { setStatus({ kind: 'success', file: file.name, message: 'File read locally. Nothing was uploaded or imported.' }); reader.current = null; };
    current.onerror = () => { setStatus({ kind: 'failure', file: file.name, message: 'This file could not be read. Choose another file.' }); reader.current = null; };
    current.readAsArrayBuffer(file);
  }

  return <div className="grid gap-4">
    <div onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => {
      event.preventDefault(); setDragging(false);
      const file = event.dataTransfer.files[0]; if (file) read(file);
    }} className={`grid justify-items-center gap-3 rounded-panel border border-dashed border-control p-6 text-center ${dragging ? 'bg-lilac' : 'bg-canvas'}`}>
      <span className="grid size-12 place-items-center rounded-field bg-lilac text-primary"><Icon name="upload" className="size-6" /></span>
      <p className="font-semibold">{label}</p>
      <p className="text-sm text-muted">CSV, XLS, XLSX or PDF · up to 10 MB</p>
      <Button icon="plus" onClick={() => document.getElementById(id)?.click()}>Choose file</Button>
      <input id={id} type="file" accept=".csv,.xls,.xlsx,.pdf" hidden onChange={event => {
        const file = event.target.files?.[0]; if (file) read(file); event.target.value = '';
      }} />
    </div>
    <div role="status" className="grid gap-2">
      {status.kind === 'idle' ? <p className="text-sm text-muted">No file selected. Files stay in this browser.</p> : <UploadState status={status} />}
    </div>
  </div>;
}
