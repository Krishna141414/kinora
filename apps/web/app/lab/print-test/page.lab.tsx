// Spike F print test (dev-only): Devanagari shaping, Roman Hinglish line breaks and code in
// Chrome's print-to-PDF. Lab only, so plain inline styles (not product UI).
export default function PrintTest() {
  return (
    <main
      style={{
        fontFamily: "'Noto Sans Devanagari', 'Nirmala UI', sans-serif",
        padding: 32,
        maxWidth: 640,
      }}
    >
      <h1>Kinora print test</h1>
      <h2>Devanagari shaping</h2>
      <p style={{ fontSize: 22 }}>कि की कु कू · र्श र्क र्म · ज़ फ़ ड़ · क्ष त्र ज्ञ श्र · द्ध द्व स्त्र</p>
      <p>रिकर्शन का बेस केस समझना ज़रूरी है, नहीं तो स्टैक ओवरफ़्लो हो जाता है।</p>
      <p>पैसे कैसे बचाएं — बहुत आसान तरीक़े, जो हर विद्यार्थी को पता होने चाहिए।</p>
      <h2>Roman Hinglish line breaks</h2>
      <p>
        Toh basically GROUP BY ka matlab hai ki hum rows ko ek column ke hisaab se group karte hain,
        aur phir har group par COUNT ya SUM jaisa aggregate function lagate hain — samajh aaya?
        Ekdum-simple-example-dekhte-hain-jismein-bahut-lamba-hyphenated-shabd-hai-taaki-break-dikhe.
      </p>
      <h2>Code</h2>
      <pre style={{ fontFamily: 'Consolas, monospace', border: '1px solid', padding: 12 }}>
        {`SELECT dept, COUNT(*) AS n\nFROM emp\nGROUP BY dept\nHAVING COUNT(*) > 5;\n\ndef fact(n):\n    return 1 if n <= 1 else n * fact(n - 1)  # बेस केस`}
      </pre>
    </main>
  );
}
