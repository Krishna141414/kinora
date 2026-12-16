// One-off dev step: builds packages/core/vocab/medical-physio.json from MeSH (NLM) through the
// free lookup API at id.nlm.nih.gov. The app never calls NLM. Run: npx tsx packages/core/scripts/build-mesh-vocab.ts
import { writeFileSync } from 'node:fs';

const YEAR = '2026'; // current MeSH year served by the API on 2026-12-16 (2027 not yet)
const API = 'https://id.nlm.nih.gov/mesh/lookup';

// Anatomy, physiology, conditions and therapies a physiotherapy/medical student meets.
const DESCRIPTORS = [
  // musculoskeletal anatomy
  'Anterior Cruciate Ligament',
  'Posterior Cruciate Ligament',
  'Medial Collateral Ligament, Knee',
  'Knee Joint',
  'Menisci, Tibial',
  'Patella',
  'Femur',
  'Tibia',
  'Fibula',
  'Hip Joint',
  'Pelvis',
  'Acetabulum',
  'Shoulder Joint',
  'Rotator Cuff',
  'Scapula',
  'Clavicle',
  'Humerus',
  'Elbow Joint',
  'Radius',
  'Ulna',
  'Wrist Joint',
  'Carpal Bones',
  'Fingers',
  'Thumb',
  'Ankle Joint',
  'Achilles Tendon',
  'Calcaneus',
  'Metatarsal Bones',
  'Cervical Vertebrae',
  'Thoracic Vertebrae',
  'Lumbar Vertebrae',
  'Sacrum',
  'Coccyx',
  'Intervertebral Disc',
  'Spinal Cord',
  'Spinal Nerves',
  'Brachial Plexus',
  'Lumbosacral Plexus',
  'Sciatic Nerve',
  'Femoral Nerve',
  'Median Nerve',
  'Ulnar Nerve',
  'Radial Nerve',
  'Peroneal Nerve',
  'Quadriceps Muscle',
  'Hamstring Muscles',
  'Abdominal Muscles',
  'Diaphragm',
  'Intercostal Muscles',
  'Pectoralis Muscles',
  'Psoas Muscles',
  'Paraspinal Muscles',
  'Deltoid Muscle',
  'Muscle, Skeletal',
  'Tendons',
  'Ligaments, Articular',
  'Cartilage, Articular',
  'Synovial Membrane',
  'Fascia',
  'Bursa, Synovial',
  'Temporomandibular Joint',
  'Sternum',
  'Ribs',
  // physiology
  'Muscle Contraction',
  'Isometric Contraction',
  'Isotonic Contraction',
  'Muscle Strength',
  'Muscle Tonus',
  'Muscle Spasticity',
  'Muscle Fatigue',
  'Reflex, Stretch',
  'Proprioception',
  'Posture',
  'Gait',
  'Postural Balance',
  'Range of Motion, Articular',
  'Motor Neurons',
  'Neuromuscular Junction',
  'Action Potentials',
  'Heart Rate',
  'Blood Pressure',
  'Vital Capacity',
  'Oxygen Consumption',
  'Muscular Atrophy',
  'Biomechanical Phenomena',
  'Kinesiology, Applied',
  'Activities of Daily Living',
  'Pain',
  'Inflammation',
  'Edema',
  // conditions
  'Osteoarthritis',
  'Osteoarthritis, Knee',
  'Arthritis, Rheumatoid',
  'Low Back Pain',
  'Neck Pain',
  'Sciatica',
  'Spondylosis',
  'Scoliosis',
  'Kyphosis',
  'Lordosis',
  'Intervertebral Disc Displacement',
  'Carpal Tunnel Syndrome',
  'Tendinopathy',
  'Bursitis',
  'Shoulder Impingement Syndrome',
  'Rotator Cuff Injuries',
  'Anterior Cruciate Ligament Injuries',
  'Tennis Elbow',
  'Fasciitis, Plantar',
  'Ankle Injuries',
  'Sprains and Strains',
  'Fractures, Bone',
  'Osteoporosis',
  'Stroke',
  'Hemiplegia',
  'Paraplegia',
  'Quadriplegia',
  'Cerebral Palsy',
  'Parkinson Disease',
  'Multiple Sclerosis',
  'Spinal Cord Injuries',
  'Bell Palsy',
  'Muscular Dystrophies',
  'Spondylitis, Ankylosing',
  'Gout',
  'Fibromyalgia',
  'Contracture',
  'Amputation, Surgical',
  'Lymphedema',
  'Bursitis',
  'Torticollis',
  'Flatfoot',
  'Hallux Valgus',
  'Genu Valgum',
  'Genu Varum',
  // assessment and therapy
  'Physical Therapy Modalities',
  'Exercise Therapy',
  'Transcutaneous Electric Nerve Stimulation',
  'Electric Stimulation Therapy',
  'Ultrasonic Therapy',
  'Cryotherapy',
  'Musculoskeletal Manipulations',
  'Massage',
  'Traction',
  'Orthotic Devices',
  'Splints',
  'Crutches',
  'Wheelchairs',
  'Rehabilitation',
  'Hydrotherapy',
  'Muscle Stretching Exercises',
  'Resistance Training',
  'Plyometric Exercise',
  'Breathing Exercises',
  'Arthrometry, Articular',
  'Electromyography',
  'Neurologic Examination',
  'Occupational Therapy',
  'Exercise',
];

