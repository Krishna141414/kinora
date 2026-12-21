// X6: the lab's lecture store in the extension origin (the real schema is packages/db, Phase 4).
import Dexie, { type EntityTable } from 'dexie';
import type { Saved } from './search';

export const store = new Dexie('kinora-lab') as Dexie & { lectures: EntityTable<Saved, 'videoId'> };
store.version(1).stores({ lectures: 'videoId' });
