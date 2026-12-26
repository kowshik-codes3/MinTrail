import { FeedbackState } from '../components/ui';

export default function UploadPage() {
  return <section className="grid gap-6">
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Upload</h1>
      <p className="mt-1 text-sm text-muted">Import bank statements in CSV, Excel or PDF format.</p>
    </div>

    <div className="motion-enter rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
      <FeedbackState
        variant="empty"
        title="Statement import is coming soon"
        description="You will be able to upload CSV, XLS, XLSX and PDF statements up to 10 MB once the backend is ready."
      />
    </div>
  </section>;
}
