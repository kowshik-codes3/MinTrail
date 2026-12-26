import { useNavigate } from 'react-router-dom';
import { FeedbackState } from '../components/ui';

export default function DashboardPage() {
  const navigate = useNavigate();

  return <section className="grid gap-6">
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Dashboard</h1>
      <p className="mt-1 text-sm text-muted">Overview of your salary, spending and goals.</p>
    </div>

    <div className="motion-enter rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
      <FeedbackState
        variant="empty"
        title="No dashboard summaries yet"
        description="Start by viewing or adding your transactions."
        action={{ label: 'Go to transactions', onClick: () => navigate('/transactions') }}
      />
    </div>
  </section>;
}
