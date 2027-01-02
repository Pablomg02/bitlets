/** The game without a server: the usual client, with a match against bots that runs in the page. Nothing is saved. */
import { LocalSocket } from './local.ts';

declare const __COMMIT__: string;

const answers: Record<string, unknown> = {
  '/api/config': { name: `Demo ${__COMMIT__}`.trim(), protocol: 0, signup: false, privateRooms: false, source: 'https://github.com/Pablomg02/bitlets', guide: '', players: 0, operator: '', inactiveDays: 0, keptDays: 0, minimumAge: 0, everything: true, onlyKing: true },
  '/api/me': null,
  '/api/leaderboard': [],
  '/api/away': { bit: null, end: null, room: null },
};
const network = window.fetch.bind(window);
window.fetch = async (input, init) => {
  if (typeof input !== 'string' || !input.startsWith('/api/')) return network(input, init);
  return input in answers ? Response.json(answers[input]) : Response.json({ error: 'offline' }, { status: 404 });
};
window.WebSocket = LocalSocket as unknown as typeof WebSocket;

// After the two lines above, because the client asks for them as soon as it starts.
void import('../src/main.ts');
