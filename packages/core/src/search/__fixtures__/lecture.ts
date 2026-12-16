// A synthetic 10-minute Hinglish DBMS lecture (own text) with slide and code on screen.
// Built so each depth label has one clear case:
//   "normalization"         → EXPLAINED (60–230 s, teach cues, slide on screen)
//   "functional dependency" → EXAMPLE   (230–320 s, example cues)
//   "group by"              → SHOWN     (code on screen at 485–515 s, never said)
//   "index"                 → MENTIONED (one line at 420 s)
// Topic t of each speech line drives its deterministic 8-dim embedding.
import { buildWindows } from '../../segment/windows';
import { cuesToSegments } from '../../segment/segments';
import { toPhoneticKey } from '../../phonetic/phonetic';
import type { FrameId, LectureId, SegmentId } from '../../types/ids';
import type { Segment, Window } from '../../types/rows';

export const LECTURE_ID = 'fixture-dbms' as LectureId;
export const DIMS = 8;
/** Topic starts (s): intro, normalization, functional dependency, joins, query, summary. */
export const TOPIC_STARTS = [0, 60, 230, 320, 470, 540];

const SPEECH: string[] = [
  'namaste dosto, aaj ke lecture mein hum database design aur joins dono padhenge.',
  'pehle thoda revision karte hain pichle lecture ka.',
  'pichli baar humne keys aur constraints dekhe the.',
  'primary key har row ko unique banati hai.',
  'foreign key do tables ko jodti hai.',
  'chalo ab aaj ka main topic shuru karte hain.',
  'normalization ka matlab hai data ki redundancy kam karna.',
  'samjho, agar ek hi data baar baar store ho raha hai to update anomaly aati hai.',
  'normalization basically tables ko chhote tables mein todna hai.',
  'yaani har table ek hi cheez ke baare mein ho.',
  'normalization ka pehla step first normal form hai, har cell atomic hota hai.',
  'matlab ek cell mein ek hi value, list nahi.',
  'normalization ka doosra step second normal form hai, partial dependency hatate hain.',
  'samajhte hain, partial dependency tab hoti hai jab non key column key ke ek part par depend kare.',
  'third normal form mein transitive dependency hatate hain.',
  'basically normalization se insert, update aur delete anomalies kam hoti hain.',
  'देखो, नॉर्मलाइज़ेशन का गोल कंसिस्टेंसी है।',
  'normalization ke baad joins ki zarurat badhti hai.',
  'isliye normalization aur performance ke beech balance chahiye.',
  'simple words mein normalization matlab clean design.',
  'BCNF normalization ka strict version hai.',
  'har determinant ek candidate key hona chahiye.',
  'zyada normalization se queries slow ho sakti hain.',
  'ab functional dependency ko example se dekhte hain.',
  'maan lo ek student table hai jisme roll number, naam aur course hai.',
  'for example roll number se naam pata chalta hai.',
  'yaani roll number determines naam, ye ek functional dependency hai.',
  'suppose course id se course ka naam milta hai.',
  'is example mein course id determines course naam.',
  "let's say do students ka same course hai, to course naam repeat hoga.",
  'is example se functional dependency clear ho gayi.',
  'aise dependencies dhundh kar hum tables todte hain.',
  'chalo ab joins par chalte hain.',
  'join do tables ki rows ko ek common column par jodta hai.',
  'inner join sirf matching rows deta hai.',
  'matlab dono tables mein value honi chahiye.',
  'left join left table ki saari rows deta hai.',
  'samjho, right side mein match na ho to null aata hai.',
  'right join iska ulta hai.',
  'full outer join dono taraf ki saari rows deta hai.',
  'basically join se normalized tables wapas jud jaate hain.',
  'self join mein table apne aap se judti hai.',
  'index ke baare mein agle lecture mein baat karenge.',
  'cross join har row ko har row se jodta hai.',
  'join condition galat ho to bahut saari rows aa jaati hain.',
  'dekho, join ka order performance par asar karta hai.',
  'yaani pehle chhoti table filter karo.',
  'ab ek query likhte hain.',
  'ye query department ke hisaab se employees ginti hai.',
  'har department ka total nikalte hain.',
  'phir result ko sort karte hain.',
  'ye output aapke screen par dikh raha hai.',
  'ab ek aur cheez note karo.',
  'query ko hamesha test karo.',
  'chalo aaj ka summary dekhte hain.',
  'humne normalization, functional dependency aur joins padhe.',
  'agli baar transactions padhenge.',
  'homework mein teen tables normalize karna.',
  'koi doubt ho to comment karo.',
  'dhanyavaad, milte hain agle lecture mein.',
];

export const SCREEN: {
  start: number;
  end: number;
  tag: 'code' | 'slide';
  text: string;
  frameId: FrameId;
}[] = [
  {
    start: 62,
    end: 100,
    tag: 'slide',
    text: 'Normalization: 1NF, 2NF, 3NF, BCNF',
    frameId: 'f-slide-1' as FrameId,
  },
  {
    start: 485,
    end: 515,
    tag: 'code',
    text: 'SELECT dept, COUNT(*) FROM staff GROUP BY dept ORDER BY dept;',
    frameId: 'f-code-1' as FrameId,
  },
];

const speech = cuesToSegments(
  SPEECH.map((text, i) => ({ start: i * 10, end: i * 10 + 10, text })),
  { lectureId: LECTURE_ID },
);
const screen: Segment[] = SCREEN.map((s, i) => ({
  id: `${LECTURE_ID}/seg/${speech.length + i}` as SegmentId,
  lectureId: LECTURE_ID,
  source: 'screen',
  tag: s.tag,
  start: s.start,
  end: s.end,
  text: s.text,
  textPhonetic: toPhoneticKey(s.text),
  lang: 'en',
  frameId: s.frameId,
}));
export const SEGMENTS: Segment[] = [...speech, ...screen];

export const topicAt = (t: number) => TOPIC_STARTS.findLastIndex((s) => t >= s);

/** Unit vector for a topic (one-hot); queries about a topic use this. */
export const topicVector = (topic: number): Float32Array => {
  const v = new Float32Array(DIMS);
  v[topic] = 1;
  return v;
};

/** Mean of the window's speech topics + small deterministic noise, normalised. */
function embed(w: Window, i: number): Float32Array {
  const v = new Float32Array(DIMS);
  for (const s of speech) if (s.start < w.end && s.end > w.start) v[topicAt(s.start)]! += 1;
  for (let d = 0; d < DIMS; d++) v[d]! += 0.05 * Math.sin(i * 7.3 + d * 1.7);
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
}

export const WINDOWS: Window[] = buildWindows(SEGMENTS, { lectureId: LECTURE_ID }).map((w, i) => ({
  ...w,
  embedding: embed(w, i),
}));
