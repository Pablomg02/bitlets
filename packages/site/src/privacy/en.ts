import { GITHUB, GITHUB_PAGES } from '../site.ts';
import { CLOUDFLARE, type Facts } from '../../../server/src/legal/index.ts';
import { PAGES, type PrivacyTexts } from './index.ts';

export const en: PrivacyTexts = {
  title: 'Privacy', lead: 'This website is for reading. It asks you for no data and does not follow you.', revised: 'Text revised on',
  body: (f, play, elsewhere) => { const onPages = f.hosting === PAGES; return `
<h2>What there is not</h2>
<ul class="plain">
<li><strong>Cookies${f.network ? ' of our own' : ''}.</strong> The website keeps nothing in your browser to recognise you.${f.network ? ` ${f.network} may add cookies of its own to tell people from attacks${f.cloudflare ? ', such as <code>__cf_bm</code>, which expires after half an hour without activity' : ''}.` : ''} That is why there is no cookie notice.</li>
<li><strong>Trackers.</strong> No ads and no visit counters either.</li>
<li><strong>Forms or accounts.</strong> Accounts belong to the game.</li>
<li><strong>Things from other companies.</strong> The fonts, the pictures and the programs come from this server. While you read a page, your browser asks nobody else for anything.</li>
</ul>
<h2>Your IP address</h2>
${onPages ? `<p>GitHub serves this website and needs your address to send you the pages, as on any website. It also <a href="${GITHUB_PAGES}">writes it down for security</a>, whether or not you have an account there. Whoever runs the website cannot see those notes.</p>` : `<p>The server needs it to send you the pages, as on any website. ${f.noLogs ? 'It uses it at that moment and does not write it down. When something fails, it notes what was asked for and what happened, without your address or your browser.' : `It may also note it to find faults. ${f.logs ? `The notes are kept for <strong>${f.logs}</strong>` : 'Whoever runs the website has not said how long the notes are kept'}.`}</p>`}
${f.network && !onPages ? `<p>${network(f)}</p>
` : ''}<p>European law allows it for a legitimate interest: showing you what you ask for and keeping the website running (article 6.1.f of the GDPR).</p>
<h2>Who answers for this website</h2>
${f.operator && f.contact ? `<p><strong>${f.operator}</strong> runs the website${onPages ? '' : ' and decides about this data'}. Write to ${f.contact}.</p>`
    : `<p>${f.operator ? `<strong>${f.operator}</strong> runs the website, but has not said how to write to them` : f.contact ? `Whoever runs the website has not said their name. Their contact is ${f.contact}` : 'Whoever runs the website has not said their name or how to write to them'}. The law asks for both.</p>`}
${onPages ? `<p>GitHub belongs to another company, which decides what it writes down and for how long. It can keep it in the United States and in other countries outside the European Economic Area. <a href="${GITHUB}">Its privacy statement</a> explains it.</p>` : `<p>${f.country ? `The server is in ${f.country}${f.hosting ? `, on a machine from ${f.hosting}` : ''}.${f.outside ? ' That country is outside the European Economic Area.' : ''}` : f.hosting ? `The server is on a machine from ${f.hosting}. They have not said in which country.` : 'They have not said in which country the server is or whose machine it is.'}${f.hosting ? ' That company handles the data only to run the machine.' : ''} Nobody else receives what your visit leaves, unless a law requires it.</p>`}
<h2>Your rights</h2>
<p><strong>You can object</strong> at any time to the use of your data, for reasons of your own situation.</p>
${onPages ? `<p>You can also ask what data there is about you, get a copy, correct it, delete it or limit its use. Whoever runs the website keeps nothing about your visit. For what GitHub has written down, ask GitHub: its statement says how.</p>` : `<p>You can also ask what data there is about you, get a copy, correct it, delete it or limit its use.${f.noLogs ? ` As the website does not write down who visits it, there will normally be nothing${f.network ? ` but what ${f.network} has` : ''}.` : ''}</p>`}
<p>It is free and the answer takes a month at most. If it is complicated it can take two more, and you will be told so within the first. Your message is kept for three years at most, to answer you and because the law asks to be able to prove it (article 6.1.c).${f.byEmail ? ' It also goes through the email provider of whoever runs the website.' : ''}</p>
<p>If something does not convince you, you can complain to the data protection authority of your country. In Spain it is the <a href="https://www.aepd.es">AEPD</a>. Here are <a href="https://www.edpb.europa.eu/about-edpb/our-members_en">the others in Europe</a>.</p>
<h2>If you leave</h2>
${!play ? `<p>The game has not opened yet. When it does, it will have its own privacy page, because it does keep data, above all if you create an account.</p>` : `<p>The <strong>Play</strong> button takes you to the game server. That one does keep data, above all if you create an account, and explains it on <a href="${play}">its privacy page</a>.</p>`}
${elsewhere ? `<p>The code is on ${elsewhere}, which may have other rules.</p>` : `<p>The code is on GitHub, which belongs to another company and has <a href="${GITHUB}">its own rules</a>.</p>`}`; },
};
/** The company that the visits pass through before they get to the server. */
const network = (f: Facts) => `Before it gets there, your visit goes through ${f.network}, which sees your address and the pages you ask for. It works for whoever runs the website: it brings the visits to the server and protects it. ${f.cloudflare
  ? `It keeps your address in its logs for a time that it does not specify. It may handle the data in the United States and other countries outside the European Economic Area, with the safeguards of <a href="${CLOUDFLARE.contract}">its contract</a>: the Data Privacy Framework and the European standard clauses. It also makes statistics out of the traffic to protect its network, and <a href="${CLOUDFLARE.policy}">answers for that itself</a>.`
  : 'Whoever runs the website has not said how long that company keeps your address, or in which countries.'}`;
