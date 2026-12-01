import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { AuthenticateWithRedirectCallback } from '@clerk/react';
import { Users, Search, Calendar, Wallet, User as UserIcon } from 'lucide-react';
import { applyBrandTokens, BRAND } from './brand.js';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { NotificationBell } from './components/NotificationBell.jsx';
import { DetailPageSkeleton } from './components/Skeleton.jsx';
import { OnboardingScreen } from './screens/OnboardingScreen.jsx';
import { SignUpScreen } from './screens/SignUpScreen.jsx';
import { LoginScreen } from './screens/LoginScreen.jsx';
import { CommunitiesScreen } from './screens/CommunitiesScreen.jsx';
import { ItemsBrowseScreen } from './screens/ItemsBrowseScreen.jsx';
import { NotFoundScreen } from './screens/NotFoundScreen.jsx';

const NotificationsScreen = lazy(() =>
  import('./screens/NotificationsScreen.jsx').then((m) => ({ default: m.NotificationsScreen })),
);
const PhotoUploadStep = lazy(() =>
  import('./screens/PhotoUploadStep.jsx').then((m) => ({ default: m.PhotoUploadStep })),
);
const VerifyEmailScreen = lazy(() =>
  import('./screens/VerifyEmailScreen.jsx').then((m) => ({ default: m.VerifyEmailScreen })),
);
const ProfileScreen = lazy(() =>
  import('./screens/ProfileScreen.jsx').then((m) => ({ default: m.ProfileScreen })),
);
const CommunityDetailScreen = lazy(() =>
  import('./screens/CommunityDetailScreen.jsx').then((m) => ({
    default: m.CommunityDetailScreen,
  })),
);
const CommunityManageScreen = lazy(() =>
  import('./screens/CommunityManageScreen.jsx').then((m) => ({
    default: m.CommunityManageScreen,
  })),
);
const CreateCommunityScreen = lazy(() =>
  import('./screens/CreateCommunityScreen.jsx').then((m) => ({
    default: m.CreateCommunityScreen,
  })),
);
const ItemDetailScreen = lazy(() =>
  import('./screens/ItemDetailScreen.jsx').then((m) => ({ default: m.ItemDetailScreen })),
);
const CreateItemScreen = lazy(() =>
  import('./screens/CreateItemScreen.jsx').then((m) => ({ default: m.CreateItemScreen })),
);
const WalletScreen = lazy(() =>
  import('./screens/WalletScreen.jsx').then((m) => ({ default: m.WalletScreen })),
);
const BookingRequestScreen = lazy(() =>
  import('./screens/BookingRequestScreen.jsx').then((m) => ({ default: m.BookingRequestScreen })),
);
const MyBookingsScreen = lazy(() =>
  import('./screens/MyBookingsScreen.jsx').then((m) => ({ default: m.MyBookingsScreen })),
);
const BookingDetailScreen = lazy(() =>
  import('./screens/BookingDetailScreen.jsx').then((m) => ({ default: m.BookingDetailScreen })),
);
const DisputeDetailScreen = lazy(() =>
  import('./screens/DisputeDetailScreen.jsx').then((m) => ({ default: m.DisputeDetailScreen })),
);
const ForgotPasswordScreen = lazy(() =>
  import('./screens/ForgotPasswordScreen.jsx').then((m) => ({ default: m.ForgotPasswordScreen })),
);
const ResetPasswordScreen = lazy(() =>
  import('./screens/ResetPasswordScreen.jsx').then((m) => ({ default: m.ResetPasswordScreen })),
);

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-white px-4 text-center">
          <div className="max-w-md space-y-4">
            <h1 className="text-2xl font-heading font-black text-black">Something went wrong</h1>
            <p className="text-sm text-neutral-500">
              We hit an unexpected issue displaying this page. Please refresh to continue.
            </p>
            <button
              type="button"
              onClick={() => {
                window.location.href = '/';
              }}
              className="px-6 py-3 bg-black hover:bg-neutral-800 text-white text-xs font-bold rounded-lg transition"
            >
              Back to home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function parseRouteFromPath(path, isAuthenticated) {
  if (!path || path === '/') {
    return { screen: isAuthenticated ? 'communities' : 'onboarding' };
  }
  if (path === '/signup') return { screen: 'signup' };
  if (path === '/login') return { screen: 'login' };
  if (path === '/sso-callback') return { screen: 'sso-callback' };
  if (path === '/verify-email') return { screen: 'verify-email' };
  if (path === '/forgot-password') return { screen: 'forgot-password' };
  if (path === '/reset-password') return { screen: 'reset-password' };
  if (path === '/notifications') return { screen: 'notifications' };
  if (path === '/wallet') return { screen: 'wallet' };
  if (path === '/profile') return { screen: 'profile' };
  if (path === '/items') return { screen: 'items' };
  if (path === '/items/new') return { screen: 'create-item' };
  if (path === '/communities') return { screen: 'communities' };
  if (path === '/communities/new') return { screen: 'create-community' };
  if (path === '/bookings') return { screen: 'my-bookings' };

  const itemEditMatch = path.match(/^\/items\/([a-zA-Z0-9_-]+)\/edit$/);
  if (itemEditMatch) return { screen: 'edit-item', itemId: itemEditMatch[1] };

  const itemMatch = path.match(/^\/items\/([a-zA-Z0-9_-]+)$/);
  if (itemMatch) return { screen: 'item-detail', itemId: itemMatch[1] };

  const communityManageMatch = path.match(/^\/communities\/([a-zA-Z0-9_-]+)\/manage$/);
  if (communityManageMatch) {
    return { screen: 'manage-community', communityId: communityManageMatch[1] };
  }

  const communityMatch = path.match(/^\/communities\/([a-zA-Z0-9_-]+)$/);
  if (communityMatch) return { screen: 'community-detail', communityId: communityMatch[1] };

  const bookMatch = path.match(/^\/book(?:\/([a-zA-Z0-9_-]+))?$/);
  if (bookMatch) return { screen: 'booking-request', itemId: bookMatch[1] || null };

  const bookingDisputeMatch = path.match(/^\/bookings\/([a-zA-Z0-9_-]+)\/dispute$/);
  if (bookingDisputeMatch) return { screen: 'dispute-detail', bookingId: bookingDisputeMatch[1] };

  const disputeMatch = path.match(/^\/disputes\/([a-zA-Z0-9_-]+)$/);
  if (disputeMatch) return { screen: 'dispute-detail', disputeId: disputeMatch[1] };

  const bookingMatch = path.match(/^\/bookings\/([a-zA-Z0-9_-]+)$/);
  if (bookingMatch) return { screen: 'booking-detail', bookingId: bookingMatch[1] };

  return { screen: 'not-found' };
}

