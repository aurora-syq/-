'use strict';
// Navigation-only parameters. Analytical thresholds stay in the existing rules panel.
window.PV_NAVIGATION_CONFIG = Object.freeze({
  maxPerPage: 8,          // 3–12. Extra stations use additional pages.
  ballRadius: 38,        // Base radius at 8 stations; sparse pages enlarge gently.
  ringGapDegrees: 1.4,   // Gap between neighboring arcs at full extension.
  morphCycleMs: 16000,
  orbitCycleMs: 80000,
  enterDurationMs: 1150,
  returnDurationMs: 1800
});
