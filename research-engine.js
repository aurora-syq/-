/* Statistics shared by topic views and the offline verification script. */
(function (root) {
  const finite = value => value !== null && Number.isFinite(value);
  function quantile(sorted, probability) {
    if (!sorted.length) return null;
    const index = (sorted.length - 1) * probability;
    const lower = Math.floor(index);
    return sorted[lower] + ((sorted[lower + 1] ?? sorted[lower]) - sorted[lower]) * (index - lower);
  }
  function describe(samples) {
    const powers = samples.map(row => row[1]).sort((a, b) => a - b);
    const months = Array(12).fill(0);
    for (const row of samples) months[Number(row[0].slice(5, 7)) - 1]++;
    return {
      count: powers.length, days: new Set(samples.map(row => row[0].slice(0, 10))).size,
      median: quantile(powers, .5), q25: quantile(powers, .25), q75: quantile(powers, .75),
      powers, months
    };
  }
  function validation(reference, capacity) {
    const months = Array.from({length: 12}, () => ({total: 0, tested: 0, absoluteError: 0, signedError: 0}));
    // Withhold every observation in one calendar month together. The held-out
    // month contributes neither its median nor its sample count to that fold.
    for (const samples of Object.values(reference.groups)) {
      const byMonth = Array.from({length: 12}, () => []);
      for (const row of samples) byMonth[Number(row[0].slice(5, 7)) - 1].push(row[1]);
      byMonth.forEach((held, month) => {
        months[month].total += held.length;
        if (!held.length) return;
        const training = byMonth.flatMap((values, index) => index === month ? [] : values).sort((a, b) => a - b);
        if (training.length < 30) return;
        const prediction = quantile(training, .5);
        if (prediction < capacity * .05) return;
        for (const observed of held) {
          months[month].tested++;
          months[month].absoluteError += Math.abs(observed - prediction);
          months[month].signedError += observed - prediction;
        }
      });
    }
    const total = months.reduce((sum, month) => sum + month.total, 0);
    const tested = months.reduce((sum, month) => sum + month.tested, 0);
    const absoluteError = months.reduce((sum, month) => sum + month.absoluteError, 0);
    return {months, total, tested, coverage: total ? tested / total : null, mae: tested ? absoluteError / tested : null};
  }
  function reasons(row, capacity, useTemperature) {
    return [
      ['实测功率有效', finite(row[0])],
      ['辐照 ≥ 200 W/m²', finite(row[1]) && row[1] >= 200],
      ['历史同组样本 ≥ 30 条', finite(row[4]) && row[4] >= 30],
      ['参考功率 ≥ 容量 5%', finite(row[3]) && row[3] >= capacity * .05],
      ...useTemperature ? [['气温有效', finite(row[2])]] : []
    ];
  }
  root.PVResearch = {quantile, describe, validation, reasons, finite};
  if (typeof module !== 'undefined') module.exports = root.PVResearch;
})(typeof window === 'undefined' ? globalThis : window);
