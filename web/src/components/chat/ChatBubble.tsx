import Icon from '../ui/Icon';

type ChatBubbleProps = { role: 'user' | 'assistant'; children: string; typing?: boolean };

export default function ChatBubble({ role, children, typing }: ChatBubbleProps) {
  const user = role === 'user';
  return <div className={`grid max-w-full gap-1 ${user ? 'justify-items-end' : 'justify-items-start'}`}>
    <span className="inline-flex items-center gap-1 text-sm font-semibold text-muted">{!user && <Icon name="chat" />}{user ? 'You' : 'Assistant · Demo'}</span>
    <p className={`w-fit max-w-full rounded-panel border border-rule px-3 py-2 text-sm break-words ${user ? 'bg-lilac' : 'bg-soft'}`}>
      {typing && <span aria-hidden="true" className="me-2 inline-block animate-pulse">•••</span>}{children}
    </p>
  </div>;
}
