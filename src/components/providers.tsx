'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { BooksPayload } from '@/lib/types';

type BooksState = {
  data: BooksPayload | null;
  error: string;
  loading: boolean;
  refreshing: boolean;
  refresh: () => void;
};

const BooksContext = createContext<BooksState | null>(null);

export function useBooks(): BooksState {
  const value = useContext(BooksContext);
  if (!value) throw new Error('Books are only available inside the app shell.');
  return value;
}

export function BooksProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<BooksPayload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (fresh: boolean) => {
    if (fresh) setRefreshing(true);
    else setLoading(true);
    try {
      const response = await fetch(fresh ? '/api/books?fresh=1' : '/api/books', { cache: 'no-store' });
      if (response.status === 401) {
        window.location.href = '/login';
        return;
      }
      const body = await response.json();
      if (!response.ok || body.ok === false) throw new Error(body.error || 'Could not load the books.');
      setData(body as BooksPayload);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the books.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  return (
    <BooksContext.Provider value={{ data, error, loading, refreshing, refresh: () => void load(true) }}>
      {children}
    </BooksContext.Provider>
  );
}
