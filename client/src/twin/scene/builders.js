// Which builder draws a machine. A real plant's machine carries a `look`
// (server/twin/gudipadu.js) that takes the place of its general model.
import { kiln, preheater, cooler } from './pyro';
import { crusher, stockpile, vrm, ballmill, silo, packer } from './machines';
import { substation, compressors, coolingtower, power, ccr, office, water, stack, pumps } from './utilities';
import { gate } from './gate';
import { gdpTower, gdpStack, gdpRawmill, gdpBags, gdpBlend, gdpCooler, gdpDome, gdpMill, gdpSilo, gdpPacking, gdpPower, gdpHeat, gdpSolar, gdpCcr } from './gudipaduPlant';
import * as gudipadu from './gudipadu';

export const BUILDERS = { kiln, preheater, cooler, crusher, stockpile, vrm, ballmill, silo, packer, substation, compressors, coolingtower, power, ccr, office, water, stack, gate, pumps, baghouse: gdpBags, whr: gdpHeat, solar: gdpSolar, gdpTower, gdpStack, gdpRawmill, gdpBlend, gdpCooler, gdpDome, gdpMill, gdpSilo, gdpPacking, gdpPower, gdpCcr };
export const builderOf = (eq) => BUILDERS[eq.look] || BUILDERS[eq.model];
/** The grounds of a plant that is modelled as built, or null for the general layout. */
export const siteOf = (equipment) => (equipment.some((e) => e.look === 'gdpTower') ? gudipadu : null);
