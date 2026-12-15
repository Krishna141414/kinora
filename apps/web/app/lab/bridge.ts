// The page ⇄ driver contract (scripts/lab/run.mjs reads window.__lab).
import type { AdapterReport } from './gpu';

export type LabEvent = { t: number; type: string } & Record<string, unknown>;

export type LabState = {
  status: 'idle' | 'running' | 'done' | 'error';
  adapter?: AdapterReport | null;
  tipShown?: boolean;
  events: LabEvent[];
  result?: unknown;
  error?: string;
};

declare global {
  interface Window {
    __lab: LabState;
    __labStart?: (params: Record<string, unknown>) => void;
  }
}

export function lab(): LabState {
  window.__lab ??= { status: 'idle', events: [] };
  return window.__lab;
}

export function labEvent(type: string, data: Record<string, unknown> = {}): void {
  lab().events.push({ t: performance.now(), type, ...data });
}

export function labDone(result: unknown): void {
  Object.assign(lab(), { status: 'done', result });
}

export function labFail(err: unknown): void {
  Object.assign(lab(), {
    status: 'error',
    error: err instanceof Error ? `${err.message}\n${err.stack}` : String(err),
  });
}
