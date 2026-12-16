import { z } from 'zod';
import { ERROR_CODES } from './result';
import { LectureIdSchema, YOUTUBE_ID } from './ids';

export const SOURCE_TYPES = ['file', 'youtube', 'sample', 'pack'] as const;
export const TRANSCRIPT_SOURCES = ['asr', 'captions', 'listen', 'paste'] as const;
export const SUBJECTS = ['general', 'sql', 'dsa', 'webdev', 'ml-ai', 'medical-physio'] as const;
export type Subject = (typeof SUBJECTS)[number];

const ModelRefSchema = z.object({ id: z.string().min(1), revision: z.string().min(1) });
const nonNeg = z.number().finite().nonnegative();

export const FileInfoSchema = z.object({
  name: z.string(),
  size: nonNeg,
  lastModified: nonNeg,
  type: z.string(),
  durationSec: nonNeg,
  fingerprint: z.string().min(1),
});

export const CaptionTrackSchema = z.object({
  lang: z.string().min(1),
  kind: z.enum(['manual', 'auto']),
  translated: z.boolean(),
  label: z.string(),
});

const RangeSchema = z
  .tuple([nonNeg, nonNeg])
  .refine(([a, b]) => b >= a, { message: 'Range ends before it starts' });

/** A row of the `lectures` table (DATABASE §2.1). */
export const LectureSchema = z
  .object({
    id: LectureIdSchema,
    title: z.string(),
    sourceType: z.enum(SOURCE_TYPES),
    youtubeId: z.string().optional(),
    transcriptSource: z.enum(TRANSCRIPT_SOURCES),
    captionTrack: CaptionTrackSchema.optional(),
    listenedRanges: z.array(RangeSchema).optional(),
    file: FileInfoSchema.optional(),
    durationSec: nonNeg,
    language: z.enum(['auto', 'en', 'hi']),
    subject: z.enum(SUBJECTS),
    customTerms: z.array(z.string()),
    tier: z.enum(['fast', 'accurate']),
    // Caption and paste lectures have no asr/vad/ocr models.
    models: z.object({
      asr: ModelRefSchema.optional(),
      vad: ModelRefSchema.optional(),
      embed: ModelRefSchema,
      clip: ModelRefSchema.optional(),
      ocr: ModelRefSchema.optional(),
    }),
    features: z.object({ screenText: z.boolean(), pictures: z.boolean() }),
    status: z.enum(['queued', 'processing', 'paused', 'ready', 'error']),
    progress: z.object({ stage: z.string(), processedSec: nonNeg, totalSec: nonNeg }),
    stats: z.object({
      speechSec: nonNeg,
      silenceSkippedSec: nonNeg,
      framesSampled: nonNeg,
      framesKept: nonNeg,
      ocrFrames: nonNeg,
      rtf: nonNeg,
    }),
    error: z.object({ code: z.enum(ERROR_CODES), message: z.string() }).optional(),
    pack: z
      .object({
        importedAt: nonNeg,
        packFormat: z.number().int().positive(),
        appVersion: z.string(),
      })
      .optional(),
    createdAt: nonNeg,
    updatedAt: nonNeg,
  })
  .superRefine((l, ctx) => {
    if (l.sourceType === 'youtube') {
      if (!l.youtubeId || !YOUTUBE_ID.test(l.youtubeId))
        ctx.addIssue({
          code: 'custom',
          path: ['youtubeId'],
          message: 'A YouTube lecture needs an 11-character video id',
        });
      // YouTube lectures hold the index + video id only, never media or a file (DATABASE §6).
      if (l.file)
        ctx.addIssue({ code: 'custom', path: ['file'], message: 'A YouTube lecture has no file' });
    }
    if (l.sourceType === 'file' && !l.file)
      ctx.addIssue({
        code: 'custom',
        path: ['file'],
        message: 'A file lecture needs its file details',
      });
  });
export type Lecture = z.infer<typeof LectureSchema>;