function getPathForScreen(screen, params = {}) {
  switch (screen) {
    case 'onboarding':
      return '/';
    case 'signup':
      return '/signup';
    case 'login':
      return '/login';
    case 'sso-callback':
      return '/sso-callback';
    case 'verify-email':
      return '/verify-email';
    case 'forgot-password':
      return '/forgot-password';
    case 'reset-password':
      return `/reset-password${params.token ? `?token=${params.token}` : ''}`;
    case 'notifications':
      return '/notifications';
    case 'wallet':
      return '/wallet';
    case 'profile':
      return '/profile';
    case 'items':
      return '/items';
    case 'create-item':
      return '/items/new';
    case 'edit-item':
      return params.itemId ? `/items/${params.itemId}/edit` : '/items';
    case 'item-detail':
      return params.itemId ? `/items/${params.itemId}` : '/items';
    case 'communities':
      return '/communities';
    case 'create-community':
      return '/communities/new';
    case 'community-detail':
      return params.communityId ? `/communities/${params.communityId}` : '/communities';
    case 'manage-community':
      return params.communityId ? `/communities/${params.communityId}/manage` : '/communities';
    case 'booking-request':
      return params.itemId ? `/book/${params.itemId}` : '/book';
    case 'my-bookings':
      return '/bookings';
    case 'booking-detail':
      return params.bookingId ? `/bookings/${params.bookingId}` : '/bookings';
    case 'dispute-detail':
      if (params.disputeId) return `/disputes/${params.disputeId}`;
      if (params.bookingId) return `/bookings/${params.bookingId}/dispute`;
      return '/bookings';
    default:
      return '/';
  }
}

const PUBLIC_SCREENS = new Set([
  'onboarding',
  'signup',
  'login',
  'sso-callback',
  'verify-email',
  'forgot-password',
  'reset-password',
  'not-found',
]);

