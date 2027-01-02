import { CLOUDFLARE, list, rows } from './html.ts';
import type { Facts, LegalTexts } from './index.ts';

const age = (f: Facts) => `To create an account you have to be at least ${f.minimumAge}, or have permission from your mother, father or guardian.${f.signup ? '' : ' Right now this server does not take new accounts.'}`;
const operator = (f: Facts) => (f.operator ? `<b>${f.operator}</b>` : 'whoever runs the server');

export const en: LegalTexts = {
  other: 'Español', skip: 'Go to the text', pages: 'Legal pages', revised: 'Text revised on', tabs: { privacy: 'Privacy', terms: 'Terms', notice: 'Legal notice' },

  privacy: (f) => `<h1>Privacy</h1>
${list([
    'You can play without an account. Nothing with your name stays when you leave.',
    'With an account we keep your name, your progress and your password, in a form nobody can read.',
    'No email, no ads, no trackers. We sell no data.',
    ...(f.network ? [`Everything goes through ${f.network}${f.cloudflare ? ', which can see it' : ' before it gets here'}.`] : []),
    'Others see your name: do not use your real one.',
    'In <b>Account</b> you can download or delete everything.',
  ])}
<h2>Who answers for your data</h2>
${f.operator && f.contact ? `<p><b>${f.operator}</b> runs this server and decides about your data. Write to ${f.contact}.${f.network ? '' : ' What this server keeps goes to no other.'}</p>`
    : `<p class="missing">${f.operator ? `<b>${f.operator}</b> runs this server, but has not said how to write to them` : f.contact ? `Whoever runs this server has not said their name. Their contact is ${f.contact}` : 'Whoever runs this server has not said their name or how to write to them'}. The law asks for both. While they are missing, you had better not create an account here.</p>`}
<h2>What we keep, why, and for how long</h2>
${rows([
    ['Your account', `Name, password, recovery code, look, tokens, what you have bought and built with them, inventory, statistics and collection, your city, league and errands, your best round of the week in the firing range, and when you created and last used it. So you can carry on where you left off. Until you delete it or go <b>${f.inactive}</b> without using it, a month more if the server has been stopped.${f.shortened ? ' If we told you longer the last time you used it, that is what counts.' : ''}`],
    ['Your sessions', 'Browser and system, such as Firefox on Linux, and when you signed in and last used it, to spot one that is not yours. Until you close it, or <b>3 days</b> without using it. If you asked to stay signed in, <b>60 days</b>.'],
    ['Security', 'With two-step verification, the key of your app, encrypted, and your backup codes, until you turn it off. Your previous recovery code, <b>7 days</b>. Your previous name, <b>30 days</b> from when you know it changed. Security notices, until you close them.'],
    f.suggestions ? ['Your suggestions', 'What you write and when, to improve the game. If you send it signed in, with your account, so that we can thank you. Only whoever runs the server reads it, and may pass the idea on to those who make the game, without your name. <b>1 year</b>, or until you delete your account.'] : null,
    ['Reported plots', 'Who reports, whose plot it is and when, so that we look at it. <b>90 days</b>, or until either account is deleted.'],
    ['Your IP address', `To stop people who try passwords or flood the server. ${f.network ? 'Here, only' : 'Only'} in memory, while you play and <b>an hour</b> more at most.`],
    ['Matches', 'In memory while they last, and up to <b>a day</b> how yours ended without you; nobody records them. What you upload without an account waits <b>15 minutes</b>, without your name, for you to create one.'],
    ['Counters', `Daily or weekly totals without names, to improve the game: where people go, weapons used and by how many, tokens taken out, and whether they play again. From accounts’ dates we count how many come back. With only one player, they are theirs. They are kept for <b>${f.telemetry}</b>. Your account stays in memory until midnight, to count you once.`],
    ['Backups', f.noBackups ? 'There are none: if the server breaks, the accounts are lost.' : `Of the accounts, in case something breaks. What you delete stays in them for ${f.backups ? `<b>${f.backups}</b>` : 'a time that whoever runs the server has not said'}. Your account number, without your name, stays until no backup has it, so none brings it back.`],
    ['Logs', f.noLogs ? `None of ${f.network ? 'ours' : 'them'} keeps your IP address.` : `The program that takes the connections may note your IP address to find faults. ${f.logs ? `They are kept for <b>${f.logs}</b>` : 'Whoever runs the server has not said for how long'}.`],
  ])}
${f.changed ? '<p>This server uses a changed version of the game. If it keeps anything else, whoever runs it has to tell you.</p>' : ''}
<h2>Why the law lets us</h2>
<p>Your account, because without that data we cannot give you one (article 6.1.b of the GDPR, the European law). ${f.contact ? 'What you write to us about your data, because the law makes us answer and prove it (6.1.c). ' : ''}The rest, for a legitimate interest (6.1.f): protecting accounts and the server, the rankings, the city, a balanced game${f.suggestions ? ', a better one with your suggestions' : ''}${f.contact ? ', not losing data and answering other messages' : ' and not losing data'}.</p>
<h2>Who else sees it</h2>
<p>In a match, others see your name, look and league. Unless you hide, the ranking shows anyone the names and tokens of the top 20, those in your league also see your points and place, and your neighbours in the city, your plot and your best round of the week in the firing range. ${where(f)}${f.hosting ? ' That company handles the data only to run the machine.' : ''}${f.network ? `</p>\n<p>${network(f)}` : ''}${f.byEmail ? ' What you write to us also goes through the company that handles our email.' : ''}${f.network ? ' We give nothing to anybody else unless a law requires it.' : f.hosting || f.country ? ' Nobody else gets anything unless a law requires it.' : ''}</p>
<h2>What stays in your browser</h2>
<p>If you sign in, the cookie <code>bitlets_session</code>, or <code>__Host-bitlets_session</code> with HTTPS, keeps you in until you close the browser, or for 60 days if you tick “Keep me signed in”. When you play or change something in the menu, <code>bitlets</code> keeps your options, your last and next outfit, what the game has shown you and opened, guest name and look until you clear this site’s data. If you play without an account, <code>bitlets-back</code> lets you go back to your match until it ends or you close the tab.${cookies(f)} None of it follows you, so there is no cookie notice.</p>
<h2>Your rights and where to use them</h2>
<p><b>You can object</b> at any time to what we do for a legitimate interest, for reasons of your own situation. ${f.contact ? `Write to ${f.contact}.` : 'Except for the ranking, that takes a contact, and this server gives none.'}</p>
${rows([
    ['See and take your data', '<b>Account</b>, Your data, <b>Download</b>. Everything but the keys that protect it.'],
    ['Correct it', '<b>Account</b>, Name, <b>Change</b>. Your look, in <b>Your bit</b>.'],
    ['Delete what you played', '<b>Account</b>, Statistics and collection, <b>Start over</b>.'],
    ['Delete everything', `<b>Account</b>, Delete account, <b>Delete</b>. At once and for good${f.noBackups ? '' : '. From the backups, when they expire'}.`],
    ['Leave the ranking', '<b>Account</b>, Ranking, <b>Hide me</b>.'],
    ['Limit its use', f.contact ? `Write to ${f.contact}.` : 'That takes a contact, and this server gives none.'],
    ['Complain', 'To the data protection authority of your country. In Spain, the <a href="https://www.aepd.es">AEPD</a>. <a href="https://www.edpb.europa.eu/about-edpb/our-members_en">Others in Europe</a>.'],
  ])}
<p>It is free. ${f.contact ? 'If you write, the answer takes a month at most. If it is complicated it can take two more, and we will tell you within the first. Your message is kept for three years at most. ' : ''}Nobody will ask for your password or your codes.</p>`,

  terms: (f) => `<h1>Terms of use</h1>
<p>These are the rules of <b>${f.server}</b>. By playing here you accept them. Other Bitlets servers may have others.</p>
<h2>Who can play</h2>
<p>Without an account, anyone. ${age(f)}</p>
<h2>Names</h2>
<p>Choose one you could say in class. Names that insult or attack someone, sexual ones, those that pass for another person and those that give away anyone’s personal details are not allowed. The same goes for what you draw on your plot. ${f.contact ? `If you see one, write to ${f.contact} and say which.` : ''}</p>
<h2>Fair play</h2>
${list([
    'Tricking and betraying other bits is allowed. That is what the game is about.',
    'Do not use programs that play for you or give you an advantage.',
    'If you find a fault, report it instead of taking advantage of it.',
    'Do not attack the server or get into accounts that are not yours.',
  ])}
<h2>Tokens</h2>
<p>They are points. They are worth no money: we do not sell them and never will, and you cannot sell them either. The same goes for weapons, skins and accounts. You can lose them by playing, or spend them on looks for your bit, which cannot be returned, on equipment for matches, which you can lose too, and on your plot, where selling gives part of it back. The rules and the numbers can change to keep the game balanced.</p>
${f.suggestions ? '<h2>Suggestions</h2>\n<p>If you send us an idea, you let this server and those who make Bitlets use it, for free and without asking you again. We do not promise to do it, or any reward. Do not send anything that belongs to somebody else.</p>\n' : ''}<h2>If someone breaks the rules</h2>
<p>Depending on how serious it is, ${operator(f)} can change their name, delete their account or keep them out. If it happens to you and you think it is a mistake, write${f.contact ? ` to ${f.contact}` : ''}: they will tell you why and look at it again.</p>
<h2>What we cannot promise</h2>
${f.alpha ? '<p>While the game is in alpha, we may set everyone’s progress back to zero. We will say so first in the game.</p>\n' : ''}<p>This server is free. It can fail, lose data or close. If it is going to close for good, we will try to say so first, so that you can download your data. None of this takes away the rights the law gives you.</p>
<h2>Your account</h2>
<p>You can delete it whenever you like. Keep your password safe, and ask for a recovery code in case you forget it: we ask for no email, so without either of them we cannot give it back to you. If you go ${f.inactive} without using it, it is deleted.</p>
<h2>The game is free software</h2>
<p>You can copy Bitlets, change it and open a server of your own. The licences of its code (<a href="https://www.gnu.org/licenses/agpl-3.0.html">AGPL-3.0</a>) and of its pictures and sounds (<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>) allow it. These terms are only for using this server and take none of that away. Its code is at ${f.source}.</p>
<h2>If they change</h2>
<p>The new ones will be on this page, with their date. If you do not agree with them, you can leave and delete your account.</p>`,

  notice: (f) => `<h1>Legal notice</h1>
${rows([
    ['Server', f.server],
    ['Who runs it', f.operator ?? '<span class="missing">They have not said</span>'],
    ['Contact', f.contact ?? '<span class="missing">They have not said</span>'],
    f.details ? ['Other details', f.details] : null,
    ['Where it is', where(f)],
    ['Code of the game', f.source],
  ])}
${f.operator && f.contact ? '' : '<p>The game writes this page with what each server says about itself. This one has yet to say who answers for it.</p>'}
<p>${f.contact ? `To report an offensive name or something you believe is illegal, write to ${f.contact} and say what it is and where you saw it. ` : ''}Bitlets is free software and anyone can open a server. Only whoever runs this one answers for it.</p>`,
};

