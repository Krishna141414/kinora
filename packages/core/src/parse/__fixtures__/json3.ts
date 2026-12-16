// json3 caption tracks in the shape YouTube's player loads (own synthetic text).

export const json3Manual = {
  wireMagic: 'pb3',
  events: [
    { tStartMs: 0, dDurationMs: 3000, segs: [{ utf8: 'Welcome to the course.' }] },
    { tStartMs: 3000, dDurationMs: 4000, segs: [{ utf8: 'Today we learn joins.' }] },
    { tStartMs: 7000, dDurationMs: 1000 },
  ],
};

/** Auto track: word pieces with offsets, newline-only append events, a rolling repeat. */
export const json3Auto = {
  events: [
    { tStartMs: 0, dDurationMs: 9000, id: 1, wpWinPosId: 1, wsWinStyleId: 1 },
    {
      tStartMs: 500,
      dDurationMs: 5000,
      wWinId: 1,
      segs: [{ utf8: 'aaj' }, { utf8: ' hum', tOffsetMs: 300 }, { utf8: ' joins', tOffsetMs: 700 }],
    },
    { tStartMs: 2900, dDurationMs: 2600, wWinId: 1, aAppend: 1, segs: [{ utf8: '\n' }] },
    {
      tStartMs: 2900,
      dDurationMs: 4000,
      wWinId: 1,
      segs: [{ utf8: 'padhenge' }, { utf8: ' [Music]', tOffsetMs: 400 }],
    },
    { tStartMs: 6900, dDurationMs: 3000, wWinId: 1, segs: [{ utf8: 'padhenge' }] },
    {
      tStartMs: 8000,
      dDurationMs: 2000,
      wWinId: 1,
      segs: [{ utf8: 'padhenge inner' }, { utf8: ' join', tOffsetMs: 200 }],
    },
  ],
};

/** Devanagari auto track, as Hindi auto-captions write English terms. */
export const json3Devanagari = {
  events: [
    {
      tStartMs: 0,
      dDurationMs: 4000,
      segs: [{ utf8: 'आज' }, { utf8: ' हम', tOffsetMs: 200 }, { utf8: ' इनहेरिटेंस', tOffsetMs: 500 }],
    },
    { tStartMs: 4000, dDurationMs: 3000, segs: [{ utf8: 'पढ़ेंगे' }] },
  ],
};

export const panelRows = [
  { time: '0:00', text: 'aaj hum stack padhenge' },
  { time: '0:06', text: 'stack LIFO hota hai' },
  { time: '1:02:03', text: 'push aur pop' },
  { time: '1:02:09', text: '' },
];
