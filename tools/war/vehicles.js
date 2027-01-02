// Reconstruct the original, delta-encoded Three.js attributes on the loader
// worker. A desktop request includes LOD 0 plus the two shared LODs.
async function unpackVehicle({b, tail}) {
  async function unpack(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const raw = new Uint8Array(await new Response(stream).arrayBuffer());
    const start = 4 + new DataView(raw.buffer).getUint32(0, true);
    const meta = JSON.parse(new TextDecoder().decode(raw.subarray(4,start)));
    let at = start;
    for (const lod of meta.lods) {
      if (at === raw.length) break;
      for (const key of ['pos','nrm','uv','id','belt','idx']) {
        if (!lod[key]) continue;
        const [type, count, size] = lod[key];
        const n = count*size;
        const width = type === 'uint32' ? 4 : type.endsWith('16') ? 2 : 1;
        if (width > 1) {
          const a = raw.slice(at,at+n*width);
          for (let j=0, k=at; j<n; j++, k+=width) {
            let v = a[j] | a[j+n]<<8;
            if (width === 4) v |= a[j+2*n]<<16 | a[j+3*n]<<24;
            v = (v>>>1) ^ -(v&1);
            raw[k] = v;
            raw[k+1] = v>>>8;
            if (width === 4) {
              raw[k+2] = v>>>16;
              raw[k+3] = v>>>24;
            }
          }
        }
        at += n*width;
      }
    }
    if (at !== raw.length) throw new Error('Invalid vehicle layout');
    return {raw, start};
  }
  const [high, low] = await Promise.all([unpack(b), tail && unpack(tail)]);
  if (!low) return high.raw.buffer;
  const result = new Uint8Array(high.raw.length+low.raw.length-low.start);
  result.set(high.raw);
  result.set(low.raw.subarray(low.start),high.raw.length);
  return result.buffer;
}
