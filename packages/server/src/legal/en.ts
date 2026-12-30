import { list, rows } from './html.ts';
import type { Facts, LegalTexts } from './index.ts';

const age = (f: Facts) => `To create an account you have to be ${f.minimumAge}, or have permission from your mother, father or guardian.${f.signup ? '' : ' Right now this server does not take new accounts.'}`;
const operator = (f: Facts) => (f.operator ? `<b>${f.operator}</b>` : 'whoever runs the server');

export const en: LegalTexts = {
  other: 'Español', skip: 'Go to the text', pages: 'Legal pages', revised: 'Text revised on', tabs: { privacy: 'Privacy', terms: 'Terms', notice: 'Legal notice' },

  privacy: (f) => `<h1>Privacy</h1>
${list([
    'You can play without an account. Nothing with your name stays when you leave.',
    'With an account we keep the name you choose, your password in a form nobody can read and what you earn by playing.',
    'We ask for no email, there are no ads or trackers, and we sell no data.',
    'Other people see your name. Do not use your real one.',
    'You can download or delete everything whenever you like, in <b>Account</b>.',
  ])}
<h2>Who answers for your data</h2>
${f.operator && f.contact ? `<p><b>${f.operator}</b> runs this server and decides about your data. For anything you need, write to ${f.contact}. Every Bitlets server is on its own: what this one keeps goes to no other.</p>`
    : `<p class="missing">${f.operator ? `<b>${f.operator}</b> runs this server, but has not said how to write to them` : f.contact ? `Whoever runs this server has not said their name. Their contact is ${f.contact}` : 'Whoever runs this server has not said their name or how to write to them'}. The law asks for both. While they are missing, you had better not create an account here.</p>`}
<h2>What we keep, why, and for how long</h2>
${rows([
    ['Your account', `Name, look, password, recovery code, and when you created it and last used it. Also your tokens, weapons, collection and statistics. It is what it takes for you to carry on where you left off. Until you delete it or go <b>${f.inactive}</b> without using it.`],
    ['Your sessions', 'Browser and system, such as Firefox on Linux, when you signed in and when you last used it. That way you can see if one is not yours. Until you close it or <b>60 days</b> pass.'],
    ['Two-step verification', 'If you turn it on, the key of your app, encrypted, and your backup codes. Until you turn it off.'],
    ['Recent changes', 'Your previous name, <b>30 days</b>, so nobody can pass for you. Your previous recovery code, <b>7 days</b>, in case an intruder changed it. Security notices, until you close them.'],
    ['Your IP address', 'Only in the memory of the server and for <b>a few hours</b> at most, to slow down anyone who tries passwords or floods it.'],
    ['Matches', 'In memory while they last. Nobody records them. If you play without an account and upload tokens, they wait <b>15 minutes</b> in case you create one.'],
    ['Counters', `Totals for each day, to balance the game: which weapons are used, where people go. They carry no names, though if only one person plays that day they are theirs. <b>${f.telemetry}</b>.`],
    ['Backups', f.noBackups ? 'There are none: if the server breaks, the accounts are lost.' : `Of the accounts, in case something breaks. What you delete stays in them until they expire: ${f.backups ? `<b>${f.backups}</b>` : 'whoever runs the server has not said when'}.`],
    ['Logs', f.noLogs ? 'None of them keeps your IP address.' : `The program that takes the connections may write down your IP address, to find faults and attacks. ${f.logs ? `<b>${f.logs}</b>` : 'Whoever runs the server has not said for how long'}.`],
  ])}
${f.changed ? '<p>This server uses a changed version of the game. If it keeps anything else, whoever runs it has to tell you.</p>' : ''}
<h2>Why the law lets us</h2>
<p>What belongs to your account, because without it we cannot give you what you ask for when you create it (article 6.1.b of the GDPR, the European data law). The rest, for a legitimate interest (6.1.f): protecting the accounts and the server, having a ranking, balancing the game and not losing data.</p>
<h2>Who else sees it</h2>
<p>In a match, others see your name and your look. The ranking shows anyone the name and tokens of the 20 who have most. We give data to nobody else, unless a law makes us.</p>
<p>${where(f)}</p>
<h2>What stays in your browser</h2>
<p>If you sign in to an account, the cookie <code>bitlets_session</code>, so we do not ask for your password every time. It lasts 60 days or until you sign out. When you change something in the menu, <code>bitlets</code>: your options, your guest name and your look, until you clear the data of this site. Neither is used to follow you, so there is no notice to accept.</p>
<h2>Your rights and where to use them</h2>
${rows([
    ['See and take your data', '<b>Account</b>, Your data, <b>Download</b>. It has everything except the keys that protect your account.'],
    ['Correct it', '<b>Account</b>, Name, <b>Change</b>. Your look, in <b>Your bit</b>.'],
    ['Delete what you played', '<b>Account</b>, Statistics and collection, <b>Start over</b>.'],
    ['Delete everything', '<b>Account</b>, Delete account, <b>Delete</b>. It is immediate and for good.'],
    ['Object or limit it', `You can ask us to stop using something, such as your name in the ranking. ${f.contact ? `Write to ${f.contact}` : 'That takes a contact, and this server gives none'}.`],
    ['Complain', 'To the data protection authority of your country. In Spain it is the <a href="https://www.aepd.es">AEPD</a>. <a href="https://www.edpb.europa.eu/about-edpb/about-edpb/members_en">The others in Europe</a>.'],
  ])}
<p>It is free and the answer takes a month at most. We will never ask for your password or your codes.</p>
<h2>Age</h2>
<p>${age(f)}</p>`,

  terms: (f) => `<h1>Terms of use</h1>
<p>These are the rules of <b>${f.server}</b>. By playing here you accept them. Other Bitlets servers may have others.</p>
<h2>Who can play</h2>
<p>Without an account, anyone. ${age(f)}</p>
<h2>Names</h2>
<p>Choose one you could say in class. Names that insult or attack someone, sexual ones, those that pass for another person and those that give away anyone's personal details are not allowed. ${f.contact ? `If you see one, write to ${f.contact} and say which.` : ''}</p>
<h2>Fair play</h2>
${list([
    'Tricking and betraying other bits is allowed. That is what the game is about.',
    'Do not use programs that play for you or give you an advantage.',
    'If you find a fault, report it instead of taking advantage of it.',
    'Do not attack the server or get into accounts that are not yours.',
  ])}
<h2>Tokens</h2>
<p>They are points. They are worth no money: we do not sell them and never will, and you cannot sell them either. The same goes for weapons, skins and accounts. You can lose them by playing, and if you save more than ${f.safeTokens}, those above that shrink a little every day you do not play. The rules and the numbers can change to keep the game balanced.</p>
<h2>If someone breaks the rules</h2>
<p>Depending on how serious it is, ${operator(f)} can change their name, delete their account or keep them out. If it happens to you and you think it is a mistake, write${f.contact ? ` to ${f.contact}` : ''}: they will tell you why and look at it again.</p>
<h2>What we cannot promise</h2>
<p>This server is free. It can fail, lose data or close. If it is going to close for good, we will try to say so first, so that you can download your data. None of this takes away the rights the law gives you.</p>
<h2>Your account</h2>
<p>You can delete it whenever you like. Keep your password and your recovery code safe: we ask for no email, so without them we cannot give it back to you. If you go ${f.inactive} without using it, it is deleted.</p>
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
  if (f.country && f.hosting) return `The server is in ${f.country}, on a machine from ${f.hosting}.`;
  if (f.country) return `The server is in ${f.country}.`;
  return f.hosting ? `The server is on a machine from ${f.hosting}. They have not said in which country.` : 'Whoever runs the server has not said which country it is in or whose machine it is.';
}
