/** What is known of the browser without asking anybody. */
export interface Clues { agent: string; /** How many fingers its screen can tell apart. */ touches: number }

/** The browsers that do it in different ways. `app` is the one that other apps open inside, and `other` any that we do not know. */
export type Browser = 'safari' | 'chrome' | 'edge' | 'firefox' | 'samsung' | 'opera' | 'app' | 'other';
export type System = 'iphone' | 'ipad' | 'android' | 'other';
/**
 * How the game is installed there. `steps` are done by hand in that browser and `elsewhere` needs another one, which is `in`. Whatever this says, a browser
 * that offers its own button goes first: see index.ts.
 */
export type Way = { how: 'steps'; system: System; browser: Browser; /** Safari up to 18 has its button to share always in sight. Since 26 it may be behind another one. */ old?: boolean } | { how: 'elsewhere'; system: System; in: 'safari' | 'chrome' | 'none'; /** It is inside another app, which usually has a way out to the browser. */ app: boolean };

/** Apps that open links without leaving them. They cannot install anything, and some do not keep what one does. */
const APPS = /\b(FBAN|FBAV|FB_IAB|Instagram|Messenger|BytedanceWebview|musical_ly|TikTok|Snapchat|Twitter|LinkedInApp|Pinterest|MicroMessenger|WhatsApp|Discord|Telegram|Line\/|GSA\/)/i;
/** The first iOS where a browser that is not Safari can put pages on the home screen. */
const OTHERS_CAN = [16, 4] as const;

/** What an iPhone or an iPad says of its version, or null when it pretends to be a Mac. */
function iosVersion(agent: string): [number, number] | null { const m = /\bOS (\d+)[_.](\d+)/.exec(agent); return m ? [Number(m[1]), Number(m[2])] : null; }

export function systemOf({ agent, touches }: Clues): System {
  if (/iPhone|iPod/.test(agent)) return 'iphone';
  // An iPad asks for the pages of a computer, and says that it is a Mac. No Mac has a screen to touch.
  if (/iPad/.test(agent) || (/Macintosh/.test(agent) && touches > 1)) return 'ipad';
  return /Android/.test(agent) ? 'android' : 'other';
}

export function browserOf({ agent, touches }: Clues): Browser {
  const system = systemOf({ agent, touches }), apple = system === 'iphone' || system === 'ipad';
  if (APPS.test(agent) || (system === 'android' && /; wv\)/.test(agent))) return 'app';
  if (apple) {
    if (/CriOS/.test(agent)) return 'chrome'; if (/EdgiOS/.test(agent)) return 'edge'; if (/FxiOS/.test(agent)) return 'firefox';
    if (/OPiOS|OPT\/|OPX\/|DuckDuckGo|Ddg\/|YaBrowser|Focus\/|Klar\/|Brave|UCBrowser|Vivaldi/.test(agent)) return 'other';
    // Every browser says Safari, also the ones that are not. What does not is a page inside an app.
    return /Safari\//.test(agent) ? 'safari' : 'app';
  }
  if (/EdgA?\//.test(agent)) return 'edge'; if (/SamsungBrowser/.test(agent)) return 'samsung'; if (/OPR\//.test(agent)) return 'opera';
  if (/DuckDuckGo|Ddg\/|YaBrowser|MiuiBrowser|HuaweiBrowser|UCBrowser|UCWEB|Focus\/|Klar\/|HeyTapBrowser|VivoBrowser|Silk\//.test(agent)) return 'other';
  return /Firefox\//.test(agent) ? 'firefox' : /Chrome\//.test(agent) ? 'chrome' : 'other';
}

export function wayOf(clues: Clues): Way {
  const system = systemOf(clues), browser = browserOf(clues), { agent } = clues;
  if (system === 'iphone' || system === 'ipad') {
    if (browser === 'app' || browser === 'other') return { how: 'elsewhere', system, in: 'safari', app: browser === 'app' };
    if (browser === 'safari') return { how: 'steps', system, browser, old: Number(/Version\/(\d+)/.exec(agent)?.[1] ?? 99) < 26 };
    const v = iosVersion(agent); if (v && (v[0] < OTHERS_CAN[0] || (v[0] === OTHERS_CAN[0] && v[1] < OTHERS_CAN[1]))) return { how: 'elsewhere', system, in: 'safari', app: false };
    return { how: 'steps', system, browser };
  }
  if (system === 'android') return browser === 'app' || browser === 'other' ? { how: 'elsewhere', system, in: 'chrome', app: browser === 'app' } : { how: 'steps', system, browser };
  // A tablet with Windows or a Chromebook, or one with Android that asks for the pages of a computer.
  return browser === 'chrome' || browser === 'edge' || browser === 'samsung' || browser === 'opera' ? { how: 'steps', system, browser } : { how: 'elsewhere', system, in: 'none', app: false };
}
