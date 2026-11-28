import React from 'react';
import { ArrowLeft, Search } from 'lucide-react';

export function NotFoundScreen({ onNavigate, isAuthenticated }) {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16 animate-page-enter">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-black text-white font-heading font-black text-2xl tracking-tight mx-auto">
          404
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-heading font-black tracking-tight text-black">
            Page not found
          </h1>
          <p className="text-sm text-neutral-500 leading-relaxed">
            The page you are looking for does not exist or has been moved.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate(isAuthenticated ? 'communities' : 'onboarding')}
            className="w-full sm:w-auto px-6 py-3 bg-black hover:bg-neutral-800 active:scale-[0.98] text-white text-xs font-bold rounded-full transition flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to home</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate(isAuthenticated ? 'items' : 'login')}
            className="w-full sm:w-auto px-6 py-3 bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-bold rounded-full transition flex items-center justify-center gap-2"
          >
            <Search className="w-4 h-4" />
            <span>{isAuthenticated ? 'Browse items' : 'Sign in'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default NotFoundScreen;
