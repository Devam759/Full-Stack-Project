import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useAuth as useClerkAuth, useClerk } from '@clerk/react';
import { apiRequest, setAccessToken } from '../api/client.js';

const AuthContext = createContext(null);
const clerkEnabled = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
const needsProfileCompletion = (u) =>
  Boolean(u && (!u.photoUrl || !u.termsAcceptedAt || !u.ageConfirmedAt));

// Deduplicate initial /auth/refresh across React 18 StrictMode double-mounts in dev
// so refresh token reuse detection is never triggered on page reload.
let inFlightInitialRefresh = null;
function fetchInitialRefresh() {
  if (!inFlightInitialRefresh) {
    inFlightInitialRefresh = apiRequest('/auth/refresh', { method: 'POST' }).finally(() => {
      setTimeout(() => {
        inFlightInitialRefresh = null;
      }, 1000);
    });
  }
  return inFlightInitialRefresh;
}

function ClerkSessionBridge({
  user,
  onClerkToken,
  onClerkSyncDone,
  onRegisterSignOut,
  isLoggingOutRef,
}) {
  const { isLoaded, isSignedIn, getToken } = useClerkAuth();
  const { signOut } = useClerk();
  const exchangingRef = useRef(false);

  useEffect(() => {
    onRegisterSignOut(() => signOut());
  }, [onRegisterSignOut, signOut]);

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
        // Ignore silent sync errors; user can retry from login screen
      })
      .finally(() => {
        exchangingRef.current = false;
        onClerkSyncDone();
      });
  }, [isLoaded, isSignedIn, user, getToken, onClerkToken, onClerkSyncDone, isLoggingOutRef]);

  return null;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [refreshDone, setRefreshDone] = useState(false);
  const [clerkSyncDone, setClerkSyncDone] = useState(!clerkEnabled);
  const [requiresPhoto, setRequiresPhoto] = useState(false);
  const clerkSignOutRef = useRef(null);
  const isLoggingOutRef = useRef(false);

  const handleClerkSyncDone = useCallback(() => {
    setClerkSyncDone(true);
  }, []);

  const loading = !refreshDone || (clerkEnabled && !user && !clerkSyncDone);

  const registerClerkSignOut = useCallback((fn) => {
    clerkSignOutRef.current = fn;
  }, []);

  useEffect(() => {
    let active = true;
    async function loadUser() {
      try {
        const refreshData = await fetchInitialRefresh();
        if (!active) return;
        setAccessToken(refreshData.accessToken);
        setUser(refreshData.user);
        if (needsProfileCompletion(refreshData.user)) {
          setRequiresPhoto(true);
        }
      } catch {
        // Not logged in or expired
        if (active) setUser(null);
      } finally {
        if (active) setRefreshDone(true);
      }
    }

    loadUser();
    return () => {
      active = false;
    };
  }, []);

  const login = async (email, password) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    setAccessToken(data.accessToken);
    setUser(data.user);
    setRequiresPhoto(data.requiresPhoto || needsProfileCompletion(data.user));
    return data;
  };

  const loginWithClerk = useCallback(async (clerkToken) => {
    const data = await apiRequest('/auth/clerk/exchange', {
      method: 'POST',
      body: JSON.stringify({ token: clerkToken }),
    });

    setAccessToken(data.accessToken);
    setUser(data.user);
    setRequiresPhoto(data.requiresPhoto || needsProfileCompletion(data.user));
    return data;
  }, []);

  const register = async (formData) => {
    return await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(formData),
    });
  };

  const logout = async () => {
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
        requiresPhoto,
        setRequiresPhoto,
        clerkEnabled,
        apiFetch: apiRequest,
        login,
        loginWithClerk,
        register,
        logout,
        updateProfile,
      }}
    >
      {clerkEnabled && (
        <ClerkSessionBridge
          user={user}
          onClerkToken={loginWithClerk}
          onClerkSyncDone={handleClerkSyncDone}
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
