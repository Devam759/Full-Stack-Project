import React from 'react';
import { SignUp } from '@clerk/react';
import { useAuth } from '../context/AuthContext.jsx';
import { AuthShell } from '../components/AuthShell.jsx';

export function SignUpScreen({ onNavigate }) {
  const { clerkEnabled } = useAuth();

  return (
    <AuthShell>
      <div className="w-full space-y-6">
        {clerkEnabled ? (
          <div className="flex justify-center">
            <SignUp
              routing="hash"
              signInUrl="/login"
              fallbackRedirectUrl="/"
              appearance={{
                elements: {
                  formFieldRow__name: 'hidden',
                },
              }}
            />
          </div>
        ) : (
          <>
            <div>
              <h1 className="text-3xl font-heading font-black tracking-tight text-black">
                Create an account
              </h1>
              <p className="text-[13px] text-neutral-500 mt-1">
                Verify your email first, then complete your neighbor profile.
              </p>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-neutral-200 text-sm text-neutral-600">
              Sign up is not configured in this environment. Please use demo login to continue.
            </div>

            <div className="text-center pt-2">
              <p className="text-sm text-neutral-600">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="text-black hover:underline font-bold"
                >
                  Log in
                </button>
              </p>
            </div>
          </>
        )}
      </div>
    </AuthShell>
  );
}

export default SignUpScreen;
