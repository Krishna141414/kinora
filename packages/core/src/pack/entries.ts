import type { SOURCE_TYPES } from '../types/lecture';

export type PackSourceType = Exclude<(typeof SOURCE_TYPES)[number], 'pack'>;

export const PACK_FILES = [
  'manifest.json',
  'segments.json',
  'windows.json',
  'embeddings.bin',
  'frames.json',
  'clip.bin',
  'topicSegments.json',
  'topics.json',
  'corrections.json',
] as const;

const NAMES = new Set<string>(PACK_FILES);
/** Media is per frame and file Packs only: YouTube Packs never carry pictures of the video. */
const MEDIA = /^(?:thumbs\/[A-Za-z0-9_-]{1,64}\.webp|slides\/[A-Za-z0-9_-]{1,64}\.jpg)$/;

/**
 * Allowlist for zip entry names (DATABASE §6 step 2). The strict patterns leave no room for
 * `..`, absolute paths, drive letters, backslashes or nested folders.
 * @example isAllowedEntry('thumbs/f1.webp', 'youtube') // false
 */
export function isAllowedEntry(name: string, sourceType: PackSourceType): boolean {
  return NAMES.has(name) || (sourceType !== 'youtube' && MEDIA.test(name));
}
