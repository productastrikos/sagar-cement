// Why a loss happens and how to stop it, in plain words. One entry for each loss
// the twin finds (id in server/twin/losses.js) and for each advisory (key in
// server/sim/advisory.js). Figures come from the row itself, so the text and the
// tag on the plant always agree. `why` is the usual reason for this kind of loss;
// `check` says how to prove it at this plant before spending money.
import { num } from './signals';

const v = (x, dp = 1) => num(x, Number.isInteger(x) ? 0 : dp);
const PF = { why: 'Motors also draw power that turns nothing, called reactive power. Capacitors cancel it, and too few of them are switched on.', cost: 'The bill counts that power too, so the plant pays for units that do no work.', check: 'Compare kVAh with kWh on last month’s electricity bill.' };
const PPC = { why: 'The recipe uses more clinker than the strength needs. It stays that way because the 28-day test result comes a month late, so people play safe.', cost: 'Clinker is the dearest part of the bag. Fly ash costs less than half as much and can replace some of it.' };
const PEAK = { why: 'The mills follow the production plan, not the price of power. Part of the grinding falls in the dearest hours.', cost: 'The same tonne of cement costs more to grind in those hours.' };

/** Losses the twin found by itself. l = the row of data.pain.losses. */
const LOSS = {
  air: (l) => ({ short: 'Seal the doors, the flaps and the kiln inlet.',
    what: `${v(l.now)}% of the gas in the preheater is cold outside air. The limit is ${v(l.aim)}%.`,
    why: 'Worn seals on doors, flaps and the kiln inlet leave gaps. The big fan sucks outside air in through them.', cost: 'The kiln burns extra coal to heat that air, and the fan uses extra power to move it.',
    fix: ['Find the gaps: measure oxygen at the kiln inlet and after each cyclone.', 'Seal the doors, the flaps and the kiln inlet. Start at the lowest stage.', `Measure again. At ${v(l.aim)}% or less this loss is gone.`] }),
  cooler: (l) => ({ short: 'Match the cooling air to the clinker on the grate.',
    what: `The cooler gives ${v(l.now)}% of the clinker’s heat back to the kiln. It should give back ${v(l.aim)}%.`,
    why: 'The cooling air does not match the clinker on the grate: too much where the layer is thin, too little where it is deep.', cost: 'Heat that should return to the kiln leaves with the waste air, so the kiln burns more fuel.',
    fix: ['Set the air of each fan row to the depth of clinker above it.', 'Then set the grate speed so the layer stays even.', 'Look for worn grate plates at the next planned stop.'] }),
  waste: (l) => ({ short: 'Clean the boiler tubes and close the bypass.',
    what: `The waste-heat boilers make ${v(l.now)} units of power from each tonne of clinker. A fair target here is ${v(l.aim)}.`,
    why: 'Dust on the boiler tubes, hot gas slipping past the boiler, or the raw mill taking that gas to dry stone.', cost: 'Less free power is made, so the plant pays for those units instead.',
    fix: ['Clean the boiler tubes.', 'Check that the bypass damper closes fully.', 'Check how much hot gas the raw mill takes, and give the rest to the boiler.'] }),
  strength: (l) => ({ short: 'Replace 3% of the clinker with fly ash, after a 10-day trial.',
    what: `PPC cement reaches ${v(l.now)} MPa after 28 days. ${v(l.aim)} MPa is enough: the BIS minimum of 33 plus 3 for safety.`, ...PPC,
    fix: [...(/^(Start now only|Wait)/.test(l.next || '') ? [l.next] : []), 'Replace 3% of the clinker with fly ash, on one mill, for 10 days.', 'Test sample cubes every day during the trial. Stop if strength drops too far.', 'If the 28-day cubes pass, use the new recipe on every mill.'] }),
  peak: (l) => ({ short: 'Move grinding to the cheaper hours.',
    what: `The mills run in the ${v(l.now)} dearest hours of the day. They need only about ${v(l.aim)} of them.`, ...PEAK,
    fix: [l.next, 'Fill the cement silo before the dear hours, so lorries do not wait.', 'Compare one week of units per hour before and after.'] }),
  pf: (l) => ({ short: 'Switch on the next capacitor step.',
    what: `Power factor is ${num(l.now, 3)}. It should be ${num(l.aim, 2)}.`, ...PF,
    fix: ['Check for electrical noise (harmonics) first. It can damage capacitors.', 'Switch on the next capacitor step.', `Watch the reading reach ${num(l.aim, 2)}.`] }),
  leak: (l) => ({ short: 'Find the leaks on a stop day and repair them.',
    what: `${v(l.now)}% of the compressed air leaks away. Good practice is under ${v(l.aim)}%.`,
    why: 'Small holes in hoses, joints and the valves of the dust filters. Each one is small, and they run day and night.', cost: 'The compressors run harder to make up for air that does no work.',
    fix: ['Walk the lines on a stop day with a leak detector, and tag every leak.', 'Repair the hoses and the filter valves first.', 'Measure the leak rate again when the plant is not running.'] }),
  grind: (l) => ({ short: 'Go back to the settings of the best week.',
    what: `Grinding takes ${v(l.now)} units of power for each tonne. A fair target from the plant’s own best week is ${v(l.aim)}.`,
    why: 'The mill settings have moved away from those of the best week: separator speed, feed or water spray.', cost: 'The mill grinds finer or longer than needed, and power is most of its cost.',
    fix: ['Put separator speed, feed and water spray back to the best week’s values.', 'Keep the same grade while you compare.', 'Hold the settings that work as the new standard.'] }),
  kpower: (l) => ({ short: 'Meter each section to find the machine.',
    what: `The kiln section takes ${v(l.now)} units of power for each tonne of clinker. A fair target from its own best week is ${v(l.aim)}.`,
    why: 'Not proved yet. The gap is there, but one meter covers the raw mill, the fans, the cooler and the coal mill together.', cost: 'More power for the same clinker, every hour the kiln runs.',
    fix: ['Read the meter of each section for one week.', 'Compare each one with the best week. The widest gap is the machine to repair.'] }),
  cpp: (l) => ({ short: 'Check vacuum, feed water and boiler air, in that order.',
    what: `The plant’s own power station burns ${v(l.now, 0)} kcal of coal for each unit. The limit is ${v(l.aim, 0)}.`,
    why: 'Usually weak vacuum in the condenser, cool feed water, or too much air in the boiler.', cost: 'More coal is burnt for the same power.',
    fix: ['Check the condenser vacuum first.', 'Then the feed-water temperature.', 'Then the extra air in the boiler.'] }),
  wet: () => ({ short: 'Keep wet loads apart and blend them in slowly.', what: 'The slag in the yard is wetter than its limit.', why: 'Wet loads were tipped with the dry ones.', cost: 'The mill spends power drying slag instead of grinding it.', fix: ['Keep wet loads apart.', 'Blend them in slowly with dry slag.', 'Test each load for water before it is tipped.'] }),
};

