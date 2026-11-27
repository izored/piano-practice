// SPDX-License-Identifier: GPL-3.0-or-later
// Pass summary: how a play-along round went. Today a short line in the toast; a panel with the
// one big number in the redesign.
function markup() {
  return {};
}

/** The summary of a pass in words: "Pass 2: 92% · 11 on time, …". */
export function passText(s) {
  const pct = s.accuracy == null ? '–' : Math.round(s.accuracy * 100) + '%';
  let tendency = '';
  if (s.meanOffsetMs != null && Math.abs(s.meanOffsetMs) >= 35) {
    tendency = s.meanOffsetMs < 0 ? ` · you tend to rush (${Math.round(-s.meanOffsetMs)} ms early)` : ` · you tend to drag (${Math.round(s.meanOffsetMs)} ms late)`;
  }
  return `Pass ${s.loop + 1}: ${pct} · ${s.ontime} on time, ${s.early} early, ${s.late} late, ${s.missed} missed, ${s.wrong} wrong${tendency}`;
}

function mount(app) {
  return {
    pass: (s) => app.toast(passText(s)),
  };
}

export default { name: 'pass', kind: 'slots', markup, mount };
