import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Icon, Notice } from '../components/ui';
import { APP_NAME, SIGN_IN_TAGLINE } from '../brand';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../hooks/usePreferences';

export default function SignInPage() {
  const navigate = useNavigate();
  const { user, loading, error, signInWithGoogle, clearError } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  usePreferences();

  useEffect(() => {
    if (!loading && user) {
      navigate('/dashboard', { replace: true });
    }
  }, [loading, user, navigate]);

  async function handleGoogleSignIn() {
    setSigningIn(true);
    try {
      const ok = await signInWithGoogle();
      if (ok) navigate('/dashboard', { replace: true });
    } finally {
      setSigningIn(false);
    }
  }

  return <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-8 text-ink">
    <section aria-labelledby="signin-title" className="motion-enter grid w-full max-w-sm gap-6 rounded-panel border border-rule bg-paper p-6 shadow-panel sm:p-8">
      <div className="grid justify-items-center gap-3 text-center">
        <span className="grid size-12 place-items-center rounded-field bg-primary text-on-primary">
          <Icon name="wallet" className="size-6" />
        </span>
        <div>
          <h1 id="signin-title" className="text-2xl font-extrabold tracking-tight">{APP_NAME}</h1>
          <p className="mt-2 text-sm text-muted">{SIGN_IN_TAGLINE}</p>
        </div>
      </div>

      {error && <Notice tone="danger" title="Sign-in failed" message={error} onDismiss={clearError} />}

      <Button variant="google" size="large" className="w-full" loading={loading || signingIn} onClick={() => void handleGoogleSignIn()}>
        {loading ? 'Checking session…' : signingIn ? 'Signing in…' : 'Continue with Google'}
      </Button>

      <p className="text-center text-xs text-muted">
        Sign in with your Google account to continue.{' '}
        <Link to="/privacy" className="font-semibold text-primary underline underline-offset-4">Privacy &amp; data</Link>
      </p>
    </section>
  </main>;
}
