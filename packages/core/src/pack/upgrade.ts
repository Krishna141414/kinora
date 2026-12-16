import { err, ok, type Result } from '../types/result';
import { PACK_FORMAT, PackManifestSchema, type PackManifest } from './manifest';

/**
 * Any manifest → the current format. Format 1 is current, so it only validates; a future format 2
 * adds a `1 → 2` converter here plus a format-1 fixture Pack (DATABASE §6 versioning rule).
 */
export function upgradeManifest(raw: unknown): Result<PackManifest> {
  const format =
    typeof raw === 'object' && raw !== null
      ? (raw as { packFormat?: unknown }).packFormat
      : undefined;
  if (typeof format !== 'number' || !Number.isInteger(format) || format < 1)
    return err('E_PACK_INVALID', 'This is not a Kinora Pack (no valid packFormat).');
  if (format > PACK_FORMAT)
    return err('E_PACK_INVALID', 'This Pack was made by a newer Kinora. Update Kinora to open it.');
  const parsed = PackManifestSchema.safeParse(raw);
  if (!parsed.success)
    return err('E_PACK_INVALID', 'The Pack manifest is damaged.', { cause: parsed.error.issues });
  return ok(parsed.data);
}
