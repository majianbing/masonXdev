'use client';

import { useEffect, useReducer, useRef, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import type { Operation, OperationEvent, OperationStatus } from '@mxdev/types';
import { API_BASE, SSE_RETRY_BASE_MS, SSE_RETRY_MAX_MS, SSE_MAX_ATTEMPTS } from '@/lib/constants';

const TERMINAL_STATUSES: OperationStatus[] = ['completed', 'failed', 'rolled_back'];

type EventsAction =
  | { type: 'ADD'; event: OperationEvent }
  | { type: 'RESET' };

function eventsReducer(state: OperationEvent[], action: EventsAction): OperationEvent[] {
  switch (action.type) {
    case 'ADD':   return [...state, action.event];
    case 'RESET': return [];
  }
}

export interface UseOperationReturn {
  operation: Operation | undefined;
  events: OperationEvent[];
  connected: boolean;
  reconnecting: boolean;
  error: string | null;
}

export function useOperation(operationId: string): UseOperationReturn {
  const { data: operation, mutate } = useSWR<Operation>(
    `/operations/${operationId}`,
    { refreshInterval: 0 },
  );

  const [events, dispatch] = useReducer(eventsReducer, []);
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attemptsRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!operationId) return;

    // Don't open SSE if operation is already in a terminal state
    if (operation && TERMINAL_STATUSES.includes(operation.status)) return;

    function connect() {
      const token = typeof window !== 'undefined'
        ? localStorage.getItem('mxdev_token')
        : null;
      const url = `${API_BASE}/operations/${operationId}/events${token ? `?token=${token}` : ''}`;
      const es = new EventSource(url);
      esRef.current = es;

      es.onopen = () => {
        setConnected(true);
        setReconnecting(false);
        setError(null);
        attemptsRef.current = 0;
      };

      es.onmessage = (e: MessageEvent<string>) => {
        let event: OperationEvent;
        try {
          event = JSON.parse(e.data) as OperationEvent;
        } catch {
          return;
        }

        dispatch({ type: 'ADD', event });

        if (event.type === 'operation.completed' || event.type === 'operation.failed') {
          es.close();
          setConnected(false);
          void mutate();
        }

        if (event.type === 'operation.awaiting_approval') {
          void mutate();
        }
      };

      es.onerror = () => {
        es.close();
        setConnected(false);

        attemptsRef.current++;
        if (attemptsRef.current >= SSE_MAX_ATTEMPTS) {
          setError('Lost connection to operation stream. Refresh to retry.');
          return;
        }

        const delay = Math.min(
          SSE_RETRY_BASE_MS * 2 ** (attemptsRef.current - 1),
          SSE_RETRY_MAX_MS,
        );
        setReconnecting(true);
        retryTimerRef.current = setTimeout(connect, delay);
      };
    }

    connect();

    return () => {
      esRef.current?.close();
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [operationId, operation?.status, mutate]);

  return { operation, events, connected, reconnecting, error };
}
