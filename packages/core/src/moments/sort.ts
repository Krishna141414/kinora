import type { Moment } from '../types/moment';

/**
 * Best explanation first (by score; ties by time) or time order.
 * @example sortMoments(moments, 'time')
 */
export function sortMoments(moments: readonly Moment[], by: 'best' | 'time'): Moment[] {
  return [...moments].sort((a, b) =>
    by === 'best' ? b.score - a.score || a.start - b.start : a.start - b.start,
  );
}
