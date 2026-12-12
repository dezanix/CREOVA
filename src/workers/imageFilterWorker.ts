export interface FilterWorkerPayload {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  saturation: number; // -100 to 100
  grayscale: boolean;
}

self.onmessage = (event: MessageEvent<FilterWorkerPayload>) => {
  const {width, height, data, brightness, contrast, saturation, grayscale} = event.data;
  const out = new Uint8ClampedArray(data);

  const bOffset = (brightness / 100) * 255;
  const cFactor = (259 * (contrast + 255)) / (255 * (259 - contrast));
  const satFactor = 1 + saturation / 100;

  for (let i = 0; i < out.length; i += 4) {
    let r = out[i] + bOffset;
    let g = out[i + 1] + bOffset;
    let b = out[i + 2] + bOffset;

    r = cFactor * (r - 128) + 128;
    g = cFactor * (g - 128) + 128;
    b = cFactor * (b - 128) + 128;

    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (grayscale) {
      r = lum;
      g = lum;
      b = lum;
    } else if (saturation !== 0) {
      r = lum + (r - lum) * satFactor;
      g = lum + (g - lum) * satFactor;
      b = lum + (b - lum) * satFactor;
    }

    out[i] = Math.max(0, Math.min(255, r));
    out[i + 1] = Math.max(0, Math.min(255, g));
    out[i + 2] = Math.max(0, Math.min(255, b));
  }

  self.postMessage({width, height, data: out}, {transfer: [out.buffer]});
};
