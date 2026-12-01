import React, { useState } from 'react';
import { useSignIn } from '@clerk/react/legacy';
import { useAuth } from '../context/AuthContext.jsx';
import { AuthShell } from '../components/AuthShell.jsx';
import { Mail, Lock, AlertCircle, KeyRound, Eye, EyeOff } from 'lucide-react';

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.27v3.11A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.27V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4.01-3.11Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.11c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function ClerkLoginContent({ onNavigate }) {
  const { isLoaded, signIn, setActive } = useSignIn();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [needsEmailCode, setNeedsEmailCode] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    if (!isLoaded || !signIn) return;
    setError('');
    setOauthLoading(true);
    try {
      await signIn.authenticateWithRedirect({
        strategy: 'oauth_google',
        redirectUrl: '/sso-callback',
        redirectUrlComplete: '/',
      });
    } catch (err) {
      setError(err?.errors?.[0]?.longMessage || err?.message || 'Could not start Google sign in');
      setOauthLoading(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    if (!isLoaded || !signIn) return;
    setError('');
    setLoading(true);

    try {
      const attempt = await signIn.create({
        identifier: email.trim(),
      });

      if (attempt.status === 'complete') {
        await setActive({ session: attempt.createdSessionId });
        return;
      }

      const emailFactor = attempt.supportedFirstFactors?.find((f) => f.strategy === 'email_code');
      if (!emailFactor) {
        setError('Email OTP sign-in is not enabled for this account. Please continue with Google.');
        return;
      }

      await signIn.prepareFirstFactor({
        strategy: 'email_code',
        emailAddressId: emailFactor.emailAddressId,
      });
      setNeedsEmailCode(true);
    } catch (err) {
      setError(
        err?.errors?.[0]?.longMessage ||
          err?.errors?.[0]?.message ||
          'Could not send verification code. Please check your email.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e) => {
    e.preventDefault();
    if (!isLoaded || !signIn) return;
    setError('');
    setLoading(true);
    try {
      const attempt = await signIn.attemptFirstFactor({
        strategy: 'email_code',
        code: code.trim(),
      });
      if (attempt.status === 'complete') {
        await setActive({ session: attempt.createdSessionId });
      } else {
        setError('Verification could not be completed. Please try again.');
      }
    } catch (err) {
      setError(
        err?.errors?.[0]?.longMessage || err?.errors?.[0]?.message || 'Invalid verification code',
      );
    } finally {
      setLoading(false);
    }
  };

  if (needsEmailCode) {
    return (
      <div className="w-full space-y-4 sm:space-y-6">
        <div>
          <h1 className="text-3xl font-heading font-black tracking-tight text-black">
            Check your email
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Enter the 6-digit verification code sent to {email}.
          </p>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
            <span className="font-medium">{error}</span>
          </div>
        )}

        <form
          onSubmit={handleVerifyCode}
          className="space-y-5 bg-white p-6 sm:p-8 rounded-xl border border-neutral-200 shadow-sm"
        >
          <div>
            <label className="block text-xs font-bold text-neutral-800 mb-1.5">
              Verification code
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                inputMode="numeric"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter 6-digit code"
                className="w-full text-sm pl-10 pr-3.5 py-3 bg-neutral-100 hover:bg-neutral-100/80 focus:bg-white border border-transparent focus:border-black rounded-xl outline-none transition"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-black hover:bg-neutral-800 active:bg-neutral-900 text-white rounded-lg text-sm font-bold transition shadow-xs disabled:opacity-50"
          >
            {loading ? 'Verifying...' : 'Verify & Log in'}
          </button>

          <button
            type="button"
            onClick={() => {
              setNeedsEmailCode(false);
              setCode('');
              setError('');
            }}
            className="w-full text-xs font-semibold text-neutral-500 hover:text-black transition"
          >
            Use a different email
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="w-full space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-3xl font-heading font-black tracking-tight text-black">Welcome back</h1>
        <p className="text-sm text-neutral-500 mt-1">
          Continue with Google or sign in with a one-time email code.
        </p>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
          <span className="font-medium">{error}</span>
        </div>
      )}

      <div className="space-y-4 bg-white p-6 sm:p-8 rounded-xl border border-neutral-200 shadow-sm">
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={!isLoaded || oauthLoading || loading}
          className="w-full py-3 px-4 bg-white hover:bg-neutral-50 text-black border border-neutral-300 rounded-lg text-sm font-bold transition flex items-center justify-center gap-2.5 disabled:opacity-50"
        >
          <GoogleIcon />
          <span>{oauthLoading ? 'Redirecting...' : 'Continue with Google'}</span>
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-neutral-200" />
          <span className="shrink mx-3 text-xs font-medium text-neutral-400">or</span>
          <div className="flex-grow border-t border-neutral-200" />
        </div>

        <form onSubmit={handleSendOtp} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-neutral-800 mb-1.5">Email address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full text-sm pl-10 pr-3.5 py-3 bg-neutral-100 hover:bg-neutral-100/80 focus:bg-white border border-transparent focus:border-black rounded-xl outline-none transition"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || oauthLoading}
            className="w-full py-3.5 bg-black hover:bg-neutral-800 active:bg-neutral-900 text-white rounded-lg text-sm font-bold transition shadow-xs disabled:opacity-50"
          >
            {loading ? 'Sending code...' : 'Continue with Email OTP'}
          </button>
        </form>
      </div>

      <div className="text-center pt-1">
        <p className="text-sm text-neutral-600">
          Don&apos;t have an account?{' '}
          <button
            type="button"
            onClick={() => onNavigate('signup')}
            className="text-black hover:underline font-bold"
          >
            Sign up
          </button>
        </p>
      </div>
    </div>
  );
}

