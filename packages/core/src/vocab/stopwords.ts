// Words that carry no topic (EN + Hinglish, Roman and Devanagari). Used for query coverage,
// Topic Index phrases and keyword-free checks.
const EN =
  'a an the and or but if then so of to in on at by for with from as is are was were be been being am do does did done have has had having it its this that these those there here i you he she we they me him her us them my your our their what which who whom whose when where why how all any both each few more most other some such no nor not only own same than too very can will just should now also into about over after before up down out off again further once let lets ok okay yeah right well like get got go going see say said one two'.split(
    ' ',
  );
const HINGLISH =
  'hai hain ho hota hoti hote tha thi the ka ki ke ko se me mein mai main par pe aur ya bhi to toh hi nahi nahin na ek is us ye yeh wo woh vo jo koi kuch sab ab jab tab kya kyun kaise kaha kahan yaha yahan waha wahan apna apni apne hum ham tum aap mera meri mere tera teri hamara humara unka uska iska inka raha rahe rahi gaya gayi gaye kaam kar karo karna karte karta karti kiya liye lie wala wali wale abhi phir fir bas haan han accha acha theek thik chalo'.split(
    ' ',
  );
const HINDI =
  'है हैं हो होता होती होते था थी थे का की के को से में मैं पर और या भी तो ही नहीं न एक इस उस ये यह वो वह जो कोई कुछ सब अब जब तब क्या क्यों कैसे कहाँ यहाँ वहाँ अपना अपनी अपने हम तुम आप मेरा मेरी मेरे रहा रहे रही गया गई गए कर करो करना करते करता करती किया लिए वाला वाली वाले अभी फिर बस हाँ अच्छा ठीक'.split(
    ' ',
  );

export const STOPWORDS: ReadonlySet<string> = new Set([...EN, ...HINGLISH, ...HINDI]);
