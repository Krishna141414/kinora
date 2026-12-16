// Own synthetic text in the shapes YouTube and subtitle files use. Never real third-party text.

/** "Show transcript" copy: timestamp line + text line. */
export const copyTwoLine = `0:00
namaste dosto aaj hum SQL joins padhenge
0:04
pehle inner join samajhte hain
0:09
inner join dono tables ki matching rows deta hai`;

/** Same-line timestamps. */
export const copySameLine = `0:00 welcome to the recursion lecture
0:05 a function that calls itself is recursive
0:12 every recursion needs a base case`;

/** Hours, and a cue whose text wraps onto a second line without a timestamp. */
export const copyHours = `59:58
so that was the heap
1:00:03
now we start graphs
and adjacency lists
1:00:10
BFS uses a queue`;

/** Chapter headings (blank line or start of file before them, a timestamp after). */
export const copyChapters = `Introduction
0:00
aaj ka topic normalization hai
0:06
redundancy kam karna goal hai

First normal form
1:30
1NF mein har cell atomic hota hai
1:41
repeating groups hata do`;

/** Blank lines between pairs, plus YouTube's spoken-duration lines in the newer panel copy. */
export const copyBlankLines = `0:00
0 seconds
binary search sorted array par chalta hai

0:07
7 seconds
mid element se compare karo

1:02
1 minute, 2 seconds
left ya right half chuno`;

/** Hinglish mixing Roman and Devanagari, m:ss timestamps. */
export const copyHinglish = `0:00
आज हम deadlock समझेंगे
0:05
deadlock tab hota hai jab do process ek dusre ka wait karte hain
0:11
इसके चार conditions हैं`;

export const srt = `1
00:00:00,000 --> 00:00:03,500
<i>Welcome</i> to the DBMS course.

2
00:00:03,500 --> 00:00:08,000
Today: keys &amp; constraints.
Primary key first.
`;

export const vtt = `WEBVTT
Kind: captions
Language: en

NOTE written by hand

intro
00:00.000 --> 00:04.000 align:start position:0%
Gradient descent <c>moves</c> downhill.

00:00:04.000 --> 00:00:09.250
The <00:00:05.000>learning rate sets the step.
`;
