/** The light of the plot goes with the clock of whoever looks at it, or stays at the moment that they choose. */
export type Moment = 'day' | 'sunset' | 'night';
export const MOMENTS: readonly Moment[] = ['day', 'sunset', 'night'];
/** Hours of the clock and what `moodAt` calls them. */
const HOURS = [[0, 0.74], [5.5, 0.9], [7.5, 1], [17, 1.24], [19.5, 1.42], [20.5, 1.55], [22, 1.67], [24, 1.74]] as const;
export function lightAt(hour: number): number { let i = 0; while (i < HOURS.length - 2 && HOURS[i + 1]![0] <= hour) i++; const [a, u] = HOURS[i]!, [b, v] = HOURS[i + 1]!; return (u + ((v - u) * (hour - a)) / (b - a)) % 1; }
export const hourOf = (d: Date) => d.getHours() + d.getMinutes() / 60;
/** The middle of each moment. */
export const LIGHT: Record<Moment, number> = { day: 0.12, sunset: 0.48, night: 0.78 };
export const momentOf = (light: number): Moment => (light > 0.6 && light < 0.95 ? 'night' : light > 0.32 && light <= 0.6 ? 'sunset' : 'day');
/** From one light to another, always forwards, as a day does. */
export function onwards(from: number, to: number, k: number): number { const d = (to - from + 1) % 1, near = d > 0.97 ? d - 1 : d; return (from + near * k + 1) % 1; }
