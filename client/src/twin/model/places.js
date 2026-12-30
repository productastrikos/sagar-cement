// Where someone can stand in the plant. scene/views.js finds the exact spot.
/** [id, kind of machine, name on the button, part to look at (or a share of the height), height of the eye, height to look at if not the part's own]. */
export const PLACES = [
  ['kiln', 'kiln', 'Beside the kiln', 'drive', 1.75], ['tower', 'preheater', 'Foot of the tower', 0.42, 1.75], ['above', 'preheater', 'High on the tower', null, 0], ['fans', 'cooler', 'Cooler fans', 'fans', 1.75], ['mill', 'ballmill', 'Cement mill', 'drive', 1.75], ['vrm', 'vrm', 'Cement mill', 0.3, 1.75],
  ['cool', 'coolingtower', 'Cooling towers', 0.9, 13], ['yard', 'substation', 'Substation', 'trafo', 6.5, 3], ['pack', 'packer', 'Packing plant', 0.36, 1.75], ['gate', 'gate', 'At the gate', 0.4, 2.2],
];
/** The places this plant has, in the order of the process. */
export const placesOf = (equipment) => PLACES.filter(([id, model]) => equipment.some((e) => e.model === model) && !(id === 'vrm' && equipment.some((e) => e.model === 'ballmill'))).map(([id, , name]) => ({ id, name }));
