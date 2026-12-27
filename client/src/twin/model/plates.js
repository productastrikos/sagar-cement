// What the number-plate reader makes of a plate. The share of misreads is the
// gate's own read rate from the yard data; which letter goes wrong follows from
// the shapes that readers mix up. Certainties are demo figures.
const LIKE = { 5: '6', 6: '5', 3: '8', 8: '3', 1: '7', 7: '1', E: 'F', F: 'E', U: 'V', V: 'Y', Y: 'V', C: 'G', G: 'C', B: 'D', D: 'B', W: 'V', X: 'Y' };
/** Lorry number k of the day is a misread when the running count of misreads goes up at k, so the count always agrees with the rate. */
export const misreadAt = (k, rate) => { const m = 100 - (rate ?? 99); return Math.round((k * m) / 100) > Math.round(((k - 1) * m) / 100); };
/** One reading: { text, sure, weak } with weak = the place of the doubtful letter, null when the plate was read right. */
export function scan(plate, no, rate, forced) {
  const sure = 96 + ((no * 7) % 4); if (!forced && !misreadAt(no, rate)) return { text: plate, sure, weak: null };
  // A letter of the series first (it decides which lorry it is), then a digit of the number.
  const spots = [6, 7, 9, 10, 11, 12, 3, 4].filter((i) => LIKE[plate[i]]); const weak = spots[0]; if (weak == null) return { text: plate, sure: 78, weak: null }; return { text: plate.slice(0, weak) + LIKE[plate[weak]] + plate.slice(weak + 1), sure: 66 + ((no * 5) % 12), weak };
}
