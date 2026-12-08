import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

/** One polite live region for the page (scene ready, place focused, link copied). */
const Ctx = createContext<(message: string) => void>(() => undefined);

export function AnnouncerProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('');
  const announce = useCallback((m: string) => {
    setMessage('');
    queueMicrotask(() => setMessage(m));
  }, []);
  return (
    <Ctx.Provider value={announce}>
      {children}
      <div className="r3d-sr-only" aria-live="polite" data-testid="announcer">{message}</div>
    </Ctx.Provider>
  );
}

export const useAnnounce = () => useContext(Ctx);
