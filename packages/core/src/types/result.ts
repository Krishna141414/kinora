// One error map for the UI and Report a problem (ARCHITECTURE §14).
export const ERROR_CODES = [
  'E_CODEC_UNSUPPORTED',
  'E_FILE_TOO_LONG',
  'E_MODEL_DOWNLOAD',
  'E_WEBGPU_LOST',
  'E_OUT_OF_MEMORY',
  'E_STORAGE_QUOTA',
  'E_PACK_INVALID',
  'E_YT_LINK',
  'E_TRANSCRIPT_PARSE',
  'E_YT_NO_CAPTIONS',
  'E_YT_CAPTIONS_READ',
  'E_LISTEN_PERMISSION',
  'E_RELINK_MISMATCH',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** An expected failure. `at` points into the input (line number, caption event index). */
export type KinoraError = { code: ErrorCode; message: string; at?: number; cause?: unknown };

export type Result<T, E extends KinoraError = KinoraError> =
  { ok: true; value: T } | { ok: false; error: E };

/** @example ok(cues) */
export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });

/** @example err('E_TRANSCRIPT_PARSE', 'No timestamps found', { at: 3 }) */
export const err = (
  code: ErrorCode,
  message: string,
  extra: { at?: number; cause?: unknown } = {},
): Result<never> => ({ ok: false, error: { code, message, ...extra } });
