'use client';
import { useCallback, useState } from 'react';

export type LogLevel = '' | 'ok' | 'bad';
export interface LogLine { id: number; msg: string; level: LogLevel }
export type LogFn = (msg: string, level?: LogLevel) => void;

let next = 0;
/** A short rolling log of what the console and the chain did, newest last. */
export function useLog(max = 60): { lines: LogLine[]; log: LogFn } {
  const [lines, setLines] = useState<LogLine[]>([]);
  const log = useCallback<LogFn>((msg, level = '') => setLines((l) => [...l.slice(-(max - 1)), { id: next++, msg, level }]), [max]);
  return { lines, log };
}
