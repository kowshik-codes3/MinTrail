import type { IconName } from './Icon';
import Icon from './Icon';
import IconButton from './IconButton';

const tones = {
  info: { style: 'bg-blue', icon: 'info' },
  warning: { style: 'bg-yellow', icon: 'alert' },
  success: { style: 'bg-lime', icon: 'check' },
  danger: { style: 'bg-pink', icon: 'alert' },
} satisfies Record<string, { style: string; icon: IconName }>;

type NoticeProps = { tone: keyof typeof tones; title: string; message: string; onDismiss?: () => void };

export default function Notice({ tone, title, message, onDismiss }: NoticeProps) {
  return <div className={`motion-toast flex items-start gap-3 rounded-field border border-rule p-3 ${tones[tone].style}`}>
    <Icon name={tones[tone].icon} className="mt-0.5 size-5" />
    <div className="min-w-0 flex-1"><p className="text-sm font-extrabold">{title}</p><p className="mt-1 text-sm">{message}</p></div>
    {onDismiss && <IconButton icon="close" label={`Dismiss ${title}`} onClick={onDismiss} />}
  </div>;
}
