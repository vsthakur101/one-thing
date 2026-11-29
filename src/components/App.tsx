'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useHydrated } from '@/lib/hooks';
import { useStore } from '@/lib/store';
import Backlog from './Backlog';
import Focus from './Focus';
import Today from './Today';
import Week from './Week';

type View = 'today' | 'week' | 'backlog';

export default function App() {
  const status = useHydrated();
  const [view, setView] = useState<View>('today');
  const [focusing, setFocusing] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const parked = useStore((s) => s.thoughts.length);

  useEffect(() => {
    const onErr = () => setSaveFailed(true);
    window.addEventListener('one-thing:save-error', onErr);
    return () => window.removeEventListener('one-thing:save-error', onErr);
  }, []);

  if (status === 'loading') return <div className="min-h-screen" />;

  if (status === 'error') {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Can&apos;t reach your database</h1>
        <p className="mt-3 text-sm text-muted">
          The app could not read <code>data/one-thing.db</code>. Nothing was changed. Check the terminal where the
          server is running for the error, then reload.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen px-5 pb-24 pt-8 sm:px-8">
      {saveFailed && (
        <div className="fixed inset-x-0 top-0 z-50 bg-red-500/90 px-4 py-2 text-center text-sm text-white">
          Your last change could not be saved to the database. Check that the server is still running, then reload.
        </div>
      )}
      <header className="mx-auto flex max-w-xl items-center justify-between pb-10">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber shadow-[0_0_14px_rgba(242,179,94,0.7)]" />
          <span className="text-sm font-medium tracking-tight">One Thing</span>
        </div>
        <nav className="flex gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] p-1 text-sm">
          <NavPill active={view === 'today'} onClick={() => setView('today')}>
            Today
          </NavPill>
          <NavPill active={view === 'week'} onClick={() => setView('week')}>
            Week
          </NavPill>
          <NavPill active={view === 'backlog'} onClick={() => setView('backlog')}>
            Backlog{parked > 0 ? ` · ${parked}` : ''}
          </NavPill>
        </nav>
      </header>

      <main>
        <AnimatePresence mode="wait">
          <motion.div
            key={view}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22 }}
          >
            {view === 'today' ? (
              <Today onStart={() => setFocusing(true)} />
            ) : view === 'week' ? (
              <Week />
            ) : (
              <Backlog />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <AnimatePresence>{focusing && <Focus onExit={() => setFocusing(false)} />}</AnimatePresence>
    </div>
  );
}

function NavPill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-4 py-1.5 transition ${
        active ? 'bg-white/[0.09] text-ink' : 'text-muted hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}