// Standard clinical abbreviations that MeSH has no entry term for. Kept apart and labelled so
// the list stays honest about what came from MeSH (DECISIONS 2026-12-16; Krishna to confirm).
const CURATED_ABBREVIATIONS: Record<string, string[]> = {
  ACL: ['anterior cruciate ligament'],
  PCL: ['posterior cruciate ligament'],
  MCL: ['medial collateral ligament'],
  ROM: ['range of motion'],
  MMT: ['manual muscle testing'],
};

type Hit = { resource: string; label: string };
const get = async <T>(url: string): Promise<T> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return (await r.json()) as T;
};
// MeSH labels are often inverted ("Range of Motion, Articular"); speech isn't.
// Uninverted ("Articular Range of Motion"), or the head alone when MeSH lists it ("Range of Motion").
const natural = (label: string, entries: string[]) => {
  if (!label.includes(',')) return label;
  const head = label.split(', ')[0]!;
  return entries.includes(head) ? head : label.split(', ').reverse().join(' ');
};

const terms: string[] = [];
const meshIds: Record<string, string> = {};
const abbreviations: Record<string, string[]> = {};
const missing: string[] = [];
for (const label of [...new Set(DESCRIPTORS)]) {
  const [hit] = await get<Hit[]>(
    `${API}/descriptor?label=${encodeURIComponent(label)}&match=exact&limit=1&year=${YEAR}`,
  );
  if (!hit) {
    missing.push(label);
    continue;
  }
  const ui = hit.resource.split('/').pop()!;
  const details = await get<{ terms: { label: string }[] }>(
    `${API}/details?descriptor=${ui}&year=${YEAR}`,
  );
  const entries = details.terms.map((t) => t.label);
  const term = natural(hit.label, entries);
  if (terms.some((t) => t.toLowerCase() === term.toLowerCase())) continue;
  terms.push(term);
  meshIds[term] = ui;
  for (const e of entries)
    if (/^[A-Z][A-Z0-9]{1,5}$/.test(e)) (abbreviations[e] ??= []).push(term.toLowerCase());
}

const file = {
  subject: 'medical-physio',
  status: 'sourced',
  source: {
    name: 'Medical Subject Headings (MeSH), U.S. National Library of Medicine',
    version: YEAR,
    licence:
      'Courtesy of the U.S. National Library of Medicine. MeSH is used under the NLM Terms and Conditions (free use, attribution, no endorsement implied).',
    url: 'https://www.nlm.nih.gov/mesh/',
  },
  terms,
  meshIds,
  abbreviations,
  abbreviationsCurated: CURATED_ABBREVIATIONS,
};
writeFileSync(
  new URL('../vocab/medical-physio.json', import.meta.url),
  JSON.stringify(file, null, 2) + '\n',
);
console.log(
  `MeSH ${YEAR}: ${terms.length} terms, ${Object.keys(abbreviations).length} MeSH abbreviations`,
);
console.log(`not found (${missing.length}): ${missing.join(' | ')}`);
