(function (root) {
  function events(rows, threshold, slots, start = 0, end = rows.length) {
    const result = [];
    let current = null;
    function finish() {
      if (current && current.count >= slots) result.push(current);
      current = null;
    }
    for (let i = start; i < end; i++) {
      const r = rows[i];
      if (!r || !r[7] || r[0] === null || r[3] === null || r[3] <= 0 || (r[3] - r[0]) / r[3] < threshold) {
        finish();
        continue;
      }
      if (!current) current = {start:i, end:i, count:0, gap:0, power:0, reference:0, minSamples:Infinity};
      current.end = i;
      current.count++;
      current.gap += (r[3] - r[0]) * .25;
      current.power += r[0];
      current.reference += r[3];
      current.minSamples = Math.min(current.minSamples, r[4]);
    }
    finish();
    return result;
  }
  function range(month, year = 2020) {
    const yearStart = Date.UTC(year,0,1);
    return month === 'all' ? [0,(Date.UTC(year+1,0,1)-yearStart)/900000] : [(Date.UTC(year,+month-1,1)-yearStart)/900000,(Date.UTC(year,+month,1)-yearStart)/900000];
  }
  function stamp(i, year = 2020) {
    return new Date(Date.UTC(year,0,1)+i*900000).toISOString().slice(0,16).replace('T',' ');
  }
  root.PVEngine = {events,range,stamp};
  if (typeof module !== 'undefined') module.exports = root.PVEngine;
})(typeof window !== 'undefined' ? window : globalThis);

