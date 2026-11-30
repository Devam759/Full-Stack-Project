import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useAuth as useClerkAuth, useClerk } from '@clerk/react';
import { apiRequest, setAccessToken } from '../api/client.js';

const AuthContext = createContext(null);
const clerkEnabled = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
const INITIAL_AUTH_TIMEOUT_MS = 8000;

const needsProfileCompletion = (u) =>
  Boolean(u && (!u.photoUrl || !u.termsAcceptedAt || !u.ageConfirmedAt));

// Deduplicate initial /auth/refresh across React 18 StrictMode double-mounts in dev
// so refresh token reuse detection is never triggered on page reload.
let inFlightInitialRefresh = null;
function fetchInitialRefresh() {
  if (!inFlightInitialRefresh) {
    inFlightInitialRefresh = apiRequest('/auth/refresh', {
      method: 'POST',
      timeoutMs: INITIAL_AUTH_TIMEOUT_MS,
    }).finally(() => {
      setTimeout(() => {
        inFlightInitialRefresh = null;
      }, 100);
    });
  }
  return inFlightInitialRefresh;
}

function isRetryableAuthError(err) {
  return err?.code === 'TIMEOUT' || err?.code === 'NETWORK_ERROR';
}

function ClerkSessionBridge({
  user,
  onClerkToken,
  onClerkSyncDone,
  onClerkError,
  onRegisterSignOut,
  isLoggingOutRef,
}) {
  const { isLoaded, isSignedIn, getToken } = useClerkAuth();
  const { signOut } = useClerk();
  const exchangingRef = useRef(false);
  const timedOutRef = useRef(false);

  useEffect(() => {
    onRegisterSignOut(() => signOut());
  }, [onRegisterSignOut, signOut]);

  // Guard against Clerk script/proxy stalling indefinitely
  useEffect(() => {
    if (isLoaded) return undefined;
    const timer = setTimeout(() => {
      timedOutRef.current = true;
      onClerkError('Authentication service timed out. Please refresh or use email login.');
      onClerkSyncDone();
    }, INITIAL_AUTH_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isLoaded, onClerkError, onClerkSyncDone]);

  useEffect(() => {
    if (!isLoaded) return;

    if (!isSignedIn || user || isLoggingOutRef.current) {
      onClerkSyncDone();
      return;
    }

    if (exchangingRef.current) {
      return;
    }

    exchangingRef.current = true;
    getToken()
      .then((token) => {
        if (token) {
          return onClerkToken(token);
        }
        return null;
      })
      .catch(() => {
        onClerkError('Could not verify your session with Clerk. Please sign in again.');
      })
      .finally(() => {
        exchangingRef.current = false;
        onClerkSyncDone();
      });
  }, [
    isLoaded,
    isSignedIn,
    user,
    getToken,
    onClerkToken,
    onClerkSyncDone,
    onClerkError,
    isLoggingOutRef,
  ]);

  return null;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [refreshDone, setRefreshDone] = useState(false);
  const [refreshError, setRefreshError] = useState(null);
  const [clerkSyncDone, setClerkSyncDone] = useState(!clerkEnabled);
  const [clerkError, setClerkError] = useState(null);
  const [requiresPhoto, setRequiresPhoto] = useState(false);

  const clerkSignOutRef = useRef(null);
  const isLoggingOutRef = useRef(false);
  const authEpochRef = useRef(0);

  const handleClerkSyncDone = useCallback(() => {
    setClerkSyncDone(true);
  }, []);

  const handleClerkError = useCallback((msg) => {
    setClerkError(msg);
  }, []);

  const loading = !refreshDone || (clerkEnabled && !user && !clerkSyncDone);

  const registerClerkSignOut = useCallback((fn) => {
    clerkSignOutRef.current = fn;
  }, []);

  const runSessionCheck = useCallback(async ({ forceFresh = false } = {}) => {
    const epoch = ++authEpochRef.current;
    setRefreshDone(false);
    setRefreshError(null);
    if (forceFresh) {
      inFlightInitialRefresh = null;
    }

    try {
      const refreshData = await fetchInitialRefresh();
      if (authEpochRef.current !== epoch) return;
      setAccessToken(refreshData.accessToken);
      setUser(refreshData.user);
      if (needsProfileCompletion(refreshData.user)) {
        setRequiresPhoto(true);
      }
    } catch (err) {
      if (authEpochRef.current !== epoch) return;
      setAccessToken(null);
      setUser(null);
      if (isRetryableAuthError(err)) {
        setRefreshError(err.message);
      }
    } finally {
      if (authEpochRef.current === epoch) {
        setRefreshDone(true);
      }
    }
  }, []);

  useEffect(() => {
    runSessionCheck();
    return () => {
      authEpochRef.current += 1;
    };
  }, [runSessionCheck]);

  const retrySessionCheck = useCallback(() => {
    return runSessionCheck({ forceFresh: true });
  }, [runSessionCheck]);

  const login = async (email, password) => {
    authEpochRef.current += 1;
    setRefreshError(null);
    setClerkError(null);
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    setAccessToken(data.accessToken);
    setUser(data.user);
    setRequiresPhoto(data.requiresPhoto || needsProfileCompletion(data.user));
    setRefreshDone(true);
    return data;
  };

  const loginWithClerk = useCallback(async (clerkToken) => {
    authEpochRef.current += 1;
    setRefreshError(null);
    setClerkError(null);
    const data = await apiRequest('/auth/clerk/exchange', {
      method: 'POST',
      body: JSON.stringify({ token: clerkToken }),
      timeoutMs: INITIAL_AUTH_TIMEOUT_MS,
    });

    setAccessToken(data.accessToken);
    setUser(data.user);
    setRequiresPhoto(data.requiresPhoto || needsProfileCompletion(data.user));
    setRefreshDone(true);
    return data;
  }, []);

  const register = async (formData) => {
    return await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(formData),
    });
  };

  const logout = async () => {
    authEpochRef.current += 1;
    inFlightInitialRefresh = null;
    isLoggingOutRef.current = true;
    try {
      await apiRequest('/auth/logout', { method: 'POST' }).catch(() => {});
      if (clerkEnabled && clerkSignOutRef.current) {
        await clerkSignOutRef.current().catch(() => {});
      }
    } finally {
      setAccessToken(null);
      setUser(null);
      setRequiresPhoto(false);
      setRefreshError(null);
      setClerkError(null);
      isLoggingOutRef.current = false;
    }
  };

  const updateProfile = async (updateData) => {
    const data = await apiRequest('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(updateData),
    });
    setUser(data.user);
    if (!needsProfileCompletion(data.user)) {
      setRequiresPhoto(false);
    }
    return data.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        refreshDone,
        refreshError,
        clerkSyncDone,
        clerkError,
        requiresPhoto,
        setRequiresPhoto,
        clerkEnabled,
        apiFetch: apiRequest,
        login,
        loginWithClerk,
        register,
        logout,
        updateProfile,
        retrySessionCheck,
      }}
    >
      {clerkEnabled && (
        <ClerkSessionBridge
          user={user}
          onClerkToken={loginWithClerk}
          onClerkSyncDone={handleClerkSyncDone}
          onClerkError={handleClerkError}
          onRegisterSignOut={registerClerkSignOut}
          isLoggingOutRef={isLoggingOutRef}
        />
      )}
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
