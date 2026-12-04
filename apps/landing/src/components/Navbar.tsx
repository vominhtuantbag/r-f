import { useEffect, useState } from 'react';
import { landingEnv } from '../config/env';
import { useLandingCms } from '../data/CmsContext';
import './Navbar.css';

const LINKS = [
  { href: '#dich-vu', label: 'Dịch vụ' },
  { href: '#tai-xe', label: 'Tài xế' },
  { href: '#doi-tac', label: 'Đối tác quán ăn' },
  { href: '#bang-gia', label: 'Bảng giá & Khu vực' },
] as const;

export function Navbar() {
  const { brandName } = useLandingCms();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`nav ${scrolled ? 'nav--scrolled' : ''}`}>
      <div className="container nav__inner">
        <a className="nav__brand" href="#top" aria-label={`${brandName} trang chủ`}>
          <span className="nav__mark" aria-hidden>
            H
          </span>
          <span className="nav__name">
            {brandName}
            <small>Ride &amp; Food</small>
          </span>
        </a>

        <button
          className="nav__burger"
          type="button"
          aria-expanded={open}
          aria-label="Mở menu"
          onClick={() => setOpen((v) => !v)}
        >
          <span />
          <span />
          <span />
        </button>

        <nav className={`nav__links ${open ? 'nav__links--open' : ''}`} aria-label="Chính">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href} onClick={() => setOpen(false)}>
              {link.label}
            </a>
          ))}
          <a
            className="btn btn-primary nav__cta"
            href={landingEnv.riderWebUrl}
            onClick={() => setOpen(false)}
          >
            Mở ứng dụng Web
          </a>
        </nav>
      </div>
    </header>
  );
}
