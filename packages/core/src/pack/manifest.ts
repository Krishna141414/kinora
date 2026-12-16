import { z } from 'zod';
import { YOUTUBE_ID } from '../types/ids';
import { CaptionTrackSchema, FileInfoSchema, SUBJECTS, TRANSCRIPT_SOURCES } from '../types/lecture';
import { isAllowedEntry } from './entries';

export const PACK_FORMAT = 1;

const ModelRef = z.object({ id: z.string().min(1), revision: z.string().min(1) });
const count = z.number().int().nonnegative();
const dim = z.number().int().positive();

/** `manifest.json` of a `.kinora` Pack, format 1 (DATABASE §6). */
export const PackManifestSchema = z
  .object({
    app: z.literal('kinora'),
    packFormat: z.literal(PACK_FORMAT),
    appVersion: z.string().min(1),
    createdAt: z.iso.datetime(),
    lecture: z.object({
      title: z.string(),
      sourceType: z.enum(['file', 'youtube', 'sample']),
      youtubeId: z.string().optional(),
      file: FileInfoSchema.pick({
        name: true,
        size: true,
        durationSec: true,
        fingerprint: true,
      }).optional(),
      transcriptSource: z.enum(TRANSCRIPT_SOURCES),
      captionTrack: CaptionTrackSchema.optional(),
      language: z.enum(['auto', 'en', 'hi']),
      subject: z.enum(SUBJECTS),
      customTerms: z.array(z.string()),
    }),
    models: z.object({ embed: ModelRef, clip: ModelRef.optional() }),
    dims: z.object({ embed: dim, clip: dim.optional() }),
    counts: z.object({ segments: count, windows: count, frames: count, topics: count }),
    /** SHA-256 (lowercase hex) of every other entry; the manifest cannot hash itself. */
    files: z.record(z.string(), z.string().regex(/^[0-9a-f]{64}$/)),
  })
  .superRefine((m, ctx) => {
    const { sourceType, youtubeId, file } = m.lecture;
    const issue = (message: string, path: (string | number)[]) =>
      ctx.addIssue({ code: 'custom', message, path });
    if (sourceType === 'youtube') {
      if (!youtubeId || !YOUTUBE_ID.test(youtubeId))
        issue('A YouTube Pack needs a valid video id.', ['lecture', 'youtubeId']);
      if (file) issue('A YouTube Pack never carries file info.', ['lecture', 'file']);
    } else {
      if (youtubeId !== undefined)
        issue('Only YouTube Packs have a video id.', ['lecture', 'youtubeId']);
      if (sourceType === 'file' && !file)
        issue('A file Pack needs file info.', ['lecture', 'file']);
    }
    for (const name of Object.keys(m.files))
      if (name === 'manifest.json' || !isAllowedEntry(name, sourceType))
        issue(`"${name}" is not allowed in this Pack.`, ['files', name]);
  });
export type PackManifest = z.infer<typeof PackManifestSchema>;