/** Open advisories. The steps to approve come from the advisory itself. */
const ADVISORY = {
  PR: { name: 'Dirty solar panels', what: 'The solar panels make less power than the sunlight should give.', short: 'Clean the panels sooner.', why: 'Cement dust settles on the solar panels faster than they are cleaned.', cost: 'Less light reaches the panels, so they make less power and the plant buys the rest.' },
  GIVE: { ...PPC, name: 'Cement stronger than it needs to be', what: 'The cement is much stronger after 28 days than its target asks for.', short: 'Use less clinker in the mix, after a trial on one mill.', cost: 'Clinker is the dearest part of the bag. Fly ash or slag costs less and can replace some of it.' },
  TOD: { ...PEAK, name: 'Grinding in the most expensive hours', what: 'The mills run in the hours when power costs most.', short: 'Move grinding to the cheaper hours.' }, PF: { ...PF, name: 'Paying for power that does no work', what: 'The power factor is below its target, so part of the power on the bill does no work.', short: 'Add a capacitor step.' },
  S1: { name: 'Lab machine reads the lime wrong', what: 'A lab machine reads the lime too low. The mix then gets too much lime, and part of it stays unburnt.', short: 'Stop using the drifting lab value and replace the worn part.', why: 'A worn grinding part in the lab leaves the samples too coarse. The analyser then reads too little lime, so too much limestone goes into the mix.', cost: 'The extra lime does not burn fully in the kiln. Cement made from that clinker is weaker.' },
  S2: { name: 'Raw meal is not mixed evenly', what: 'The kiln feed changes all the time, because the blending silo no longer mixes well.', short: 'Repair the air dryer and clean the air pads.', why: 'A faulty air dryer sends damp air to the blending silo and clogs its air pads.', cost: 'The kiln feed is no longer mixed evenly, so the kiln runs unsteadily and clinker quality swings.' },
  S3: { name: 'Too much sulphur in the fuel', what: 'The new fuel has more sulphur than the kiln can take.', short: 'Hold back the wrong lab record and blend the fuel with cleaner coal.', why: 'A new load of petcoke has too much sulphur, and it was used before its final lab result was in.', cost: 'Sulphur makes the hot meal sticky. It can block a cyclone and stop the kiln.' },
  S4: { name: 'Hot stream in the clinker cooler', what: 'A stream of fine, hot clinker runs along one side of the cooler.', short: 'Slow the grate and cut the air on the side with fine clinker.', why: 'Fine clinker has gathered on one side of the cooler. Air blows through it instead of cooling it, which leaves a hot stream called a red river.', cost: 'Less heat returns to the kiln, and slowly cooled clinker makes weaker cement.' },
  S5: { name: 'Cement mill runs too hot', what: 'The cement leaves the mill too hot.', short: 'Cut the mill feed and switch to the standby water spray.', why: 'Very hot clinker went into the mill while a water spray nozzle was blocked.', cost: 'The gypsum dries out in the heat, and the customer may see the cement stiffen too early.' },
  S6: { name: 'Poor, wet slag in the mix', what: 'The new slag is wetter and weaker than it should be.', short: 'Use less slag and set the poor load aside.', why: 'A wet load of poor slag was mixed into the good stock.', cost: 'The mill slows down to dry it, and PSC cement may miss its strength.' },
  S7: { name: 'Data feed stopped, AI model paused', what: 'The AI gets no new data and has paused itself.', short: 'Move the data feed to the local link.', why: 'A computer update stopped the data feed without an alarm, so the AI model paused itself.', cost: 'Operators steer by hourly lab results again, and react later.' },
  E1: { name: 'Power use close to the agreed limit', what: 'The plant is about to draw more power from the grid than its contract allows.', short: 'Stop one mill now and run it at night.', why: 'The big mills started together in the evening, when the plant’s own power station is not running.', cost: 'The plant is close to drawing more power than its contract allows. Crossing that line brings a penalty.' },
  F1: { name: 'Lab room is too warm', what: 'The room of the lab’s analyser is outside its temperature range.', short: 'Reset the air conditioning and change its filter.', why: 'The air conditioning of the lab’s analyser room has stopped.', cost: 'The analyser drifts when it gets warm, so the raw mix is corrected with wrong numbers.' },
  F2: { name: 'Electrical room of the mill is too hot', what: 'The room with the mill’s drive electronics is getting too hot.', short: 'Start the standby cooler for that room.', why: 'One of two coolers in the mill’s electrical room has failed.', cost: 'The mill drive slows itself down to stay cool, so less cement is made.' },
  F3: { name: 'Compressed air pressure is too low', what: 'The pressure in the main air pipe has dropped.', short: 'Replace the burst hose, then look for the other leaks.', why: 'A burst hose and older leaks have pulled the air pressure down.', cost: 'The dust filters clean poorly, so fans use more power and dust goes up.' },
  F4: { name: 'Cooling water is too warm', what: 'A cooling tower no longer cools the water as it should.', short: 'Refresh the tower water and remove the scale at the next stop.', why: 'Scale has built up inside a cooling tower.', cost: 'The cooling water comes back warmer, so gearboxes and pumps run hotter and wear faster.' },
  F5: { name: 'Standby generator does not start', what: 'A standby generator failed its start test.', short: 'Repair the battery charger and repeat the start test.', why: 'The battery charger of a standby generator has been off, so the generator failed its start test.', cost: 'If the grid fails now, the control room and the fire pumps run on batteries only.' },
  F6: { name: 'Lorries wait at the weighbridge', what: 'Lorries queue at the scale and stay too long in the plant.', short: 'Use a second scale for loaded lorries.', why: 'Many lorries came at once while one weighbridge is out of use.', cost: 'Every lorry passes one scale, so they wait past the free time and the plant pays for it.' },
  F7: { name: 'Part of the fence is not watched', what: 'Several cameras on the fence are offline.', short: 'Send the guards and restore power to the network box.', why: 'A network box on the fence lost power and took several cameras with it.', cost: 'Part of the fence is not watched.' },
  F8: { name: 'Fire protection is not ready', what: 'Fire detectors and the fire water at the coal mill are not in full order.', short: 'Post a fire watch and repair the detectors.', why: 'Fire detectors at the coal mill are out of order, and the fire water pressure is low.', cost: 'The place with the highest fire risk is not fully protected.' },
};

