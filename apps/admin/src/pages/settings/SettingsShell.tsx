import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { SETTINGS_NAV, settingsCrumbLabel } from '../../nav/settingsNav';
import '../ops/ops-shared.css';

export function SettingsShell() {
  const { pathname } = useLocation();
  const section = settingsCrumbLabel(pathname);

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/settings">Cài đặt</Link> / {section}
      </p>
      <div className="ops-title-row">
        <h1>Cài đặt hệ thống</h1>
      </div>

      <div className="settings-layout">
        <aside className="settings-nav" aria-label="Menu cài đặt">
          {SETTINGS_NAV.map((g) => (
            <div key={g.group} className="settings-nav-group">
              <div className="settings-nav-label">{g.group}</div>
              {g.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `settings-nav-item${isActive ? ' is-active' : ''}`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </aside>
        <div className="settings-outlet">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
