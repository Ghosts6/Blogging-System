import { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import {
  Activity,
  BookOpen,
  CircleHelp,
  FileCode2,
  Hash,
  Home,
  LayoutDashboard,
  LogOut,
  Moon,
  PenLine,
  Sun,
  UserRound,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../lib/hooks";
import { Avatar } from "./ui";
import { useFeedback } from "./Feedback";

const MAIN_NAV = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/topics", label: "Topics", icon: Hash },
  { to: "/faq", label: "FAQ", icon: CircleHelp },
];

export function Layout() {
  const location = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Sidebar />
      <div className="shell__body">
        <Topbar />
        <main id="main" className="shell__main">
          <Outlet />
        </main>
      </div>
      <TabBar />
    </div>
  );
}

function Brand() {
  return (
    <Link to="/" className="brand" aria-label="Blogging System — home">
      <span className="brand__mark" aria-hidden="true">
        <BookOpen size={16} strokeWidth={2.4} />
      </span>
      <span className="brand__name">Blogging System</span>
    </Link>
  );
}

function Sidebar() {
  const { me, loading, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const { toast } = useFeedback();
  const navigate = useNavigate();

  return (
    <aside className="sidebar" aria-label="Main navigation">
      <Brand />

      {me && (
        <Link to="/write" className="btn btn--primary btn--block sidebar__write">
          <PenLine size={16} /> New story
        </Link>
      )}

      <nav className="sidenav">
        {MAIN_NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className="sidenav__link">
            <Icon size={18} /> {label}
          </NavLink>
        ))}
        {me && (
          <>
            <p className="sidenav__heading">Your space</p>
            <NavLink to="/dashboard" className="sidenav__link">
              <LayoutDashboard size={18} /> My stories
            </NavLink>
            <NavLink to={`/u/${me.username}`} className="sidenav__link">
              <UserRound size={18} /> Profile
            </NavLink>
          </>
        )}
      </nav>

      <div className="sidebar__foot">
        <nav className="sidenav sidenav--quiet">
          <button className="sidenav__link" onClick={toggle}>
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            {theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
          <NavLink to="/status" className="sidenav__link">
            <Activity size={18} /> System status
          </NavLink>
          <a href="/api/docs" target="_blank" rel="noreferrer" className="sidenav__link">
            <FileCode2 size={18} /> API docs
          </a>
        </nav>

        {!loading &&
          (me ? (
            <div className="usercard">
              <Avatar user={me} size={34} />
              <div className="usercard__text">
                <strong>{me.first_name || me.username}</strong>
                <span>@{me.username}</span>
              </div>
              <button
                className="icon-btn icon-btn--sm"
                aria-label="Sign out"
                title="Sign out"
                onClick={async () => {
                  await logout();
                  toast("You've been signed out");
                  navigate("/");
                }}
              >
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <div className="sidebar__auth">
              <Link to="/signup" className="btn btn--primary btn--block">
                Create account
              </Link>
              <Link to="/login" className="btn btn--ghost btn--block">
                Sign in
              </Link>
            </div>
          ))}
      </div>
    </aside>
  );
}

/** Mobile only: logo, theme and account. On desktop the sidebar covers all of this. */
function Topbar() {
  const { me, loading } = useAuth();
  const { theme, toggle } = useTheme();

  return (
    <header className="topbar">
      <Brand />
      <div className="topbar__actions">
        <button
          className="icon-btn"
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          onClick={toggle}
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        {!loading &&
          (me ? (
            <Link to="/dashboard" aria-label="My stories" className="topbar__avatar">
              <Avatar user={me} size={32} />
            </Link>
          ) : (
            <Link to="/login" className="btn btn--ghost btn--sm">
              Sign in
            </Link>
          ))}
      </div>
    </header>
  );
}

function TabBar() {
  const { me } = useAuth();
  return (
    <nav className="tabbar" aria-label="Main navigation">
      <NavLink to="/" end className="tabbar__item">
        <Home size={20} />
        <span>Home</span>
      </NavLink>
      <NavLink to="/topics" className="tabbar__item">
        <Hash size={20} />
        <span>Topics</span>
      </NavLink>
      <NavLink to={me ? "/write" : "/login"} className="tabbar__item tabbar__item--primary" aria-label="New story">
        <span className="tabbar__plus">
          <PenLine size={20} />
        </span>
      </NavLink>
      <NavLink to="/faq" className="tabbar__item">
        <CircleHelp size={20} />
        <span>FAQ</span>
      </NavLink>
      <NavLink to={me ? "/dashboard" : "/login"} className="tabbar__item">
        <UserRound size={20} />
        <span>{me ? "Me" : "Sign in"}</span>
      </NavLink>
    </nav>
  );
}
