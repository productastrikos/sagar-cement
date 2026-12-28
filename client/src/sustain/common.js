// Small pieces shared by the Sustainability tabs.
import React from 'react';
import { StatusChip } from '../components/ui';
import '../styles/sustain.css';

export const Est = () => <StatusChip tone="info" title="Computed from simulated data with approximate planning factors, not audited figures">Estimated · simulated data</StatusChip>;
export const NotModelled = () => <StatusChip tone="neutral">Not modelled in this demo</StatusChip>;
