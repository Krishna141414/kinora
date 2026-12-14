// Spike C step 6: image + text embeddings for one CLIP candidate on frames of one clip.
// Returns raw embeddings; precision@5, z-scores and the unrelated-description bank are
// computed offline over all clips (scripts/lab/clip-analyze.mjs).
import {
  AutoProcessor,
  AutoTokenizer,
  CLIPTextModelWithProjection,
  CLIPVisionModelWithProjection,
  RawImage,
  SiglipTextModel,
  SiglipVisionModel,
  type Tensor,
} from '@huggingface/transformers';
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { pickDecodableTracks } from '../audio/stream';
import { labEvent } from '../bridge';
import type { SpikeContext } from './index';

const CANDIDATES = {
  // MIT
  'clip-b32': {
    id: 'Xenova/clip-vit-base-patch32',
    revision: '6b7c523703ae26e39be4b03774966f8571c7f523',
    kind: 'clip',
  },
  // apple-amlr: licence flag (V2 may be paid)
  'mobileclip2-s2': {
    id: 'plhery/mobileclip2-onnx',
    revision: 'ba95759a5bdbaca53e9111e2550a76ec09c8fd9e',
    kind: 'mobileclip',
    size: 's2',
  },
  // Apache-2.0 base (google/siglip-base-patch16-224)
  'siglip-b16': {
    id: 'Xenova/siglip-base-patch16-224',
    revision: '4649052661e53c7000355844105f8a1792088239',
    kind: 'siglip',
  },
} as const;

type Params = {
  model: keyof typeof CANDIDATES;
  device: 'webgpu' | 'wasm';
  dtype: string;
  times: number[];
  texts: string[];
  loadOnly?: boolean;
};

const rows = (t: Tensor) => {
  const [n, d] = t.dims as [number, number];
  const x = t.data as Float32Array;
  return Array.from({ length: n }, (_, i) => {
    const v = x.slice(i * d, (i + 1) * d);
    const norm = Math.hypot(...v) || 1;
    return Array.from(v, (a) => +(a / norm).toFixed(5));
  });
};

export async function clip({ file, params }: SpikeContext) {
  const p = params as unknown as Params;
  const c = CANDIDATES[p.model];
  const opts = { revision: c.revision, device: p.device, dtype: p.dtype as never };
  const mc = 'size' in c ? c.size : '';
  const t0 = performance.now();
  const [Vision, Text] =
    c.kind === 'siglip'
      ? [SiglipVisionModel, SiglipTextModel]
      : [CLIPVisionModelWithProjection, CLIPTextModelWithProjection];
  const vision = await Vision.from_pretrained(c.id, {
    ...opts,
    ...(mc && { model_file_name: `onnx/${mc}/vision_model` }),
  });
  const text = await Text.from_pretrained(c.id, {
    ...opts,
    ...(mc && { model_file_name: `onnx/${mc}/text_model` }),
  });
  const processor = await AutoProcessor.from_pretrained(c.id, {
    revision: c.revision,
    ...(mc && { config_file_name: `onnx/${mc}/preprocessor_config.json` }),
  });
  const tokenizer = await AutoTokenizer.from_pretrained(c.id, { revision: c.revision });
  const loadMs = performance.now() - t0;
  labEvent('loaded', { loadMs });
  if (p.loadOnly) {
    await Promise.all([vision.dispose(), text.dispose()]);
    return { model: p.model, loadMs, loadOnly: true };
  }
  if (!file) throw new Error('clip needs a clip');

  try {
    const t1 = performance.now();
    const tok = tokenizer(p.texts, {
      padding: c.kind === 'siglip' ? 'max_length' : true,
      truncation: true,
    });
    const tout = await text(tok);
    const textEmb = rows((tout.text_embeds ?? tout.pooler_output) as Tensor);
    const textMs = performance.now() - t1;

    const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
    const images: { t: number; emb: number[] }[] = [];
    let imageMs = 0;
    try {
      const { video } = await pickDecodableTracks(input);
      if (!video) throw new Error('No decodable video track');
      for await (const wc of new CanvasSink(video, { width: 448 }).canvasesAtTimestamps(p.times)) {
        if (!wc) continue;
        const t2 = performance.now();
        const inputs = await processor([RawImage.fromCanvas(wc.canvas)]);
        const out = await vision(inputs);
        images.push({
          t: wc.timestamp,
          emb: rows((out.image_embeds ?? out.pooler_output) as Tensor)[0]!,
        });
        imageMs += performance.now() - t2;
      }
    } finally {
      input.dispose();
    }
    return {
      model: p.model,
      device: p.device,
      dtype: p.dtype,
      loadMs,
      textMsPerQuery: textMs / p.texts.length,
      imageMsPerFrame: imageMs / (images.length || 1),
      texts: p.texts,
      textEmb,
      images,
    };
  } finally {
    await Promise.all([vision.dispose(), text.dispose()]);
  }
}
