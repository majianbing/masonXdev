'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import type { OperationEvent } from '@mxdev/types';

interface LiveLogStreamProps {
  events: OperationEvent[];
  connected: boolean;
  reconnecting: boolean;
  error: string | null;
}

function getLogClass(line: string): string {
  const l = line.toLowerCase();
  if (l.includes('error') || l.includes('failed')) return 'log-line-error';
  if (l.includes('warn'))  return 'log-line-warn';
  if (l.includes('apply complete') || l.includes('creation complete') || l.includes('complete')) return 'log-line-success';
  if (l.startsWith('#') || l.startsWith('terraform') || l.startsWith('ansible')) return 'log-line-dim';
  return 'log-line-info';
}

export function LiveLogStream({ events, connected, reconnecting, error }: LiveLogStreamProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [events.length]);

  const logLines = events.filter((e) => e.type === 'log');
  const stepEvents = events.filter((e) => e.type === 'step.started' || e.type === 'step.completed' || e.type === 'step.failed');

  return (
    <div className="space-y-2">
      {/* Status bar */}
      <div className="flex items-center gap-2 text-[11px]">
        {connected ? (
          <span className="flex items-center gap-1.5 text-green-400">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            Live
          </span>
        ) : reconnecting ? (
          <span className="text-yellow-400">Reconnecting…</span>
        ) : error ? (
          <span className="text-red-400">{error}</span>
        ) : (
          <span className="text-gray-600">Stream closed</span>
        )}
        <span className="text-gray-700">{logLines.length} lines</span>
      </div>

      {/* Step events */}
      {stepEvents.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {stepEvents.map((e, i) => {
            const step = e.payload['step'] as string | undefined ?? 'unknown';
            const isDone = e.type === 'step.completed';
            const isFail = e.type === 'step.failed';
            return (
              <span key={i} className={cn(
                'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border',
                isDone ? 'bg-green-950 text-green-400 border-green-900' :
                isFail ? 'bg-red-950 text-red-400 border-red-900' :
                         'bg-blue-950 text-blue-400 border-blue-900',
              )}>
                {step}
                {isDone && ' ✓'}
                {isFail && ' ✗'}
              </span>
            );
          })}
        </div>
      )}

      {/* Log output */}
      <div className="log-container rounded-lg border border-gray-800 bg-gray-950 p-3 font-mono text-[11px] leading-5 h-80 overflow-y-auto">
        {logLines.length === 0 ? (
          <span className="text-gray-700">Waiting for output…</span>
        ) : (
          logLines.map((e, i) => {
            const msg = (e.payload['message'] as string | undefined) ?? '';
            return (
              <div key={i} className={cn('whitespace-pre-wrap break-all', getLogClass(msg))}>
                {msg}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
