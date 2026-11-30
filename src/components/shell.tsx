'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BooksProvider, useBooks } from './providers';
import { RoiCalculator } from './roi-calculator';

const PRIMARY = [
  { href: '/', label: 'Home' },
  { href: '/stock', label: 'Stock' },
  { href: '/upload', label: 'Upload' },
  { href: '/notes', label: 'Notes' },
];

const MORE = [
  { href: '/sales', label: 'Sales' },
  { href: '/purchases', label: 'Purchases' },
  { href: '/budget', label: 'Budget' },
  { href: '/expenses', label: 'Expenses' },
  { href: '/books', label: 'Books' },
];

const ALL = [...PRIMARY, ...MORE];

function titleFor(path: string): string {
  return ALL.find((item) => item.href === path)?.label || 'Home';
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <BooksProvider>
      <Frame>{children}</Frame>
    </BooksProvider>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const books = useBooks();
  const [more, setMore] = useState(false);
  const [calc, setCalc] = useState(false);
  const [install, setInstall] = useState(false);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const moreActive = MORE.some((item) => item.href === path);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  useEffect(() => {
    setMore(false);
  }, [path]);

  useEffect(() => {
    const closeMoreOnDesktop = () => {
      if (window.innerWidth >= 900) setMore(false);
    };
    window.addEventListener('resize', closeMoreOnDesktop);
    return () => window.removeEventListener('resize', closeMoreOnDesktop);
  }, []);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  async function installApp() {
    if (!installEvent) {
      setInstall(true);
      return;
    }
    await installEvent.prompt();
    setInstallEvent(null);
  }

  return (
    <div className="app">
      <aside className="side">
        <div className="brand">
          <img src="/icons/icon-mark.png" alt="" width={40} height={40} />
          <div>
            <strong>Wearwhile</strong>
            <span>Books and photos</span>
          </div>
        </div>
        <nav>
          {ALL.map((item) => (
            <Link key={item.href} href={item.href} className={path === item.href ? 'active' : ''}>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="side-note">
          <button className="text-button install-only" type="button" onClick={() => void installApp()}>Install app</button>
          <button className="text-button" type="button" onClick={() => void logout()}>Sign out</button>
        </div>
      </aside>
      <div className="main">
        <header className="top">
          <div>
            <p className="eyebrow">Wearwhile</p>
            <h1>{titleFor(path)}</h1>
            {books.data?.updatedLondon ? <p className="when">Updated {books.data.updatedLondon}</p> : null}
          </div>
          <div className="top-actions">
            <button className="btn" type="button" onClick={() => setCalc(true)}>ROI</button>
            <button className="btn" type="button" onClick={books.refresh} disabled={books.refreshing}>
              {books.refreshing ? 'Refreshing' : 'Refresh'}
            </button>
          </div>
        </header>
        {books.data?.demo ? <p className="sample-banner">Sample data. Connect Google to use the live books and uploader. Nothing here is real stock.</p> : null}
        {books.data?.warnings?.length ? <p className="warn">{books.data.warnings.join(' ')}</p> : null}
        <div className="content">{children}</div>
      </div>
      <nav className="tabbar">
        {PRIMARY.map((item) => (
          <Link key={item.href} href={item.href} className={path === item.href ? 'active' : ''}>{item.label}</Link>
        ))}
        <button type="button" className={moreActive ? 'active' : ''} onClick={() => setMore(true)}>More</button>
      </nav>
      {more ? (
        <>
          <button className="backdrop" type="button" aria-label="Close menu" onClick={() => setMore(false)} />
          <div className="sheet" role="dialog" aria-label="More">
            {MORE.map((item) => (
              <Link key={item.href} href={item.href}>{item.label}</Link>
            ))}
            <button className="btn install-only" type="button" onClick={() => { setMore(false); void installApp(); }}>Install app</button>
            <button className="btn" type="button" onClick={() => void logout()}>Sign out</button>
          </div>
        </>
      ) : null}
      {calc ? (
        <>
          <button className="backdrop" type="button" aria-label="Close calculator" onClick={() => setCalc(false)} />
          <div className="dialog" role="dialog" aria-label="Buy ROI calculator">
            <div className="row-between">
              <h2>Buy ROI</h2>
              <button className="icon-btn" type="button" onClick={() => setCalc(false)}>Close</button>
            </div>
            <RoiCalculator />
          </div>
        </>
      ) : null}
      {install ? (
        <>
          <button className="backdrop" type="button" aria-label="Close install help" onClick={() => setInstall(false)} />
          <div className="dialog" role="dialog" aria-label="Install Wearwhile">
            <div className="row-between">
              <h2>Install Wearwhile</h2>
              <button className="icon-btn" type="button" onClick={() => setInstall(false)}>Close</button>
            </div>
            <p>Windows, in Chrome or Edge: open the app, then choose Install app from the address bar. It pins to the taskbar with the Wearwhile icon and opens without a browser banner.</p>
            <p>iPhone: tap Share, then Add to Home Screen.</p>
            <p>Android: tap the browser menu, then Install app or Add to Home screen.</p>
          </div>
        </>
      ) : null}
    </div>
  );
}

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void> };