function LocalLoginContent({ onNavigate, login }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await login(email, password);
      if (res.requiresPhoto) {
        onNavigate('photo-step');
      } else {
        onNavigate('home');
      }
    } catch (err) {
      setError(err.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-3xl font-heading font-black tracking-tight text-black">Welcome back</h1>
        <p className="text-sm text-neutral-500 mt-1">
          Log in with your credentials to access your BorrowLoop account.
        </p>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
          <span className="font-medium">{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-5 bg-white p-6 sm:p-8 rounded-xl border border-neutral-200 shadow-sm"
      >
        <div>
          <label className="block text-xs font-bold text-neutral-800 mb-1.5">Email address</label>
          <div className="relative">
            <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full text-sm pl-10 pr-3.5 py-3 bg-neutral-100 hover:bg-neutral-100/80 focus:bg-white border border-transparent focus:border-black rounded-xl outline-none transition"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-bold text-neutral-800">Password</label>
            <button
              type="button"
              onClick={() => onNavigate('forgot-password')}
              className="text-xs text-neutral-600 hover:text-black hover:underline font-medium"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full text-sm pl-10 pr-10 py-3 bg-neutral-100 hover:bg-neutral-100/80 focus:bg-white border border-transparent focus:border-black rounded-xl outline-none transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-3 p-0.5 text-neutral-400 hover:text-black transition"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 bg-black hover:bg-neutral-800 active:bg-neutral-900 text-white rounded-lg text-sm font-bold transition shadow-xs disabled:opacity-50"
        >
          {loading ? 'Authenticating...' : 'Log in'}
        </button>
      </form>

      <div className="text-center pt-1">
        <p className="text-sm text-neutral-600">
          Don&apos;t have an account?{' '}
          <button
            type="button"
            onClick={() => onNavigate('signup')}
            className="text-black hover:underline font-bold"
          >
            Sign up
          </button>
        </p>
      </div>
    </div>
  );
}

export function LoginScreen({ onNavigate }) {
  const { login, clerkEnabled } = useAuth();

  return (
    <AuthShell>
      {clerkEnabled ? (
        <ClerkLoginContent onNavigate={onNavigate} />
      ) : (
        <LocalLoginContent onNavigate={onNavigate} login={login} />
      )}
    </AuthShell>
  );
}

export default LoginScreen;
