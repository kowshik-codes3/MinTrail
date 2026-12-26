import Icon from '../ui/Icon';

export type UploadStatus = { kind: 'progress'; file: string; percent: number } | { kind: 'success' | 'failure'; file: string; message: string };

export default function UploadState({ status }: { status: UploadStatus }) {
  return <div className="grid gap-2 rounded-field border border-rule bg-canvas p-3">
    <p className="flex items-center gap-2 text-sm font-semibold">
      <Icon name={status.kind === 'failure' ? 'alert' : status.kind === 'success' ? 'check' : 'clock'} />
      <span className="min-w-0 break-words">{status.kind === 'progress' ? 'In progress' : status.kind === 'success' ? 'Success' : 'Failed'} · {status.file}</span>
    </p>
    {status.kind === 'progress' ? <progress aria-label={`Reading ${status.file}`} className="h-2 w-full accent-primary" value={status.percent} max={100} /> : <p className="text-sm text-muted">{status.message}</p>}
  </div>;
}
