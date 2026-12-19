import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { listPrealerts, replyPrealert, type Decision, type Prealert } from '@/shared/api';
import type { ReplyNote } from '../types';

const POLL_MS = 5000;

export function useInbox(hospitalId: string) {
  const [items, setItems] = useState<Prealert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replying, setReplying] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, ReplyNote>>({});
  const idRef = useRef(hospitalId);
  idRef.current = hospitalId;

  const load = useCallback(async () => {
    const id = idRef.current;
    try {
      const res = await listPrealerts(id);
      if (idRef.current === id) {
        setItems(res.prealerts);
        setError(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load pre-alerts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    setItems([]);
    load();
  }, [hospitalId, load]);

  // Poll every 5 seconds only while the tab is focused.
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, POLL_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  const reply = useCallback(
    async (id: string, decision: Decision) => {
      setReplying(id);
      try {
        const res = await replyPrealert(id, decision);
        setNotes((n) => ({ ...n, [id]: { prealertId: id, decision, change: res.ledger } }));
        await load();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not send the reply.');
      } finally {
        setReplying(null);
      }
    },
    [load],
  );

  return { items, loading, error, replying, notes, reply, reload: load };
}
