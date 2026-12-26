import { APP_NAME, SIGN_IN_TAGLINE } from '../brand';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';

type SignInPreviewProps = { open: boolean; onClose: () => void };

export default function SignInPreview({ open, onClose }: SignInPreviewProps) {
  return <Modal open={open} onClose={onClose} title={`Sign in to ${APP_NAME}`} description={SIGN_IN_TAGLINE}>
    <div className="mt-6 grid gap-3">
      <Button variant="google" disabled>Continue with Google</Button>
      <p className="text-sm text-muted">Sign-in preview only. No account is connected.</p>
    </div>
  </Modal>;
}
