import { useCallback, useEffect, useState } from 'react';
import {
  loadPlaceHistory,
  PLACE_HISTORY_MAX,
  pushPlaceHistory,
  removePlaceHistory,
} from '../lib/placeHistory';
import type { RidePlace } from '../types';

/** Lịch sử điểm đón/đến — tối đa 10, FIFO khi thêm thứ 11, xóa từng mục. */
export function usePlaceHistory() {
  const [history, setHistory] = useState<RidePlace[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadPlaceHistory().then((list) => {
      if (!alive) return;
      setHistory(list.slice(0, PLACE_HISTORY_MAX));
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const remember = useCallback(async (place: RidePlace) => {
    const next = await pushPlaceHistory(place);
    setHistory(next);
    return next;
  }, []);

  const remove = useCallback(async (id: string) => {
    const next = await removePlaceHistory(id);
    setHistory(next);
    return next;
  }, []);

  return {
    history,
    ready,
    remember,
    remove,
    max: PLACE_HISTORY_MAX,
  };
}
