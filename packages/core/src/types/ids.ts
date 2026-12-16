import { z } from 'zod';

// Branded ids (CODE_STYLE §3): plain strings at runtime, distinct types at compile time.
export const LectureIdSchema = z.string().min(1).brand<'LectureId'>();
export const SegmentIdSchema = z.string().min(1).brand<'SegmentId'>();
export const WindowIdSchema = z.string().min(1).brand<'WindowId'>();
export const FrameIdSchema = z.string().min(1).brand<'FrameId'>();
export const MomentIdSchema = z.string().min(1).brand<'MomentId'>();
export const TopicSegmentIdSchema = z.string().min(1).brand<'TopicSegmentId'>();
export const TopicIdSchema = z.string().min(1).brand<'TopicId'>();

export type LectureId = z.infer<typeof LectureIdSchema>;
export type SegmentId = z.infer<typeof SegmentIdSchema>;
export type WindowId = z.infer<typeof WindowIdSchema>;
export type FrameId = z.infer<typeof FrameIdSchema>;
export type MomentId = z.infer<typeof MomentIdSchema>;
export type TopicSegmentId = z.infer<typeof TopicSegmentIdSchema>;
export type TopicId = z.infer<typeof TopicIdSchema>;

/** A YouTube video id: exactly 11 characters from YouTube's URL-safe alphabet. */
export const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