function where(f: Facts): string {
  const outside = f.outside ? ' That country is outside the European Economic Area.' : '';
  if (f.country) return `The server is in ${f.country}${f.hosting ? `, on a machine from ${f.hosting}` : ''}.${outside}`;
  return f.hosting ? `The server is on a machine from ${f.hosting}. They have not said in which country.` : 'Whoever runs the server has not said which country it is in or whose machine it is.';
}
/** The company that the connections pass through before they get here. What it publishes of itself is in docs/privacy.md. */
const network = (f: Facts) => (f.cloudflare ? `Your connection goes through ${f.network}, which can see all that you send and get, password included, and your IP address. It protects us from attacks, ${ofCloudflare}`
  : `Your connection goes through ${f.network}, which sees your IP address. If it opens the encryption, it can also see what you send and get, password included. ${unsaid('the server')}`);
/** The rest is the same for the website. */
export const ofCloudflare = `with help from other companies. It keeps your IP address, without saying for how long. It may take data outside the EU, to the United States and other countries, under the Data Privacy Framework and the standard clauses of <a href="${CLOUDFLARE.contract}">its contract</a>. On its own account it uses data such as your IP address to <a href="${CLOUDFLARE.policy}">protect and improve its services</a>.`;
export const unsaid = (what: string) => `Whoever runs ${what} has not said whether it does, how long it keeps your address, or in which countries.`;
export const cookies = (f: Facts) => (f.network ? ` ${f.network} may add its own against attacks${f.cloudflare ? ', such as <code>__cf_bm</code>, which goes after half an hour without use' : ''}.` : '');
