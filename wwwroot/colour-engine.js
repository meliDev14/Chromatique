/* Chromatique: browser-native port of the original C# pigment and palette engine. */
(function (root) {
  'use strict';
  const paints = [
    ['Titanium white', '#F7F4E9'], ['Primary yellow', '#F1C40F'],
    ['Primary red', '#D52B34'], ['Ultramarine blue', '#253BA1'], ['Mars black', '#282728']
  ];
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const validHex = x => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const hex = a => '#' + a.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('').toUpperCase();
  const linear = x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
  const srgb = x => 255 * (x <= .0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - .055);
  const ks = x => { const r = clamp(linear(x), .015, .985); return (1 - r) ** 2 / (2 * r); };
  const pigment = paints.map(p => rgb(p[1]).map(ks));
  function predict(weights) {
    const v = [0, 0, 0];
    weights.forEach((w, i) => { for (let j = 0; j < 3; j++) v[j] += w * pigment[i][j]; });
    return v.map(k => srgb(1 + k - Math.sqrt(k * k + 2 * k)));
  }
  function lab(c) {
    const [r, g, b] = c.map(linear), f = x => x > .008856 ? Math.cbrt(x) : 7.787 * x + 16 / 116;
    const x = f((.4124564 * r + .3575761 * g + .1804375 * b) / .95047);
    const y = f(.2126729 * r + .7151522 * g + .0721750 * b);
    const z = f((.0193339 * r + .1191920 * g + .9503041 * b) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const distance = (a, b) => Math.sqrt(dist2(a, b));
  const round = (x, n) => Math.round(x * 10 ** n) / 10 ** n;
  function name(value) {
    if (!validHex(value)) return 'Untitled colour';
    const [r,g,b] = rgb(value).map(x => x / 255), max = Math.max(r,g,b), min = Math.min(r,g,b), d = max - min;
    const l = (max + min) / 2, s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (l < .08) return 'Midnight black'; if (l > .96) return 'Porcelain white';
    if (s < .09) return l < .33 ? 'Charcoal' : l < .68 ? 'Stone grey' : 'Silver mist';
    const h = d === 0 ? 0 : max === r ? 60 * ((g - b) / d + 6) % 360 : max === g ? 60 * ((b-r)/d+2) : 60 * ((r-g)/d+4);
    if (h >= 12 && h < 50 && s < .65 && l > .38 && l < .8) return l > .64 ? 'Warm beige' : 'Terracotta tan';
    const hue = h < 15 || h >= 345 ? 'red' : h < 42 ? 'orange' : h < 67 ? 'yellow' : h < 165 ? 'green' : h < 197 ? 'teal' : h < 248 ? 'blue' : h < 290 ? 'violet' : 'rose';
    return (l > .78 ? 'Soft' : l < .26 ? 'Deep' : s < .35 ? 'Muted' : s > .75 ? 'Vivid' : 'Classic') + ' ' + hue;
  }
  function mix(value, total = 100) {
    if (!validHex(value) || !Number.isFinite(total) || total < 1 || total > 100000) throw Error('Enter a valid colour and paint amount between 1 and 100,000 ml.');
    value = value.toUpperCase();
    const want = lab(rgb(value)), error = w => distance(want, lab(predict(w)));
    const starts = [Array(5).fill(.2), ...paints.map((_, i) => paints.map((_, j) => i === j ? 1 : 0))];
    let best = starts[0], bestError = Infinity;
    for (const start of starts) {
      let w = start.slice(), e = error(w);
      for (let step = .25; step > .0003; step /= 2) {
        let changed = true, attempts = 0;
        while (changed && attempts++ < 150) {
          changed = false;
          for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
            if (i === j || w[i] < step - 1e-10) continue;
            const candidate = w.slice(); candidate[i] -= step; candidate[j] += step;
            const test = error(candidate);
            if (test < e - 1e-8) { e = test; w = candidate; changed = true; }
          }
        }
      }
      if (e < bestError) { bestError = e; best = w; }
    }
    const units = best.map(w => Math.floor(w * 1000)), remaining = 1000 - units.reduce((a,b) => a+b, 0);
    best.map((w,i) => [i,w*1000-units[i]]).sort((a,b) => b[1]-a[1]).slice(0,remaining).forEach(([i]) => units[i]++);
    const weights = units.map(u => u / 1000), predicted = predict(weights), delta = distance(want, lab(predicted));
    return { hex: value, name: name(value), predictedHex: hex(predicted), difference: round(delta,1),
      quality: delta < 5 ? 'Close simulated match' : delta < 15 ? 'Approximate simulated match' : 'Outside the available pigment gamut', total,
      paints: paints.map(([name,hex],i) => ({name, hex, percent:units[i]/10, amount:round(total*weights[i],3)})).filter(p=>p.percent>0).sort((a,b)=>b.percent-a.percent),
      guidance: delta < 15 ? 'Mix small amounts gradually, compare a dried test swatch under neutral light, then adjust.' : 'These five pigments cannot reproduce this colour closely in the model. Use the recipe as a starting point or add a specialist pigment.' };
  }
  function analyse(pixels, count = 5) {
    if (!Array.isArray(pixels) || pixels.length < 3 || pixels.length > 90000 || pixels.length % 3 || pixels.some(x => !Number.isInteger(x) || x < 0 || x > 255)) throw Error('No usable image pixels.');
    count = clamp(Math.trunc(Number(count)) || 5, 3, 6);
    const points = [], labs = [], mean = [0,0,0];
    for (let i=0;i<pixels.length;i+=3) { const p = pixels.slice(i,i+3), v=lab(p); points.push(p); labs.push(v); v.forEach((n,j)=>mean[j]+=n); }
    const centers = [mean.map(x=>x/points.length)];
    while (centers.length < count) {
      let farthest=0, seed=null;
      for (const p of labs) { const d=Math.min(...centers.map(c=>dist2(p,c))); if(d>farthest){farthest=d;seed=p;} }
      if(farthest<1) break; centers.push(seed.slice());
    }
    const k=centers.length, membership=new Uint8Array(points.length);
    for(let iteration=0;iteration<15;iteration++) {
      const totals=Array(k).fill(0), sums=Array.from({length:k},()=>[0,0,0]);
      for(let i=0;i<labs.length;i++) { let winner=0, best=Infinity; for(let j=0;j<k;j++){const d=dist2(labs[i],centers[j]);if(d<best){best=d;winner=j;}} membership[i]=winner; totals[winner]++; labs[i].forEach((x,j)=>sums[winner][j]+=x); }
      for(let j=0;j<k;j++) if(totals[j]) centers[j]=sums[j].map(x=>x/totals[j]);
    }
    const buckets=Array.from({length:k},()=>({count:0,sum:[0,0,0]}));
    points.forEach((p,i)=>{const b=buckets[membership[i]]; b.count++;p.forEach((v,j)=>b.sum[j]+=v);});
    return buckets.filter(b=>b.count).sort((a,b)=>b.count-a.count).map(b=>{const value=hex(b.sum.map(x=>x/b.count));return {hex:value,name:name(value),percent:round(100*b.count/points.length,1)};});
  }
  const engine={validHex,name,mix,analyse};
  if(typeof module !== 'undefined' && module.exports) module.exports=engine;
  else root.ChromatiqueColour=engine;
})(globalThis);
