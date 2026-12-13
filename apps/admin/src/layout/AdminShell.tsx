import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { usePermissions } from '../auth/PermissionsContext';
import {
  loadNavBadgeCounts,
  type NavBadgeCounts,
} from '../data/navBadgesApi';
import { resolvePageMeta, type AdminNavItem } from '../nav/menu';
import './AdminShell.css';

function childIsActive(pathname: string, to: string, end?: boolean): boolean {
  if (end) return pathname === to;
  return pathname === to || pathname.startsWith(`${to}/`);
}

function itemTreeActive(pathname: string, item: AdminNavItem): boolean {
  if (item.children?.length) {
    return (
      pathname === item.to ||
      pathname.startsWith(`${item.to}/`) ||
      item.children.some((c) => childIsActive(pathname, c.to, c.end))
    );
  }
  if (item.end) return pathname === item.to;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export function AdminShell() {
  const { user, signOut } = useAuth();
  const { nav: ADMIN_NAV } = usePermissions();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [badgeCounts, setBadgeCounts] = useState<NavBadgeCounts>({
    ridesWaiting: 0,
    driversReview: 0,
    restaurantsReview: 0,
    withdrawals: 0,
    disputes: 0,
    membershipPending: 0,
  });
  const meta = resolvePageMeta(pathname);

  useEffect(() => {
    // Auto-expand parents whose child is active
    const next: Record<string, boolean> = {};
    for (const group of ADMIN_NAV) {
      for (const item of group.items) {
        if (item.children?.length && itemTreeActive(pathname, item)) {
          next[item.to] = true;
        }
      }
    }
    setExpanded((prev) => ({ ...prev, ...next }));
  }, [pathname, ADMIN_NAV]);

  useEffect(() => {
    let alive = true;
    void loadNavBadgeCounts().then((counts) => {
      if (alive) setBadgeCounts(counts);
    });
    return () => {
      alive = false;
    };
  }, [pathname]);

  const display =
    user != null
      ? `${user.lastName} ${user.firstName}`.trim() || user.email || user.phone
      : 'Quản trị viên';

  function onSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const q = search.trim();
    if (!q) return;
    if (/^RF-|^GRIDE|chuyến/i.test(q)) navigate(`/rides?q=${encodeURIComponent(q)}`);
    else if (/đơn|food|FO-/i.test(q)) navigate(`/food-orders?q=${encodeURIComponent(q)}`);
    else navigate(`/riders?q=${encodeURIComponent(q)}`);
  }

  function toggleExpand(to: string) {
    setExpanded((prev) => ({ ...prev, [to]: !prev[to] }));
  }

  const hideChromeHead =
    pathname === '/' ||
    pathname === '/dispatch' ||
    pathname === '/live-map' ||
    pathname === '/rides' ||
    pathname.startsWith('/regions') ||
    pathname.startsWith('/vehicles') ||
    pathname.startsWith('/vehicle-requirements') ||
    pathname.startsWith('/riders') ||
    pathname.startsWith('/drivers') ||
    pathname.startsWith('/documents') ||
    pathname.startsWith('/reviews') ||
    pathname.startsWith('/badges') ||
    pathname.startsWith('/levels') ||
    pathname.startsWith('/food-orders') ||
    pathname.startsWith('/restaurants') ||
    pathname.startsWith('/categories') ||
    pathname.startsWith('/food-regions') ||
    pathname.startsWith('/food-delivery') ||
    pathname.startsWith('/promos') ||
    pathname.startsWith('/referrals') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/campaigns') ||
    pathname.startsWith('/finance/') ||
    pathname === '/earnings' ||
    pathname === '/driver-withdrawals' ||
    pathname === '/restaurant-withdrawals' ||
    pathname === '/finance-reports' ||
    pathname === '/wallet-ledger' ||
    pathname.startsWith('/support') ||
    pathname === '/disputes' ||
    pathname.startsWith('/website') ||
    pathname.startsWith('/team') ||
    pathname === '/audit-log' ||
    pathname === '/auditing' ||
    pathname === '/profile';

  return (
    <div className={`admin-shell${collapsed ? ' is-collapsed' : ''}`}>
      <aside className="admin-sidebar">
        <div className="brand-block">
          <div className="brand-mark">HT</div>
          {!collapsed ? (
            <div>
              <div className="brand-name">Hòa Tiến Admin</div>
              <div className="brand-sub">Quản trị vận hành</div>
            </div>
          ) : null}
          <button
            type="button"
            className="collapse-btn"
            aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? '»' : '«'}
          </button>
        </div>

        <nav className="side-nav">
          {ADMIN_NAV.map((group) => (
            <div key={group.id} className="nav-group">
              {!collapsed ? <div className="nav-group-label">{group.label}</div> : null}
              {group.items.map((item) => {
                if (item.action === 'logout') {
                  return (
                    <button
                      key={item.label}
                      type="button"
                      className="side-link side-link-btn"
                      onClick={() => void signOut()}
                    >
                      <span className="side-ico">⏻</span>
                      {!collapsed ? <span>{item.label}</span> : null}
                    </button>
                  );
                }

                const badgeCount = item.badgeKey ? badgeCounts[item.badgeKey] : 0;
                const badge = badgeCount > 0 ? badgeCount : null;

                if (item.children?.length) {
                  const open = Boolean(expanded[item.to]) || itemTreeActive(pathname, item);
                  return (
                    <div key={item.to} className="nav-parent">
                      <button
                        type="button"
                        className={`side-link side-link-btn${itemTreeActive(pathname, item) ? ' active' : ''}`}
                        onClick={() => {
                          toggleExpand(item.to);
                          if (!itemTreeActive(pathname, item)) navigate(item.to);
                        }}
                        title={item.label}
                      >
                        <span className="side-ico">•</span>
                        {!collapsed ? (
                          <>
                            <span className="side-label">{item.label}</span>
                            <span className="side-chevron">{open ? '▾' : '▸'}</span>
                          </>
                        ) : null}
                      </button>
                      {open && !collapsed ? (
                        <div className="nav-children">
                          {item.children.map((child) => (
                            <NavLink
                              key={child.to}
                              to={child.to}
                              end={Boolean(child.end)}
                              className={({ isActive }) =>
                                isActive ? 'side-link child active' : 'side-link child'
                              }
                            >
                              <span className="side-label">{child.label}</span>
                            </NavLink>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                }

                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={Boolean(item.end)}
                    className={({ isActive }) => (isActive ? 'side-link active' : 'side-link')}
                    title={item.label}
                  >
                    <span className="side-ico">•</span>
                    {!collapsed ? (
                      <>
                        <span className="side-label">{item.label}</span>
                        {badge != null ? <span className="side-badge">{badge}</span> : null}
                      </>
                    ) : null}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      <div className="admin-main">
        <header className="utility-bar">
          <form className="global-search" onSubmit={onSearchSubmit}>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm mã đơn, tài xế, quán ăn, khách hàng..."
              aria-label="Tìm kiếm toàn cục"
            />
            <button type="submit" className="btn btn-ghost search-go">
              Tìm
            </button>
          </form>
          <div className="utility-actions">
            <button type="button" className="icon-btn" aria-label="Thông báo">
              🔔
            </button>
            <div className="user-chip">
              <span className="user-avatar">{display.slice(0, 1).toUpperCase()}</span>
              <div>
                <strong>{display}</strong>
                <div className="muted" style={{ fontSize: '0.75rem' }}>
                  Quản trị viên
                </div>
              </div>
            </div>
          </div>
        </header>

        {!hideChromeHead ? (
          <div className="page-head">
            <div>
              <h1>{meta.title}</h1>
              <p className="muted">{meta.subtitle}</p>
            </div>
            <div className="page-head-actions">
              <Link to="/dispatch" className="btn">
                + Điều phối chuyến
              </Link>
              <Link to="/finance/reports" className="btn btn-ghost">
                Xem báo cáo
              </Link>
            </div>
          </div>
        ) : null}

        <main className="admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
