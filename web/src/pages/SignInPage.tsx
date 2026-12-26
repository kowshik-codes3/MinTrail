import { useNavigate } from 'react-router-dom';
import { Button, Icon } from '../components/ui';
import { APP_NAME, SIGN_IN_TAGLINE } from '../brand';
import { usePreferences } from '../hooks/usePreferences';

export default function SignInPage() {
  const navigate = useNavigate();
  usePreferences();

  function handleGoogleSignIn() {
    // TODO: Replace with Firebase Google Auth sign-in before navigating to /dashboard.
    navigate('/dashboard');
  }

  return <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-8 text-ink">
    <section aria-labelledby="signin-title" className="grid w-full max-w-sm gap-6 rounded-panel border border-rule bg-paper p-6 shadow-panel sm:p-8">
      <div className="grid justify-items-center gap-3 text-center">
        <span className="grid size-12 place-items-center rounded-field bg-primary text-on-primary">
          <Icon name="wallet" className="size-6" />
        </span>
        <div>
          <h1 id="signin-title" className="text-2xl font-extrabold tracking-tight">{APP_NAME}</h1>
          <p className="mt-2 text-sm text-muted">{SIGN_IN_TAGLINE}</p>
        </div>
      </div>

      <Button variant="google" size="large" className="w-full" onClick={handleGoogleSignIn}>
        Continue with Google
      </Button>

      <p className="text-center text-xs text-muted">
        Demo preview · No account is connected yet.
      </p>
    </section>
  </main>;
}