function MainAppShell() {
  const {
    user,
    loading,
    requiresPhoto,
    setRequiresPhoto,
    refreshError,
    clerkError,
    retrySessionCheck,
  } = useAuth();

  const initialRoute =
    typeof window !== 'undefined'
      ? parseRouteFromPath(window.location.pathname, Boolean(user))
      : { screen: user ? 'communities' : 'onboarding' };

  const getQueryToken = () => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('token') || '';
    }
    return '';
  };

  const [currentScreen, setCurrentScreen] = useState(initialRoute.screen);
  const [resetToken] = useState(getQueryToken);
  const [selectedCommunityId, setSelectedCommunityId] = useState(initialRoute.communityId || null);
  const [selectedItemId, setSelectedItemId] = useState(initialRoute.itemId || null);
  const [selectedBookingId, setSelectedBookingId] = useState(initialRoute.bookingId || null);
  const [selectedDisputeId, setSelectedDisputeId] = useState(initialRoute.disputeId || null);
  const [bookingDates, setBookingDates] = useState({ startDate: '', endDate: '' });
  const [flashSuccess, setFlashSuccess] = useState('');

  useEffect(() => {
    if (!flashSuccess) return undefined;
    const timer = setTimeout(() => setFlashSuccess(''), 6000);
    return () => clearTimeout(timer);
  }, [flashSuccess]);

  // Sync with browser navigation (Back / Forward)
  useEffect(() => {
    const handlePopState = () => {
      const route = parseRouteFromPath(window.location.pathname, Boolean(user));
      setSelectedCommunityId(route.communityId || null);
      setSelectedItemId(route.itemId || null);
      setSelectedBookingId(route.bookingId || null);
      setSelectedDisputeId(route.disputeId || null);
      setCurrentScreen(route.screen);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user]);

  const navigateTo = (screen, params = {}) => {
    const targetScreen = !user && !PUBLIC_SCREENS.has(screen) ? 'login' : screen;

    if (params.communityId !== undefined) setSelectedCommunityId(params.communityId);
    else if (targetScreen === 'communities' || targetScreen === 'onboarding') {
      setSelectedCommunityId(null);
    }

    if (params.itemId !== undefined) setSelectedItemId(params.itemId);
    else if (targetScreen === 'items' || targetScreen === 'onboarding') setSelectedItemId(null);

    if (params.bookingId !== undefined) setSelectedBookingId(params.bookingId);
    if (params.disputeId !== undefined) setSelectedDisputeId(params.disputeId);

    const effectiveParams = {
      communityId: params.communityId ?? selectedCommunityId,
      itemId: params.itemId ?? selectedItemId,
      bookingId: params.bookingId ?? selectedBookingId,
      disputeId: params.disputeId ?? selectedDisputeId,
      token: params.token,
    };

    if (typeof window !== 'undefined') {
      const targetPath = getPathForScreen(targetScreen, effectiveParams);
      const currentFull = window.location.pathname + window.location.search;
      if (currentFull !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    setCurrentScreen(targetScreen);
  };

  useEffect(() => {
    applyBrandTokens();
    if (loading) return;
    if (!user) {
      if (refreshError) return;
      setCurrentScreen((prev) => {
        if (PUBLIC_SCREENS.has(prev)) return prev;
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', '/login');
        }
        return 'login';
      });
    } else if (requiresPhoto) {
      setCurrentScreen('photo-step');
    } else {
      setCurrentScreen((prev) => {
        if (
          prev === 'login' ||
          prev === 'signup' ||
          prev === 'onboarding' ||
          prev === 'photo-step'
        ) {
          if (typeof window !== 'undefined' && window.location.pathname !== '/communities') {
            window.history.replaceState({}, '', '/communities');
          }
          return 'communities';
        }
        return prev;
      });
    }
  }, [user, loading, requiresPhoto, refreshError]);

  // Dynamic SEO Page Title, Meta Description, Canonical URL & Robots Management
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const seoMap = {
      onboarding: {
        title: 'BorrowLoop | Peer-to-Peer Community Rental & Sharing Marketplace',
        description:
          'Borrow drills, cameras, camping gear, and electronics from verified neighbors with escrow-protected demo deposits and QR handovers.',
      },
      communities: {
        title: 'Explore Communities & Local Hubs | BorrowLoop',
        description:
          'Join trusted neighborhood and campus communities on BorrowLoop to borrow and lend everyday equipment locally.',
      },
      'community-detail': {
        title: 'Community Items & Members | BorrowLoop',
        description: 'View shared items, members, and local pickup area for this BorrowLoop hub.',
      },
      items: {
        title: 'Browse Available Items & Equipment | BorrowLoop',
        description:
          'Search tools, cameras, musical instruments, and outdoor gear available to borrow from neighbors near you.',
      },
      'item-detail': {
        title: 'Item Details & Availability | BorrowLoop',
        description:
          'Check daily rental rates, refundable demo deposit, and live calendar availability.',
      },
      'create-item': {
        title: 'List an Item for Rent | BorrowLoop',
        description:
          'Share idle tools, cameras, or gear with your community and earn demo rental returns.',
      },
      'edit-item': {
        title: 'Edit Item Listing | BorrowLoop',
        description: 'Update item details, pricing, photos, or community visibility.',
      },
      'booking-request': {
        title: 'Reserve Item & Escrow Hold | BorrowLoop',
        description: 'Select reservation dates and review your refundable demo escrow hold.',
      },
      'my-bookings': {
        title: 'My Rentals & Lending Activity | BorrowLoop',
        description: 'Manage your active borrows, incoming lending requests, and handover PINs.',
      },
      'booking-detail': {
        title: 'Rental Booking Details | BorrowLoop',
        description:
          'Approve requests, revise dates, verify handover QR codes, and message participants.',
      },
      wallet: {
        title: 'Demo Money Wallet & Payouts | BorrowLoop',
        description:
          'Track your demo wallet balance, escrow holds, and rental ledger transactions.',
      },
      profile: {
        title: 'Member Profile & Trust Score | BorrowLoop',
        description: 'Manage your BorrowLoop profile, trust score, and account settings.',
      },
      notifications: {
        title: 'Notifications & Alerts | BorrowLoop',
        description: 'Stay updated on booking approvals, date revisions, and handover reminders.',
      },
      login: {
        title: 'Log In to BorrowLoop',
        description: 'Sign in to BorrowLoop to borrow equipment or manage your community listings.',
      },
      signup: {
        title: 'Join BorrowLoop Community',
        description:
          'Create your BorrowLoop account and start sharing tools and gear with neighbors.',
      },
      'forgot-password': {
        title: 'Reset Your Password | BorrowLoop',
        description: 'Request a password reset link for your BorrowLoop account.',
      },
      'reset-password': {
        title: 'Create New Password | BorrowLoop',
        description: 'Set a new password for your BorrowLoop account.',
      },
      'dispute-detail': {
        title: 'Dispute Resolution Case | BorrowLoop',
        description: 'Review dispute evidence, timeline, and resolution status.',
      },
      'not-found': {
        title: 'Page Not Found | BorrowLoop',
        description: 'The requested BorrowLoop page could not be found.',
      },
    };

    const currentSeo = seoMap[currentScreen] || {
      title: 'BorrowLoop | Community Sharing Marketplace',
      description: 'BorrowLoop peer-to-peer neighborhood rental and sharing marketplace.',
    };
    document.title = currentSeo.title;

    const upsertMeta = (attrName, attrValue, content) => {
      let el = document.querySelector(`meta[${attrName}="${attrValue}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrValue);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const baseUrl = 'https://full-stack-project-six-opal.vercel.app';
    const currentPath =
      typeof window !== 'undefined' && window.location.pathname ? window.location.pathname : '/';
    const canonicalUrl = `${baseUrl}${currentPath === '/' ? '/' : currentPath}`;

    upsertMeta('name', 'description', currentSeo.description);
    upsertMeta('property', 'og:title', currentSeo.title);
    upsertMeta('property', 'og:description', currentSeo.description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('name', 'twitter:title', currentSeo.title);
    upsertMeta('name', 'twitter:description', currentSeo.description);

    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    // Protect private, authenticated, and transient routes from search indexing
    const privateScreens = new Set([
      'wallet',
      'my-bookings',
      'booking-detail',
      'profile',
      'notifications',
      'reset-password',
      'forgot-password',
      'verify-email',
      'photo-step',
      'create-item',
      'dispute-detail',
      'booking-request',
      'not-found',
    ]);

    upsertMeta(
      'name',
      'robots',
      privateScreens.has(currentScreen)
        ? 'noindex, nofollow'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    );
  }, [currentScreen]);

  const isProtectedRoute = !PUBLIC_SCREENS.has(currentScreen);
  const [mobileHeaderHidden, setMobileHeaderHidden] = useState(false);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    setMobileHeaderHidden(false);
    lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY || 0 : 0;
  }, [currentScreen]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onScroll = () => {
      const currentY = Math.max(0, window.scrollY || 0);
      if (currentY < 16) {
        setMobileHeaderHidden(false);
      } else if (currentY - lastScrollYRef.current > 6) {
        setMobileHeaderHidden(true);
      } else if (lastScrollYRef.current - currentY > 4) {
        setMobileHeaderHidden(false);
      }
      lastScrollYRef.current = currentY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-background text-text">
      {/* Top Header (Uber sleek black aesthetic) */}
      {/* Top Header (Uber sleek black aesthetic) */}
      <header
        className={`sticky top-0 z-40 bg-black text-white px-4 sm:px-8 py-3.5 flex items-center justify-between border-b border-neutral-800 transition-transform duration-200 md:translate-y-0 ${
          mobileHeaderHidden ? '-translate-y-full' : 'translate-y-0'
        }`}
      >
        <div className="flex items-center gap-8">
          <div
            className="flex items-center gap-2.5 cursor-pointer"
            onClick={() => {
              setSelectedCommunityId(null);
              navigateTo(user ? 'communities' : 'onboarding');
            }}
          >
            <div
              className="w-7 h-7 text-white"
              dangerouslySetInnerHTML={{ __html: BRAND.logo.svg }}
            />
            <span className="font-heading font-black text-xl tracking-tight text-white">
              {BRAND.appName}
            </span>
          </div>

          {/* Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-neutral-300">
            <button
              type="button"
              onClick={() => {
                setSelectedItemId(null);
                navigateTo('items');
              }}
              className="hover:text-white transition"
            >
              Borrow
            </button>
            <button
              type="button"
              onClick={() => {
                if (user) {
                  navigateTo('create-item');
                } else {
                  navigateTo('signup');
                }
              }}
              className="hover:text-white transition"
            >
              Lend & Earn
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedCommunityId(null);
                navigateTo('communities');
              }}
              className="hover:text-white transition"
            >
              Communities
            </button>
            {user && (
              <button
                type="button"
                onClick={() => {
                  setSelectedBookingId(null);
                  navigateTo('my-bookings');
                }}
                className={`hover:text-white transition ${
                  currentScreen === 'my-bookings' || currentScreen === 'booking-detail'
                    ? 'text-white'
                    : ''
                }`}
              >
                Bookings
              </button>
            )}
          </nav>
        </div>

        {/* Header Right */}
        <div className="flex items-center gap-3">
          {loading && !user ? (
            <div
              aria-label="Checking session"
              className="w-28 h-8 rounded-full bg-neutral-800 animate-pulse"
            />
          ) : user ? (
            <div className="flex items-center gap-2.5">
              <NotificationBell
                onNavigate={(link) => {
                  const disputeMatch = link.match(/\/disputes\/([a-zA-Z0-9_-]+)/);
                  if (disputeMatch) {
                    navigateTo('dispute-detail', { disputeId: disputeMatch[1] });
                    return;
                  }
                  const bookingDisputeMatch = link.match(/\/bookings\/([a-zA-Z0-9_-]+)\/dispute/);
                  if (bookingDisputeMatch) {
                    navigateTo('dispute-detail', { bookingId: bookingDisputeMatch[1] });
                    return;
                  }
                  const match = link.match(/\/bookings\/([a-zA-Z0-9_-]+)/);
                  if (match) {
                    navigateTo('booking-detail', { bookingId: match[1] });
                  } else if (link === '/notifications') {
                    navigateTo('notifications');
                  }
                }}
              />
              <button
                type="button"
                onClick={() => navigateTo('wallet')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg text-xs font-bold transition border border-neutral-700"
              >
                <Wallet className="w-3.5 h-3.5 text-white" />
                <span>Wallet</span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo('profile')}
                aria-label="Profile"
                className="p-2 text-neutral-300 hover:text-white transition"
              >
                <UserIcon className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigateTo('login')}
                className="text-xs sm:text-sm font-semibold text-white hover:text-neutral-300 transition px-2.5 py-1"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => navigateTo('signup')}
                className="bg-white hover:bg-neutral-200 text-black px-4 py-2 rounded-lg font-bold text-xs sm:text-sm transition shadow-xs"
              >
                Sign up
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Screen Router */}
      <main className="flex-1 w-full">
        {isProtectedRoute && !user ? (
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 w-full">
            {loading ? (
              <DetailPageSkeleton />
            ) : (
              <div className="max-w-md mx-auto bg-white border border-neutral-200 rounded-xl p-8 text-center space-y-4 shadow-xs">
                <h2 className="text-lg font-heading font-bold text-black">
                  Unable to verify your session
                </h2>
                <p className="text-xs text-neutral-500 leading-relaxed">
                  {refreshError || clerkError || 'Please sign in to access this page.'}
                </p>
                <div className="flex items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => retrySessionCheck()}
                    className="px-5 py-2.5 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs font-bold transition"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('login')}
                    className="px-5 py-2.5 rounded-lg border border-neutral-300 hover:border-black text-black text-xs font-bold transition"
                  >
                    Log in
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 w-full">
                <DetailPageSkeleton />
              </div>
            }
          >
            {currentScreen === 'onboarding' && (
              <div key="onboarding" className="w-full animate-page-enter">
                <OnboardingScreen onNavigate={navigateTo} />
              </div>
            )}

            {currentScreen === 'not-found' && (
              <div key="not-found" className="w-full animate-page-enter">
                <NotFoundScreen onNavigate={navigateTo} isAuthenticated={Boolean(user)} />
              </div>
            )}

            {currentScreen === 'sso-callback' && (
              <div
                key="sso-callback"
                className="min-h-[calc(100dvh-4rem)] flex flex-col items-center justify-center bg-white px-4"
              >
                <div className="w-8 h-8 border-2 border-neutral-300 border-t-black rounded-full animate-spin mb-3" />
                <p className="text-sm font-semibold text-neutral-700">Completing sign in...</p>
                {import.meta.env.VITE_CLERK_PUBLISHABLE_KEY && (
                  <AuthenticateWithRedirectCallback
                    signInUrl="/login"
                    signUpUrl="/signup"
                    signInFallbackRedirectUrl="/"
                    signUpFallbackRedirectUrl="/"
                  />
                )}
              </div>
            )}

            {/* Auth Screens with Side Motion Graphics */}
            {['signup', 'login'].includes(currentScreen) && (
              <div key={currentScreen} className="w-full animate-page-enter">
                {currentScreen === 'signup' && <SignUpScreen onNavigate={navigateTo} />}
                {currentScreen === 'login' && <LoginScreen onNavigate={navigateTo} />}
              </div>
            )}

            {/* Focused Auth and Form Screens */}
            {['forgot-password', 'reset-password', 'verify-email', 'photo-step'].includes(
              currentScreen,
            ) && (
              <div
                key={currentScreen}
                className="max-w-md mx-auto px-4 py-10 w-full animate-page-enter"
              >
                {currentScreen === 'forgot-password' && (
                  <ForgotPasswordScreen onNavigate={navigateTo} />
                )}
                {currentScreen === 'reset-password' && (
                  <ResetPasswordScreen initialToken={resetToken} onNavigate={navigateTo} />
                )}
                {currentScreen === 'verify-email' && <VerifyEmailScreen onNavigate={navigateTo} />}
                {currentScreen === 'photo-step' && (
                  <PhotoUploadStep
                    onComplete={() => {
                      setRequiresPhoto(false);
                      navigateTo('communities');
                    }}
                  />
                )}
              </div>
            )}

            {currentScreen === 'item-detail' && selectedItemId && (
              <ItemDetailScreen
                itemId={selectedItemId}
                onBack={() => {
                  navigateTo('items');
                }}
                onEditItem={(id) => navigateTo('edit-item', { itemId: id })}
                onDeleted={() => navigateTo('items')}
                onRequestBooking={(id, dates) => {
                  setBookingDates({
                    startDate: dates?.startDate || '',
                    endDate: dates?.endDate || '',
                  });
                  navigateTo('booking-request', { itemId: id });
                }}
              />
            )}

            {/* Catalog, Detail, and Community Screens */}
            {[
              'communities',
              'create-community',
              'community-detail',
              'manage-community',
              'items',
              'booking-request',
              'booking-detail',
              'dispute-detail',
              'create-item',
              'edit-item',
            ].includes(currentScreen) && (
              <div
                key={currentScreen}
                className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full animate-page-enter"
              >
                {flashSuccess && (
                  <div
                    role="status"
                    className="mb-6 p-4 rounded-2xl bg-neutral-900 text-white text-xs font-medium flex items-center justify-between gap-3 shadow-sm"
                  >
                    <span>{flashSuccess}</span>
                    <button
                      type="button"
                      onClick={() => setFlashSuccess('')}
                      aria-label="Dismiss notification"
                      className="text-neutral-400 hover:text-white font-bold px-1.5"
                    >
                      ×
                    </button>
                  </div>
                )}

                {currentScreen === 'communities' && (
                  <CommunitiesScreen
                    onSelectCommunity={(id) => {
                      navigateTo('community-detail', { communityId: id });
                    }}
                    onCreateCommunity={() => navigateTo('create-community')}
                  />
                )}

                {currentScreen === 'create-community' && (
                  <CreateCommunityScreen
                    onBack={() => navigateTo('communities')}
                    onCreated={(communityId) => navigateTo('community-detail', { communityId })}
                  />
                )}

                {currentScreen === 'community-detail' && selectedCommunityId && (
                  <CommunityDetailScreen
                    communityId={selectedCommunityId}
                    onBack={() => {
                      navigateTo('communities');
                    }}
                    onManageCommunity={(id) => {
                      navigateTo('manage-community', { communityId: id });
                    }}
                    onSelectItem={(id) => {
                      navigateTo('item-detail', { itemId: id });
                    }}
                    onCreateItem={() => navigateTo('create-item')}
                  />
                )}

                {currentScreen === 'manage-community' && selectedCommunityId && (
                  <CommunityManageScreen
                    communityId={selectedCommunityId}
                    onBack={() => {
                      navigateTo('community-detail', { communityId: selectedCommunityId });
                    }}
                    onDeleted={(msg) => {
                      setFlashSuccess(msg || 'Community deleted successfully.');
                      navigateTo('communities');
                    }}
                  />
                )}

                {currentScreen === 'items' && (
                  <ItemsBrowseScreen
                    onSelectItem={(id) => {
                      navigateTo('item-detail', { itemId: id });
                    }}
                    onCreateItem={() => navigateTo('create-item')}
                  />
                )}

                {currentScreen === 'booking-request' && selectedItemId && (
                  <BookingRequestScreen
                    itemId={selectedItemId}
                    initialStartDate={bookingDates.startDate}
                    initialEndDate={bookingDates.endDate}
                    onBack={() => navigateTo('item-detail')}
                    onSuccess={(newBooking) => {
                      navigateTo('booking-detail', { bookingId: newBooking._id });
                    }}
                  />
                )}

                {currentScreen === 'booking-detail' && selectedBookingId && (
                  <BookingDetailScreen
                    bookingId={selectedBookingId}
                    onBack={() => navigateTo('my-bookings')}
                    onNavigate={navigateTo}
                  />
                )}

                {currentScreen === 'dispute-detail' && (
                  <DisputeDetailScreen
                    bookingId={selectedBookingId}
                    disputeId={selectedDisputeId}
                    onBack={() => {
                      if (selectedBookingId) {
                        navigateTo('booking-detail', { bookingId: selectedBookingId });
                      } else {
                        navigateTo('my-bookings');
                      }
                    }}
                  />
                )}

                {currentScreen === 'create-item' && (
                  <CreateItemScreen
                    onBack={() => navigateTo('items')}
                    onSuccess={(newItem) => {
                      navigateTo('item-detail', { itemId: newItem._id });
                    }}
                  />
                )}

                {currentScreen === 'edit-item' && selectedItemId && (
                  <CreateItemScreen
                    itemId={selectedItemId}
                    onBack={() => navigateTo('item-detail', { itemId: selectedItemId })}
                    onSuccess={(updatedItem) => {
                      navigateTo('item-detail', { itemId: updatedItem._id });
                    }}
                  />
                )}
              </div>
            )}

            {/* User Account and Dashboard Screens */}
            {['my-bookings', 'wallet', 'profile', 'notifications'].includes(currentScreen) && (
              <div
                key={currentScreen}
                className="max-w-4xl mx-auto px-4 sm:px-6 py-8 w-full animate-page-enter"
              >
                {currentScreen === 'notifications' && (
                  <NotificationsScreen
                    onNavigate={(link) => {
                      const disputeMatch = link.match(/\/disputes\/([a-zA-Z0-9_-]+)/);
                      if (disputeMatch) {
                        navigateTo('dispute-detail', { disputeId: disputeMatch[1] });
                        return;
                      }
                      const bookingDisputeMatch = link.match(
                        /\/bookings\/([a-zA-Z0-9_-]+)\/dispute/,
                      );
                      if (bookingDisputeMatch) {
                        navigateTo('dispute-detail', { bookingId: bookingDisputeMatch[1] });
                        return;
                      }
                      const match = link.match(/\/bookings\/([a-zA-Z0-9_-]+)/);
                      if (match) {
                        navigateTo('booking-detail', { bookingId: match[1] });
                      }
                    }}
                  />
                )}

                {currentScreen === 'my-bookings' && (
                  <MyBookingsScreen
                    onSelectBooking={(id) => {
                      navigateTo('booking-detail', { bookingId: id });
                    }}
                  />
                )}

                {currentScreen === 'profile' && (
                  <ProfileScreen onNavigate={(screen, params) => navigateTo(screen, params)} />
                )}

                {currentScreen === 'wallet' && <WalletScreen />}
              </div>
            )}
          </Suspense>
        )}

        {/* Footer (only on main browse and account pages) */}
        {![
          'onboarding',
          'login',
          'signup',
          'forgot-password',
          'reset-password',
          'verify-email',
          'photo-step',
          'not-found',
          'create-item',
          'edit-item',
          'item-detail',
          'booking-request',
          'booking-detail',
          'dispute-detail',
        ].includes(currentScreen) && (
          <footer className="py-6 text-center text-xs text-neutral-400 pb-24 md:pb-8 border-t border-neutral-100">
            <span>&copy; {new Date().getFullYear()} BorrowLoop • Demo money mode</span>
          </footer>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Primary navigation"
        className="mobile-bottom-nav fixed bottom-0 left-0 right-0 z-50 bg-[#111111] text-[#FFFFFF] border-t border-neutral-800 flex items-center justify-around px-1 pt-2 pb-[calc(12px+env(safe-area-inset-bottom))] shadow-lg md:hidden"
      >
        {[
          {
            id: 'communities',
            label: 'Communities',
            icon: Users,
            active:
              currentScreen === 'communities' ||
              currentScreen === 'community-detail' ||
              currentScreen === 'manage-community',
            onClick: () => navigateTo('communities'),
          },
          {
            id: 'items',
            label: 'Items',
            icon: Search,
            active:
              currentScreen === 'items' ||
              currentScreen === 'item-detail' ||
              currentScreen === 'create-item' ||
              currentScreen === 'edit-item',
            onClick: () => navigateTo('items'),
          },
          {
            id: 'bookings',
            label: 'Bookings',
            icon: Calendar,
            active:
              currentScreen === 'my-bookings' ||
              currentScreen === 'booking-detail' ||
              currentScreen === 'booking-request',
            onClick: () => navigateTo(user ? 'my-bookings' : 'login'),
          },
          {
            id: 'wallet',
            label: 'Wallet',
            icon: Wallet,
            active: currentScreen === 'wallet',
            onClick: () => navigateTo(user ? 'wallet' : 'login'),
          },
          {
            id: 'profile',
            label: 'Profile',
            icon: UserIcon,
            active: currentScreen === 'profile',
            onClick: () => navigateTo(user ? 'profile' : 'login'),
          },
        ].map(({ id, label, icon: Icon, active, onClick }) => (
          <button
            key={id}
            type="button"
            onClick={onClick}
            aria-current={active ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] rounded-lg transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:text-[#FFFFFF] ${
              active
                ? 'text-[#FFFFFF] font-semibold'
                : 'text-[#999999] font-medium hover:text-[#FFFFFF]'
            }`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute -top-2 left-1/2 -translate-x-1/2 w-5 h-[2px] rounded-full bg-[#FFFFFF]"
              />
            )}
            <Icon className="w-[22px] h-[22px]" strokeWidth={2} aria-hidden="true" />
            <span className="text-[11px] leading-none">{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

export function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <SocketProvider>
          <MainAppShell />
        </SocketProvider>
      </AuthProvider>
    </AppErrorBoundary>
  );
}

export default App;
