import React from "react";
import { Routes, Route, useLocation, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { DataProvider } from "./contexts/DataContext";
import { SupporterProvider } from "./contexts/SupporterContext";

import Navbar from "./components/Navbar";
import GitHubReconnectBanner from "./components/GitHubReconnectBanner";
import LandingPage from "./pages/LandingPage";
import Footer from "./components/Footer";
import CookieConsent from "./components/CookieConsent";
import { Toaster } from "react-hot-toast";
import ScrollToTop from "./components/ScrollToTop";
import RouteMetaManager from "./components/RouteMetaManager";
import { consumePostLoginRedirect, isSafeInternalPath } from "./utils/postLoginRedirect";

const LoginPage = React.lazy(() => import("./pages/LoginPage"));
const BookmarksPage = React.lazy(() => import("./pages/BookmarksPage"));
const StatusPage = React.lazy(() => import("./pages/StatusPageNew"));
const ProfilePage = React.lazy(() => import("./pages/ProfilePageNew"));
const SupportPage = React.lazy(() => import("./pages/SupportPage"));
const SponsorshipPage = React.lazy(() => import("./pages/SponsorshipPage"));
const ExplorePage = React.lazy(() => import("./pages/ExplorePage"));
const GoodFirstIssuesPage = React.lazy(() => import("./pages/GoodFirstIssuesPage"));
const TermsPage = React.lazy(() => import("./pages/TermsPage"));
const PrivacyPage = React.lazy(() => import("./pages/PrivacyPage"));
const DocsPage = React.lazy(() => import("./pages/DocsPage"));
const DocsSectionPage = React.lazy(() => import("./pages/DocsSectionPage"));
const DocsArticlePage = React.lazy(() => import("./pages/DocsArticlePage"));
const TestGitHubPage = React.lazy(() => import("./pages/TestGitHubPage"));
const BadgeShowcasePage = React.lazy(() => import("./pages/BadgeShowcasePage"));
const BadgeVerificationPage = React.lazy(() => import("./pages/BadgeVerificationPage"));
const NotFoundPage = React.lazy(() => import("./pages/NotFoundPage"));
const PublicProfilePage = React.lazy(() => import("./pages/PublicProfilePage"));
const AIPage = React.lazy(() => import("./pages/AIPage"));
const ContributionBookPage = React.lazy(() => import("./pages/ContributionBookPage"));

// Route guard: redirects authenticated users to /explore (or preserved ?next= deep link)
// Used for landing page and login page — only accessible when logged out
const PublicOnlyRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (user) {
    const params = new URLSearchParams(location.search);
    const nextParam = params.get("next");
    const target =
      (nextParam && isSafeInternalPath(nextParam) ? nextParam : null) ||
      consumePostLoginRedirect() ||
      "/explore";
    return <Navigate to={target} replace />;
  }
  return children;
};

// Layout wrapper that conditionally shows Navbar/Footer
const AppLayout = ({ children }) => {
  const { user, signOut } = useAuth();
  const location = useLocation();

  // Pages with their own sidebar layout - hide global Navbar/Footer
  const dashboardPages = [
    "/explore",
    "/contribution-book",
    "/profile",
    "/bookmarks",
    "/status",
    "/docs",
    "/getting-started",
    "/terms",
    "/privacy",
    "/firstmate",
  ];
  const hideGlobalLayout = dashboardPages.some((page) =>
    location.pathname.startsWith(page),
  );

  // Also hide on login page
  const isLoginPage = location.pathname === "/login";

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      <RouteMetaManager />
      <ScrollToTop />
      {!hideGlobalLayout && !isLoginPage && <Navbar user={user} signOut={signOut} />}
      {!isLoginPage && <GitHubReconnectBanner />}
      <Toaster
        position="top-right"
        reverseOrder={false}
        toastOptions={{
          style: {
            background: "var(--bg-surface)",
            color: "var(--text-primary)",
            border: "1px solid var(--border-default)",
            borderRadius: "6px",
            fontSize: "13px",
          },
          success: {
            iconTheme: {
              primary: "var(--accent)",
              secondary: "var(--accent-ink)",
            },
          },
        }}
      />
      <div className="flex-1">{children}</div>
      {!hideGlobalLayout && !isLoginPage && <Footer />}
      <CookieConsent />
    </div>
  );
};

const App = () => {
  return (
    <AuthProvider>
      <DataProvider>
        <SupporterProvider>
          <AppLayout>
            <React.Suspense fallback={<div role="status" className="valley-wrap min-h-[60vh] py-32 text-subtle">Loading…</div>}>
              <Routes>
                <Route path="/" element={<PublicOnlyRoute><LandingPage /></PublicOnlyRoute>} />
                <Route path="/getting-started" element={<DocsPage />} />
                <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
                <Route path="/bookmarks" element={<BookmarksPage />} />
                <Route path="/contribution-book" element={<ContributionBookPage />} />
                <Route path="/status" element={<StatusPage />} />
                <Route path="/test-github" element={<TestGitHubPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/support" element={<SupportPage />} />
                <Route path="/sponsorship" element={<SponsorshipPage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/good-first-issues/:slug?" element={<GoodFirstIssuesPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/docs" element={<DocsPage />} />
                <Route path="/firstmate" element={<AIPage />} />
                <Route path="/docs/:section" element={<DocsSectionPage />} />
                <Route
                  path="/docs/:section/:article"
                  element={<DocsArticlePage />}
                />
                <Route path="/badges/:badgeId?" element={<BadgeShowcasePage />} />
                <Route path="/verify/:verificationId" element={<BadgeVerificationPage />} />
                <Route path="/u/:username" element={<PublicProfilePage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </React.Suspense>
          </AppLayout>
        </SupporterProvider>
      </DataProvider>
    </AuthProvider>
  );
};

export default App;
