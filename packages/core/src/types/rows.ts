import { z } from 'zod';
import {
  FrameIdSchema,
  LectureIdSchema,
  SegmentIdSchema,
  TopicIdSchema,
  TopicSegmentIdSchema,
  WindowIdSchema,
} from './ids';

const time = z.number().finite().nonnegative();
// Any Float32Array (z.instanceof would narrow the buffer type to ArrayBuffer).
const f32 = () =>
  z.custom<Float32Array>((v) => v instanceof Float32Array, 'Expected a Float32Array');
const endAfterStart = <T extends { start: number; end: number }>(r: T) => r.end >= r.start;
const endMsg = { message: 'end is before start', path: ['end'] };

export const SOURCES = ['speech', 'screen'] as const;
export type Source = (typeof SOURCES)[number];
export const TAGS = ['said', 'code', 'slide', 'picture'] as const;
export type Tag = (typeof TAGS)[number];
export const DEPTHS = ['EXPLAINED', 'EXAMPLE', 'SHOWN', 'MENTIONED'] as const;
export type Depth = (typeof DEPTHS)[number];

/** Caption cues and ASR output become `speech` segments; OCR text becomes `screen` segments. */
export const SegmentSchema = z
  .object({
    id: SegmentIdSchema,
    lectureId: LectureIdSchema,
    source: z.enum(SOURCES),
    tag: z.enum(['said', 'code', 'slide']),
    start: time,
    end: time,
    text: z.string(),
    textPhonetic: z.string(),
    lang: z.enum(['en', 'hi', 'mixed']),
    frameId: FrameIdSchema.optional(),
    confidence: z.number().min(0).max(1).optional(),
    edited: z.boolean().optional(),
  })
  .refine(endAfterStart, endMsg);
export type Segment = z.infer<typeof SegmentSchema>;

export const WindowSchema = z
  .object({
    id: WindowIdSchema,
    lectureId: LectureIdSchema,
    start: time,
    end: time,
    segmentIds: z.array(SegmentIdSchema),
    text: z.string(),
    textPhonetic: z.string(),
    // Absent until the embed worker fills it; Packs store it in embeddings.bin, not windows.json.
    embedding: f32().optional(),
    topicSegmentId: TopicSegmentIdSchema.optional(),
  })
  .refine(endAfterStart, endMsg);
export type Window = z.infer<typeof WindowSchema>;

const OcrLineSchema = z.object({
  text: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
  conf: z.number(),
});

/** Frame metadata. The image Blobs (`thumb`, `full`) live only in `packages/db`. */
export const FrameSchema = z.object({
  id: FrameIdSchema,
  lectureId: LectureIdSchema,
  t: time,
  kind: z.enum(['code', 'slide', 'picture', 'other']),
  hash: z.string(),
  sharpness: z.number(),
  ocrText: z.string(),
  ocrLines: z.array(OcrLineSchema),
  clipEmbedding: f32().optional(),
  slideGroupId: z.string().optional(),
  isSlideKeyframe: z.union([z.literal(0), z.literal(1)]),
});
export type Frame = z.infer<typeof FrameSchema>;

export const TopicSegmentSchema = z
  .object({
    id: TopicSegmentIdSchema,
    lectureId: LectureIdSchema,
    start: time,
    end: time,
    title: z.string().optional(),
    centroid: f32(),
  })
  .refine(endAfterStart, endMsg);
export type TopicSegment = z.infer<typeof TopicSegmentSchema>;

export const TopicSchema = z.object({
  id: TopicIdSchema,
  lectureId: LectureIdSchema,
  label: z.string().min(1),
  sortKey: z.string(),
  source: z.enum(['slide', 'phrase', 'subject']),
  score: z.number(),
  occurrences: z.number().int().nonnegative(),
  moments: z.array(z.object({ start: time, end: time, depth: z.enum(DEPTHS).nullable() })),
});
export type Topic = z.infer<typeof TopicSchema>;

export const CorrectionSchema = z.object({
  id: z.string().min(1),
  lectureId: LectureIdSchema,
  segmentId: SegmentIdSchema,
  before: z.string(),
  after: z.string(),
  scope: z.enum(['one', 'all']),
  affectedSegmentIds: z.array(SegmentIdSchema),
  createdAt: time,
  undone: z.boolean().optional(),
});
export type Correction = z.infer<typeof CorrectionSchema>;
