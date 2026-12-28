// The cameras at the gate that the page can look through: the three number-plate
// cameras of the gate plan and the overview. The poles are drawn at these places
// and the stills are taken from them, so a picture is what that camera would see.
import { LANES } from './gate';

const SHORT = { in: 'Lane 1', mid: 'Lane 2', out: 'Out' }; const NAME = { in: 'Lane 1, cement lorries in', mid: 'Lane 2, raw material in', out: 'Lane 3, out' };
export const CAMERAS = [
  ...LANES.map((l, i) => ({ id: l.cam, name: NAME[l.id], short: SHORT[l.id], lane: i, at: l.at, to: l.to, fov: l.fov })),
  { id: 'CAM-GATE-4', name: 'Whole gate', short: 'All', lane: null, at: [-13.2, 5.86, 3.95], to: [-3, 0.4, 14.5], fov: 74 },
];
export const cameraOf = (id) => CAMERAS.find((c) => c.id === id) || null;
