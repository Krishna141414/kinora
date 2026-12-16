// The fixture lecture as a YouTube caption lecture: speech only, no frames or screen text.
import { createLectureIndex, indexWindows } from '../../search/lecture-index';
import { buildWindows } from '../../segment/windows';
import { segmentTopics } from '../../topics/segment-topics';
import { DIMS, LECTURE_ID, SEGMENTS, WINDOWS } from '../../search/__fixtures__/lecture';

export const CAPTION_SEGMENTS = SEGMENTS.filter((s) => s.source === 'speech');
const embedding = new Map(WINDOWS.map((w) => [w.start, w.embedding]));
export const CAPTION_WINDOWS = buildWindows(CAPTION_SEGMENTS, { lectureId: LECTURE_ID }).map(
  (w) => ({
    ...w,
    embedding: embedding.get(w.start),
  }),
);
export const CAPTION_TOPICS = segmentTopics(CAPTION_WINDOWS, { lectureId: LECTURE_ID });
export const captionIndex = () => {
  const index = createLectureIndex(DIMS);
  indexWindows(index, CAPTION_WINDOWS, CAPTION_SEGMENTS);
  return index;
};
