// X3 / Done-when 2 / X6: caption cues → keyword + phonetic index → All Moments, with packages/core
// (no embeddings in the lab; e5 meaning search is Phase 3/8).
import {
  type Cue,
  buildWindows,
  createLectureIndex,
  cuesToSegments,
  findMoments,
  indexWindows,
  type LectureId,
  type LectureIndex,
  prepareQuery,
  rankWindows,
  restoreIndex,
  type Segment,
  segmentTopics,
  serialiseIndex,
  type TopicSegment,
} from '@kinora/core';

export type Saved = { videoId: string; segments: Segment[]; topicSegments: TopicSegment[]; snapshot: string };

function searcher(videoId: string, index: LectureIndex, segments: Segment[], topicSegments: TopicSegment[]) {
  const lectureId = `yt:${videoId}` as LectureId;
  return (text: string) => {
    const t = performance.now();
    const query = prepareQuery(text, { subject: 'general' });
    const r = findMoments({ lectureId, windows: rankWindows(index, query), segments, topicSegments, query });
    return { ...r, ms: Math.round(performance.now() - t) };
  };
}

export function buildSearch(videoId: string, cues: Cue[]) {
  const lectureId = `yt:${videoId}` as LectureId;
  const t0 = performance.now();
  const segments = cuesToSegments(cues, { lectureId });
  const windows = buildWindows(segments, { lectureId });
  const index = createLectureIndex(384);
  indexWindows(index, windows, segments);
  const topicSegments = segmentTopics(windows, { lectureId });
  return {
    indexMs: Math.round(performance.now() - t0),
    windows: windows.length,
    search: searcher(videoId, index, segments, topicSegments),
    save: async (): Promise<Saved> => ({ videoId, segments, topicSegments, snapshot: await serialiseIndex(index) }),
  };
}

/** A saved lecture back to a search function; null if the snapshot is damaged. */
export async function openSaved(s: Saved) {
  const index = await restoreIndex(s.snapshot);
  return index ? searcher(s.videoId, index, s.segments, s.topicSegments) : null;
}
