import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  fallbackCmsState,
  loadLandingCms,
  subscribeLandingCmsRefresh,
  type LandingCmsState,
} from './cms';

interface CmsContextValue extends LandingCmsState {
  loading: boolean;
  refresh: () => Promise<void>;
}

const CmsContext = createContext<CmsContextValue | null>(null);

export function CmsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LandingCmsState>(() => fallbackCmsState());
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const next = await loadLandingCms();
    setState(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
    return subscribeLandingCmsRefresh(() => {
      void refresh();
    });
  }, [refresh]);

  return (
    <CmsContext.Provider value={{ ...state, loading, refresh }}>{children}</CmsContext.Provider>
  );
}

export function useLandingCms(): CmsContextValue {
  const ctx = useContext(CmsContext);
  if (!ctx) throw new Error('useLandingCms phải nằm trong CmsProvider');
  return ctx;
}
