/**
 * Node demo (Phase 2 Done-when): index the synthetic fixture lecture and print All Moments for an
 * English, a Hinglish (Roman) and a Devanagari query. Keyword-only: no model runs in Node here.
 * Run: npm run core:demo
 */
import {
  createLectureIndex,
  findMoments,
  indexWindows,
  prepareQuery,
  rankWindows,
  segmentTopics,
  shortClock,
} from '../src/index';
import { DIMS, LECTURE_ID, SEGMENTS, WINDOWS } from '../src/search/__fixtures__/lecture';

const index = createLectureIndex(DIMS);
indexWindows(index, WINDOWS, SEGMENTS);
const topicSegments = segmentTopics(WINDOWS, { lectureId: LECTURE_ID });
console.log(
  `Fixture: ${SEGMENTS.length} segments, ${WINDOWS.length} windows, ${topicSegments.length} topics\n`,
);

for (const text of ['normalization', 'joins kaise kaam karte hain', 'इंडेक्स']) {
  const query = prepareQuery(text, { subject: 'sql' });
  const { moments, missingWords } = findMoments({
    lectureId: LECTURE_ID,
    windows: rankWindows(index, query),
    segments: SEGMENTS,
    topicSegments,
    query,
  });
  console.log(
    `"${text}" → ${moments.length} moments${missingWords.length ? ` (not found: ${missingWords.join(', ')})` : ''}`,
  );
  for (const m of moments)
    console.log(
      `  ${shortClock(m.start)}–${shortClock(m.end)}  ${(m.depth ?? '—').padEnd(9)} [${m.tags.join(',')}]  ${m.preview.text.slice(0, 70)}`,
    );
  console.log();
}
