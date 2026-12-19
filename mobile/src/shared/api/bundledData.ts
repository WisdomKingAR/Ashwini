import registry from './bundled/registry.json';
import simulation from './bundled/simulation.json';
import type { HospitalsResponse, SimulationSummary } from './types';

export const bundledRegistry = registry as unknown as HospitalsResponse;
export const bundledSimulation = simulation as unknown as SimulationSummary;
