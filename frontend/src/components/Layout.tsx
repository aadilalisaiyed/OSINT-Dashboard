import { useEffect, useState } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router';
import {
  LayoutDashboard,
  Plus,
  FolderSearch,
  Menu,
  X,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';
import { Logo } from './UI';
export function Layout() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, []);
  const path = useLocation().pathname;
  const title =
    path === '/dashboard'
      ? 'Overview'
      : path.endsWith('/new')
        ? 'New investigation'
        : 'Investigations';
  return (
    <div className="app-layout">
      <button
        className={'drawer-scrim ' + (open ? 'visible' : '')}
        aria-label="Close menu"
        onClick={() => setOpen(false)}
        tabIndex={open ? 0 : -1}
      />
      <aside className={'sidebar ' + (open ? 'open' : '')}>
        <div className="sidebar-logo">
          <Logo />
          <button
            className="icon-button mobile-menu"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
          >
            <X />
          </button>
        </div>
        <div className="sidebar-label">WORKSPACE</div>
        <nav>
          {[
            { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
            { to: '/investigations/new', label: 'New investigation', icon: Plus },
            { to: '/investigations', label: 'Investigations', icon: FolderSearch },
          ].map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end onClick={() => setOpen(false)}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <ShieldCheck size={20} />
          <strong>Local workspace</strong>
          <p>
            Single-user research environment.
            <br />
            Public sources, permitted scope.
          </p>
          <Link to="/">Back to AtlasOSINT</Link>
        </div>
      </aside>
      <div className="app-body">
        <header className="app-topbar">
          <div>
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              onClick={() => setOpen(true)}
            >
              <Menu />
            </button>
            <span className="breadcrumb-muted">Workspace</span>
            <ChevronRight size={14} />
            <span>{title}</span>
          </div>
          <Link to="/investigations/new" className="button small">
            <Plus size={16} />
            New investigation
          </Link>
        </header>
        <main className="app-main">
          <Outlet />
        </main>
        <div className="app-footer">
          ATLASOSINT <span>Evidence-led intelligence. Authorized research.</span>
        </div>
      </div>
    </div>
  );
}
