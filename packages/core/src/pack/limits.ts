const MB = 1024 * 1024;

/** Import guards (DATABASE §6 step 1): per entry, total uncompressed, entry count, zip-bomb ratio. */
export const PACK_LIMITS = {
  fileBytes: 300 * MB,
  totalBytes: 400 * MB,
  entries: 5000,
  maxRatio: 100,
} as const;
