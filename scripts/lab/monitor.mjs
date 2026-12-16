// Pure helpers for the /lab driver: GPU guard, nvidia-smi parsing, safety stop, gap check.

/** Krishna's rule: only numbers from the NVIDIA GPU count. Blank adapter info counts as "not NVIDIA". */
export function isNvidiaAdapter(a) {
  return !!a && /nvidia/i.test(`${a.vendor} ${a.description}`);
}

/** One line of `nvidia-smi --query-gpu=timestamp,memory.used,utilization.gpu[,temperature.gpu] --format=csv,noheader`. */
export function parseNvidiaSmiLine(line) {
  const [ts, used, util, temp] = line.split(',').map((s) => s.trim());
  const [date, time] = ts.split(' ');
  const [y, mo, d] = date.split('/').map(Number);
  const [h, mi, sec] = time.split(':');
  const [s, ms = '0'] = sec.split('.');
  return {
    t: new Date(y, mo - 1, d, +h, +mi, +s, +ms.padEnd(3, '0').slice(0, 3)).getTime(),
    usedMiB: parseInt(used, 10),
    util: parseInt(util, 10),
    ...(temp !== undefined && { tempC: parseInt(temp, 10) }),
  };
}

/**
 * Why the run must stop, or null. Defaults: 7,600 of 8,151 MiB GPU (nvidia-smi); 10 GB of
 * 15.6 GB RAM (Chrome private); 4 GB of Chrome GPU memory spilled into shared system RAM
 * (Windows "GPU Process Memory" counters: once VRAM is full a leak grows there instead).
 */
export function overLimit(sample, limits = { gpuMiB: 7600, privateMB: 10240, sharedMB: 4096 }) {
  if (sample.usedMiB > limits.gpuMiB)
    return `GPU memory ${sample.usedMiB} MiB > ${limits.gpuMiB} MiB`;
  if (sample.privateMB > limits.privateMB)
    return `Chrome RAM ${sample.privateMB} MB > ${limits.privateMB} MB`;
  if (sample.sharedMB > limits.sharedMB)
    return `Chrome GPU shared memory ${sample.sharedMB} MB > ${limits.sharedMB} MB`;
  return null;
}

/** Indexes i where times[i+1] - times[i] > maxGapMs (sleep or throttling while unattended). */
export function findGaps(times, maxGapMs = 10000) {
  const gaps = [];
  for (let i = 0; i + 1 < times.length; i++) if (times[i + 1] - times[i] > maxGapMs) gaps.push(i);
  return gaps;
}
