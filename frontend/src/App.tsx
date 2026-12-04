import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { FeedbackProvider } from "./components/Feedback";
import { Layout } from "./components/Layout";
import { Spinner } from "./components/ui";
import ArticlePage from "./pages/ArticlePage";
import { ForgotPassword, Login, ResetPassword, Signup } from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Editor from "./pages/Editor";
import Faq from "./pages/Faq";
import Home from "./pages/Home";
import NotFound from "./pages/NotFound";
import Profile from "./pages/Profile";
import Status from "./pages/Status";
import Topics from "./pages/Topics";

function RequireAuth({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner />;
  if (!me) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  if (loading) return <Spinner />;
  return me ? <Navigate to="/dashboard" replace /> : children;
}

export default function App() {
  return (
    <BrowserRouter>
      <FeedbackProvider>
        <AuthProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="articles/:id" element={<ArticlePage />} />
              <Route path="articles/:id/edit" element={<RequireAuth><Editor /></RequireAuth>} />
              <Route path="write" element={<RequireAuth><Editor /></RequireAuth>} />
              <Route path="u/:username" element={<Profile />} />
              <Route path="dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
              <Route path="topics" element={<Topics />} />
              <Route path="faq" element={<Faq />} />
              <Route path="status" element={<Status />} />
              <Route path="login" element={<GuestOnly><Login /></GuestOnly>} />
              <Route path="signup" element={<GuestOnly><Signup /></GuestOnly>} />
              <Route path="forgot-password" element={<ForgotPassword />} />
              <Route path="reset-password" element={<ResetPassword />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </AuthProvider>
      </FeedbackProvider>
    </BrowserRouter>
  );
}
