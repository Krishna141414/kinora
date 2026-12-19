// X3 / Done-when 2: caption cues → keyword + phonetic index → All Moments, with packages/core
// (no embeddings in the lab; e5 meaning search is Phase 3/8).
import {
  type Cue,
  buildWindows,
  createLectureIndex,
  cuesToSegments,
  findMoments,
  indexWindows,
  type LectureId,
  prepareQuery,
  rankWindows,
  segmentTopics,
} from '@kinora/core';

export function buildSearch(videoId: string, cues: Cue[]) {
  const lectureId = `yt:${videoId}` as LectureId;
  const t0 = performance.now();
  const segments = cuesToSegments(cues, { lectureId });
  const windows = buildWindows(segments, { lectureId });
  const index = createLectureIndex(384);
  indexWindows(index, windows, segments);
  const topicSegments = segmentTopics(windows, { lectureId });
  const indexMs = Math.round(performance.now() - t0);
  return {
    indexMs,
    windows: windows.length,
    search(text: string) {
      const t = performance.now();
      const query = prepareQuery(text, { subject: 'general' });
      const r = findMoments({ lectureId, windows: rankWindows(index, query), segments, topicSegments, query });
      return { ...r, ms: Math.round(performance.now() - t) };
    },
  };
}
