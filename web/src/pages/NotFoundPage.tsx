import { Link } from 'react-router-dom';
import { Icon } from '../components/ui';

export default function NotFoundPage() {
  return <section className="mx-auto grid max-w-md justify-items-start gap-4 rounded-panel border border-rule bg-paper p-6 shadow-panel">
    <span className="grid size-11 place-items-center rounded-field bg-pink text-danger">
      <Icon name="alert" className="size-5" />
    </span>
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Page not found</h1>
      <p className="mt-2 text-sm text-muted">The page you are looking for does not exist.</p>
    </div>
    <Link to="/dashboard" className="inline-flex min-h-11 items-center gap-2 rounded-field border border-transparent bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover">
      Back to dashboard
    </Link>
  </section>;
}
