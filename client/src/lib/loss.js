// Which KPI cards are showing a loss right now. A card is a loss only when its value is an overrun or a cost,
// never because it is merely large: the rule is per KPI, and a KPI inside its plan band is not flagged.
//   cost against plan   rag not normal (past its warning threshold)
//   amount lost         value above zero
const over = (c) => c.rag && c.rag !== 'normal';
const some = (c) => Number(c.raw) > 0;
export const LOSS_KPIS = {
  'e.powerCost': over,      // blended power cost above plan
  'e.pfCostT': over,        // power & fuel cost per tonne above plan
  'pw.md': (c) => Number(c.raw) > 100, // projected maximum demand above contract demand: excess is billed
  'q.giveaway': over,       // strength giveaway beyond target: clinker spent for nothing
  'q.offSpec': some,        // off-spec batches
  'y.detention': some,      // detention charges accruing
  'y.queue': over,          // trucks waiting at the gate beyond the norm
  'f.delayed': some,        // delayed trips
};
export const isLossCard = (c) => !!(LOSS_KPIS[c.id] && LOSS_KPIS[c.id](c));
