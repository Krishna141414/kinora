import { z } from 'zod';
import { SUBJECTS } from './lecture';

const sys3 = z.enum(['system', 'on', 'off']);

/** Known `settings` keys (DATABASE §2.1). Key/value storage, so new keys need no migration. */
export const SettingsSchema = z.object({
  theme: z.enum(['system', 'light', 'dark']),
  reduceTransparency: sys3,
  reduceMotion: sys3,
  tierOverride: z.enum(['fast', 'accurate']).nullable(),
  defaultLanguage: z.enum(['auto', 'en', 'hi']),
  defaultSubject: z.enum(SUBJECTS),
  notifyWhenDone: z.boolean(),
  keepAwake: z.boolean(),
  analyticsOptOut: z.boolean(),
  mobileModelConsent: z.boolean(),
  onboardingSeen: z.boolean(),
  momentsSort: z.enum(['best', 'time']),
});
export type Settings = z.infer<typeof SettingsSchema>;
