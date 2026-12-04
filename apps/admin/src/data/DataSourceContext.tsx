import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  adminBackendLabelVi,
  adminUsesLocalPersist,
  adminUsesSupabase,
  getAdminBackendKind,
  type AdminBackendKind,
} from '../lib/adminDataMode';

export interface DataSourceState {
  backend: AdminBackendKind;
  usesSample: boolean;
  usesSupabase: boolean;
  usesLocalPersist: boolean;
  backendLabel: string;
}

const DataSourceContext = createContext<DataSourceState | null>(null);

export function DataSourceProvider({ children }: { children: ReactNode }) {
  const [backend, setBackend] = useState<AdminBackendKind>(() => getAdminBackendKind());

  useEffect(() => {
    setBackend(getAdminBackendKind());
    // Clear legacy sample-mode flag if present
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('hoatien-admin-data-view');
    }
  }, []);

  const value: DataSourceState = {
    backend,
    usesSample: false,
    usesSupabase: adminUsesSupabase(),
    usesLocalPersist: adminUsesLocalPersist(),
    backendLabel: adminBackendLabelVi(),
  };

  return <DataSourceContext.Provider value={value}>{children}</DataSourceContext.Provider>;
}

export function useDataSource(): DataSourceState {
  const ctx = useContext(DataSourceContext);
  if (!ctx) throw new Error('useDataSource phải nằm trong DataSourceProvider');
  return ctx;
}
