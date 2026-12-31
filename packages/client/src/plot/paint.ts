/** What the colours of a house look like. Any roof goes with any walls: all of them are as light as the rest of the game, and only one of each side is dark. */
import type { RoofColor, WallColor } from '@bitlets/shared';

export const ROOFS: Record<RoofColor, string> = { coral: '#ef8b70', sky: '#5f98da', sage: '#69b98f', lemon: '#f2c74e', lilac: '#a184d8', rose: '#ec7fa6', cream: '#f4dfbd', night: '#453f7e' };
export const WALLS: Record<WallColor, string> = { sky: '#a8c9ef', cream: '#f6dfb8', rose: '#f3a9bd', mint: '#a2dcc0', lemon: '#f5d774', peach: '#f7b48f', lilac: '#c3abee', snow: '#f3f1fa' };
