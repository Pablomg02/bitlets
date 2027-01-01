/** Whether an address is from inside a computer or a home network, as `networkOf` writes it. Nobody comes from the Internet with one. */
export const isInside = (network: string) => /^(10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01]))\.|^(f[cd][\da-f]{2}|fe[89ab][\da-f]):|^0:0:0:0::\/64$/.test(network);

const HOUR = 3_600_000, HELP = 'See "Check that players are told apart" in docs/cloudflare-tunnel.md';
/**
 * Tells the host when many players may be counted as one, which happens when what is in front of the server does not say who each of them is. The limits for an address would
 * then be for everybody, and the thirteenth player would be refused. It never says an address.
 */
export class Crowd {
  private said = false; private last = -Infinity; private behind: boolean; private most: number; private say: (text: string) => void; private now: () => number;
  constructor(behind: boolean, most: number, say: (text: string) => void = (text) => console.warn(text), now: () => number = Date.now) { this.behind = behind; this.most = most; this.say = say; this.now = now; }
  /** Somebody connects to play. Behind a proxy they should come from the Internet, unless they are at home with the server. */
  from(network: string) {
    if (!this.behind || this.said || !isInside(network)) return; this.said = true;
    this.say(`A player has come from an address of this computer or of its network. If you were not playing from there, what is in front of the server does not say who each player is, and all of them will count as one. ${HELP}`);
  }
  /** Somebody was refused because their address has all the connections it may have. At most once an hour. */
  refused() {
    if (this.now() - this.last < HOUR) return; this.last = this.now();
    this.say(`Somebody could not play, because their address already has ${this.most} connections (MAX_PER_ADDRESS). One refusal may be a school or an office. If nobody new can play, all players are counted as one. ${HELP}`);
  }
}
