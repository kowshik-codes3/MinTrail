import { useRef, useState } from 'react';
import Button from '../ui/Button';
import Icon from '../ui/Icon';
import UploadState, { type UploadStatus } from './UploadState';

type FileUploadProps = {
  label: string;
  onFileSelect?: (file: File) => void;
  disabled?: boolean;
  accept?: string;
  helperText?: string;
  unsupportedExtensions?: readonly string[];
};

export default function FileUpload({
  label,
  onFileSelect,
  disabled,
  accept = '.csv,.xls,.xlsx,.pdf',
  helperText = 'CSV, XLS, XLSX or PDF · up to 10 MB',
  unsupportedExtensions,
}: FileUploadProps) {
  const [status, setStatus] = useState<UploadStatus | { kind: 'idle' }>({ kind: 'idle' });
  const [dragging, setDragging] = useState(false);
  const reader = useRef<FileReader | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastFile = useRef<File | null>(null);

  function reset() {
    if (reader.current?.readyState === FileReader.LOADING) reader.current.abort();
    reader.current = null;
    lastFile.current = null;
    setStatus({ kind: 'idle' });
    if (inputRef.current) inputRef.current.value = '';
  }

  function read(file: File) {
    lastFile.current = file;
    if (reader.current?.readyState === FileReader.LOADING) reader.current.abort();
    const lowerName = file.name.toLowerCase();
    if (unsupportedExtensions?.some(ext => lowerName.endsWith(ext))) {
      const matched = unsupportedExtensions.find(ext => lowerName.endsWith(ext)) ?? '';
      setStatus({ kind: 'failure', file: file.name, message: `${matched.replace('.', '').toUpperCase()} files are not supported yet. Please upload a CSV or XLSX file.` });
      return;
    }
    if (!/\.(csv|xls|xlsx|pdf)$/i.test(file.name) || !file.size || file.size > 10 * 1024 * 1024) {
      setStatus({ kind: 'failure', file: file.name, message: 'Choose a non-empty CSV, Excel or PDF file under 10 MB.' });
      return;
    }
    const current = new FileReader();
    reader.current = current;
    setStatus({ kind: 'progress', file: file.name, percent: 0 });
    current.onprogress = event => setStatus({ kind: 'progress', file: file.name, percent: event.lengthComputable ? Math.round(event.loaded / event.total * 100) : 0 });
    current.onload = () => {
      setStatus({ kind: 'success', file: file.name, message: 'File read locally. Nothing was uploaded or imported.' });
      reader.current = null;
      onFileSelect?.(file);
    };
    current.onerror = () => { setStatus({ kind: 'failure', file: file.name, message: 'This file could not be read. Choose another file.' }); reader.current = null; };
    current.readAsArrayBuffer(file);
  }

  return <div className="grid gap-4">
    <div onDragOver={event => { if (disabled) return; event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => {
      event.preventDefault(); setDragging(false);
      if (disabled) return;
      const file = event.dataTransfer.files[0]; if (file) read(file);
    }} className={`grid justify-items-center gap-3 rounded-panel border border-dashed p-6 text-center ${disabled ? 'border-rule bg-soft text-muted' : dragging ? 'border-control bg-lilac' : 'border-control bg-canvas'}`}>
      <span className={`grid size-12 place-items-center rounded-field ${disabled ? 'bg-rule text-muted' : 'bg-lilac text-primary'}`}><Icon name="upload" className="size-6" /></span>
      <p className="font-semibold">{label}</p>
      <p className="text-sm text-muted">{helperText}</p>
      <Button icon="plus" disabled={disabled} onClick={() => inputRef.current?.click()}>Choose file</Button>
      <input ref={inputRef} type="file" disabled={disabled} accept={accept} hidden onChange={event => {
        const file = event.target.files?.[0]; if (file) read(file); event.target.value = '';
      }} />
    </div>
    <div role="status" className="grid gap-2">
      {status.kind === 'idle' ? <p className="text-sm text-muted">No file selected. Files stay in this browser.</p> : <>
        <UploadState status={status} />
        <div className="flex flex-wrap gap-2">
          {status.kind === 'failure' && lastFile.current && <Button size="small" disabled={disabled} onClick={() => { if (lastFile.current) read(lastFile.current); }}>Retry</Button>}
          <Button size="small" variant="ghost" disabled={disabled} onClick={reset}>Reset</Button>
        </div>
      </>}
    </div>
  </div>;
}
