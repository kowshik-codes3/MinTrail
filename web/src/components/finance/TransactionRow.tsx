import Icon, { type IconName } from '../ui/Icon';
import Money from './Money';

type TransactionRowProps = { title: string; detail: string; amount: number; icon: IconName; hidden?: boolean };

export default function TransactionRow({ title, detail, amount, icon, hidden }: TransactionRowProps) {
  return <div className="flex flex-wrap items-center gap-3 rounded-field border border-rule bg-canvas p-3">
    <span className={`grid size-10 shrink-0 place-items-center rounded-field border border-ink ${amount >= 0 ? 'bg-lime' : 'bg-pink'}`}><Icon name={icon} className="size-5" /></span>
    <div className="min-w-0 flex-1">
      <p className="text-sm font-extrabold">{title}</p>
      <p className="mt-0.5 text-sm text-muted">{detail}</p>
    </div>
    <Money value={amount} signed hidden={hidden} className={`text-sm ${amount > 0 ? 'text-gain' : 'text-ink'}`} />
  </div>;
}
