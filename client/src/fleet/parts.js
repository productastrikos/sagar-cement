// Pieces every fleet tab shares: the plant filter bar, the simulated-clock chip
// and the download hook. Kept here so the five tabs stay short.
import React from 'react';
import { Info } from 'lucide-react';
import { FilterBar, PlantSelect } from '../components/ui';
import { SimChip, fmtSim } from './lib';

export function FleetBar({ plant, setPlant, clock, includeAll = true, children }) {
  return (
    <FilterBar>
      <PlantSelect value={plant} onChange={setPlant} includeAll={includeAll} />
      {children}
      <div className="fleet-clock" title="The fleet runs on a simulated clock: every 5 seconds on screen is 6 minutes in the fleet.">
        <SimChip />
        <span className="small">{clock ? <>Fleet clock <b className="mono">{fmtSim(clock.min, clock.min)}</b> · 5 s = {clock.simMinPerTick} min</> : 'Fleet clock …'}</span>
      </div>
    </FilterBar>
  );
}

export const FleetNote = ({ children }) => (
  <p className="sim-note"><Info size={12} /> Simulated for the proof of concept: fictional vehicles, drivers, plates and phone numbers; routes and positions are not real roads or GPS. {children}</p>
);