/**
 * One row of the loss map, explained.
 * { name, title (of the advisory), short, what, why, cost, fix: [{ text, who, done }], check, proof, most, sum, assume, who, book, incident, open }
 */
export function explainLoss(row, data) {
  const inc = row.raised ? data.incidents.find((i) => i.id === row.id) : null;
  if (inc) {
    const k = ADVISORY[inc.key] || { why: inc.cause, cost: null }; const fact = inc.evidence.find((e) => e.kind === 'FACT');
    return { name: k.name || inc.title, title: inc.full, short: k.short || inc.actions[0]?.text, what: k.what || `${inc.full.replace(/\.$/, '')}.`, why: k.why, cost: k.cost, fix: inc.actions.map((a) => ({ text: a.text, who: a.role, done: a.applied })), check: k.check || null, proof: fact?.text || null, sum: null, assume: null, incident: inc.id, open: inc.actions.some((a) => !a.applied) };
  }
  const l = data.pain.losses.find((q) => q.id === row.id); if (!l) return null;
  const k = LOSS[l.id]?.(l) || { short: l.next, what: `${l.name}.`, why: l.assume, cost: null, fix: [l.next] };
  return { ...k, fix: k.fix.filter(Boolean).map((text) => ({ text, who: null, done: false })), check: l.prove || k.check, most: l.most > l.lakh * 1.05 ? l.most : null, sum: l.sum, assume: l.assume, who: l.who, book: BOOK[l.id] || null };
}
/** The what-if playbook that tests the fix. */
const BOOK = { air: 'heat', cooler: 'heat', strength: 'cf', peak: 'peak', grind: 'grind' };
