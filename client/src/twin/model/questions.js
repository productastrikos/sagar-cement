// Which of the known questions a typed sentence is. The answer itself comes from the server (data.pain.answers),
// so the Ask box and the page can never show two different sums. Order matters: the first match wins.
import { num } from './signals';

export const QUESTIONS = [
  ['hidden', 'What is nobody telling me?', /nobody|no ?one|hidden|not telling|overlook|no alarm|missing/],
  ['worth', 'Which step gives the next 1%?', /\b(1|one) ?(%|per ?cent|point|kcal|kwh)|next per ?cent|which step/],
  ['wrong', 'When was the AI wrong?', /\bai\b.*wrong|wrong.*\bai\b|\bmodels? wrong|how good is|accura|believe the (ai|model)/],
  ['nothing', 'What happens if we do nothing?', /do nothing|happens if|no action|ignore|if we wait/],
  ['first', 'What should I fix first?', /first|priorit|urgent|attention|start with|most important/],
  ['night', 'How much can we save by grinding at night?', /night|peak hour|off.?peak|cheap hour|dear(est)? hour|time of day|\btod\b/],
  ['demand', 'Will we cross the contract demand today?', /contract|maximum demand|\bmd\b|\bkva\b/],
  ['power', 'Why is our power bill high?', /power bill|electricity|power cost|\bsec\b|kwh|power (use|high)|why.*power|most power/],
  ['rest', 'If cooler recovery is 73%, where is the rest?', /(cooler|recovery).*(rest|other|where|why)|where.*(cooler|recovery)|why not 100/],
  ['heat', 'Where does the heat go?', /heat (go|goes|bill|loss|use)|where.*heat|fuel (use|high|bill)|why.*fuel|\bshc\b|kcal/],
  ['afr', 'Should we burn more alternative fuel?', /alternative fuel|alternate fuel|\btsr\b|\bafr\b|\brdf\b|biomass/],
  ['lab', 'Can I trust the lab today?', /trust.*(lab|xrf)|\blab\b.*(right|ok|trust|good|wrong)|xrf/],
  ['trust', 'Which readings should I not trust?', /trust|believe|reliab|which (sensor|reading)/],
  ['lime', 'Why is free lime high?', /free lime|f-?cao/],
  ['send', "Is today's cement safe to send?", /safe to (send|dispatch|ship)|send (today|out)|release|today'?s? cement|can we (dispatch|ship)/],
  ['ash', 'Can we put in more fly ash?', /fly ash|more slag|clinker factor|less clinker|giveaway|too strong/],
  ['planned', 'Can it run until the planned stop?', /run (until|to|till)|planned stop|last until|wait until/],
  ['machine', 'Which machine stops next, and what will it cost?', /(machine|motor|mill|fan|what|which).*(stops?|fails?|breaks?) next|\bfail(s|ure)?\b|break ?down|remaining life/],
  ['lorry', 'Why are lorries waiting, and how can cement go out faster?', /(lorr|truck|gate|dispatch|cement).*(wait|queue|in line|full|slow|late|faster|stuck|quick)|(wait|queue|full|slow|late|faster|stuck|quick).*(lorr|truck|gate|dispatch)|detention/],
  ['best', 'How do we compare with the best plant?', /best plant|compare|sister|other plant|better than|benchmark|what does .* do better/],
  ['money', 'Where are we losing money?', /money|losing|\bloss(es)?\b|bleed|costing|rupee|₹|sav(e|ing)/],
];
const ABOUT_ONE = ['first', 'nothing']; // with a machine selected these two are about that machine: model/answer.js knows it better
export const questionId = (text, sel) => { const t = ` ${text.toLowerCase()} `; const q = QUESTIONS.find(([, , re]) => re.test(t)); return q && !(sel?.eq && ABOUT_ONE.includes(q[0])) ? q[0] : null; };

/** "Can it run until the stop in 10 days?" The only answer that depends on a number in the question. */
export function untilStop(w, text) {
  const a = w.assets.filter((x) => !x.beyond).sort((x, y) => x.days - y.days)[0]; if (!a) return null; const m = text.toLowerCase().match(/(\d+)\s*(day|week)/); const D = m ? Number(m[1]) * (m[2] === 'week' ? 7 : 1) : 14;
  const word = a.low > D ? 'Yes, on what we see now.' : a.days < D ? 'Do not count on it.' : 'It may, but it is a risk.';
  return `${word} ${a.name}: about ${a.days} days left, between ${a.low} and ${a.high}. The stop is taken as ${D} days away. Running to a breakdown costs ₹${num(a.unplanned, 1)} lakh, the planned stop ₹${num(a.planned, 1)} lakh. Test it in What-if before you decide.`;
}
/** Three questions to offer when nothing is selected: always the hidden losses, then the two largest pains. */
const FOR = { P1: 'lab', P2: 'heat', P3: 'power', P4: 'ash', P5: 'planned', P6: 'lorry' };
export const tipsFor = (pain) => { const l = [...pain.list].filter((p) => p.loss && FOR[p.id]).sort((a, b) => b.loss.v - a.loss.v).slice(0, 2); return ['hidden', ...l.map((p) => FOR[p.id])].map((id) => QUESTIONS.find((q) => q[0] === id)[1]); };
