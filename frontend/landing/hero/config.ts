// The published look of the hero artwork.
// To change it, open the home page with ?tune in the address, adjust, press "Copy settings" and paste here.
export interface FlowConfig {
  seed: number;
  /** 1 is the normal pace. */
  speed: number;
  lines: number;
  /** Colour where the request is still ambiguous. */
  from: string;
  /** Colour once it is clear. */
  to: string;
  /** How wild the ambiguous side is. */
  flow: number;
  /** How strongly lines bend away from the cursor. */
  cursor: number;
}

export const HERO_FLOW: FlowConfig = {
  seed: 2041,
  speed: 1,
  lines: 2200,
  from: '#c2541a',
  to: '#0f5f55',
  flow: 1,
  cursor: 1,
};
