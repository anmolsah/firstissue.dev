import React from "react";
import { Routes, Route, useLocation, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { DataProvider } from "./contexts/DataContext";
import { SupporterProvider } from "./contexts/SupporterContext";
import LoginPage from "./pages/LoginPage";
import Navbar from "./components/Navbar";
import GitHubReconnectBanner from "./components/GitHubReconnectBanner";
import LandingPage from "./pages/LandingPage";
import BookmarksPage from "./pages/BookmarksPage";
import StatusPage from "./pages/StatusPageNew";
import ProfilePage from "./pages/ProfilePageNew";
import SupportPage from "./pages/SupportPage";
import SponsorshipPage from "./pages/SponsorshipPage";
import ExplorePage from "./pages/ExplorePage";
import GoodFirstIssuesPage from "./pages/GoodFirstIssuesPage";
import TermsPage from "./pages/TermsPage";
import PrivacyPage from "./pages/PrivacyPage";
import DocsPage from "./pages/DocsPage";
import DocsSectionPage from "./pages/DocsSectionPage";
import DocsArticlePage from "./pages/DocsArticlePage";
import TestGitHubPage from "./pages/TestGitHubPage";
import BadgeShowcasePage from "./pages/BadgeShowcasePage";
import BadgeVerificationPage from "./pages/BadgeVerificationPage";
import NotFoundPage from "./pages/NotFoundPage";
import PublicProfilePage from "./pages/PublicProfilePage";
import Footer from "./components/Footer";
import CookieConsent from "./components/CookieConsent";
import { Toaster } from "react-hot-toast";
import ScrollToTop from "./components/ScrollToTop";
import RouteMetaManager from "./components/RouteMetaManager";
import { consumePostLoginRedirect, isSafeInternalPath } from "./utils/postLoginRedirect";
import AIPage from "./pages/AIPage";
import ContributionBookPage from "./pages/ContributionBookPage";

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
          </AppLayout>
        </SupporterProvider>
      </DataProvider>
    </AuthProvider>
  );
};

export default App;
