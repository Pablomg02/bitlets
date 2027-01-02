import { CLOUDFLARE, list, rows } from './html.ts';
import type { Facts, LegalTexts } from './index.ts';

const age = (f: Facts) => `Para crear una cuenta hay que tener al menos ${f.minimumAge} años, o el permiso de tu madre, tu padre o tu tutor.${f.signup ? '' : ' Ahora mismo este servidor no admite cuentas nuevas.'}`;
const operator = (f: Facts) => (f.operator ? `<b>${f.operator}</b>` : 'quien lleva el servidor');

export const es: LegalTexts = {
  other: 'English', skip: 'Ir al texto', pages: 'Páginas legales', revised: 'Texto revisado el', tabs: { privacy: 'Privacidad', terms: 'Condiciones', notice: 'Aviso legal' },

  privacy: (f) => `<h1>Privacidad</h1>
${list([
    'Puedes jugar sin cuenta. Al salir no queda nada con tu nombre.',
    'Con una cuenta guardamos tu nombre, tu progreso y tu contraseña, de forma que nadie puede leerla.',
    'Ni correo, ni anuncios, ni rastreadores. No vendemos datos.',
    ...(f.network ? [`Todo pasa por ${f.network}${f.cloudflare ? ', que puede verlo' : ' antes de llegar aquí'}.`] : []),
    'Los demás ven tu nombre: no uses el de verdad.',
    'En <b>Cuenta</b> puedes descargar o borrar todo.',
  ])}
<h2>Quién responde de tus datos</h2>
${f.operator && f.contact ? `<p><b>${f.operator}</b> lleva este servidor y decide sobre tus datos. Escríbele a ${f.contact}.${f.network ? '' : ' Lo que guarda este servidor no llega a ningún otro.'}</p>`
    : `<p class="missing">${f.operator ? `<b>${f.operator}</b> lleva este servidor, pero no ha dicho cómo escribirle` : f.contact ? `Quien lleva este servidor no ha dicho cómo se llama. Su contacto es ${f.contact}` : 'Quien lleva este servidor no ha dicho cómo se llama ni cómo escribirle'}. La ley le pide las dos cosas. Mientras falten, es mejor que no crees una cuenta aquí.</p>`}
<h2>Qué guardamos, para qué y hasta cuándo</h2>
${rows([
    ['Tu cuenta', `Nombre, contraseña, código de recuperación, aspecto, tokens, lo que has comprado y construido con ellos, inventario, estadísticas y colección, tu ciudad, liga y encargos, tu mejor ronda de la semana en el campo de tiro, y cuándo la creaste y la usaste por última vez. Para que sigas donde lo dejaste. Hasta que la borres o pases <b>${f.inactive}</b> sin usarla, un mes más si el servidor ha estado parado.${f.shortened ? ' Si te dijimos más tiempo la última vez que la usaste, vale ese.' : ''}`],
    ['Tus sesiones', 'Navegador y sistema, como Firefox en Linux, y cuándo entraste y la usaste por última vez, por si alguna no es tuya. Hasta que la cierres o pases <b>3 días</b> sin usarla. Si pediste mantenerla abierta, <b>60 días</b>.'],
    ['Seguridad', 'Con la verificación en dos pasos, la clave de tu aplicación, cifrada, y tus códigos de reserva, hasta que la desactives. Tu código de recuperación anterior, <b>7 días</b>. Tu nombre anterior, <b>30 días</b> desde que sabes que cambió. Los avisos de seguridad, hasta que los cierres.'],
    f.suggestions ? ['Tus sugerencias', 'Lo que escribes y cuándo, para mejorar el juego. Si la envías con la sesión iniciada, con tu cuenta, para poder agradecértelo. Solo la lee quien lleva el servidor, que puede contar la idea, sin tu nombre, a quienes hacen el juego. <b>1 año</b>, o hasta que borres tu cuenta.'] : null,
    ['Avisos de parcelas', 'Quién avisa, de qué parcela y cuándo, para que lo miremos. <b>90 días</b>, o hasta que se borre una de las dos cuentas.'],
    ['Tu dirección IP', `Para frenar a quien prueba contraseñas o satura el servidor. ${f.network ? 'Aquí, solo' : 'Solo'} en memoria, mientras juegas y <b>una hora</b> más como mucho.`],
    ['Las partidas', 'En la memoria mientras duran, y hasta <b>un día</b> cómo acabó la tuya sin ti; nadie las graba. Lo que subas sin cuenta te espera <b>15 minutos</b>, sin tu nombre, por si creas una.'],
    ['Contadores', `Totales sin nombres, por días o semanas, para mejorar el juego: por dónde va la gente, qué armas usa y cuántos las usan, qué tokens saca y si repite partida. Con las fechas de las cuentas contamos cuántas vuelven. Si solo juega una persona, son suyos. Se guardan <b>${f.telemetry}</b>. Para contarte una sola vez, tu cuenta queda en la memoria hasta medianoche.`],
    ['Copias de seguridad', f.noBackups ? 'No hay: si el servidor se estropea, las cuentas se pierden.' : `De las cuentas, por si algo se rompe. Lo que borras sigue en ellas ${f.backups ? `<b>${f.backups}</b>` : 'un tiempo que quien lleva el servidor no ha dicho'}. El número de tu cuenta, sin tu nombre, se queda hasta que ninguna la tenga, para que no vuelva con ellas.`],
    ['Registros', f.noLogs ? `Ninguno${f.network ? ' de los nuestros' : ''} guarda tu dirección IP.` : `El programa que recibe las conexiones puede anotar tu dirección IP para encontrar fallos. ${f.logs ? `Se guardan <b>${f.logs}</b>` : 'Quien lleva el servidor no ha dicho cuánto tiempo'}.`],
  ])}
${f.changed ? '<p>Este servidor usa una versión cambiada del juego. Si guarda algo más, tiene que decírtelo quien lo lleva.</p>' : ''}
<h2>Por qué nos lo permite la ley</h2>
<p>Tu cuenta, porque sin esos datos no podemos dártela (artículo 6.1.b del RGPD, la ley europea). ${f.contact ? 'Lo que nos escribas sobre tus datos, porque la ley obliga a contestarlo y a demostrarlo (6.1.c). ' : ''}Lo demás, por un interés legítimo (6.1.f): proteger las cuentas y el servidor, las clasificaciones, la ciudad, un juego equilibrado${f.suggestions ? ', mejorarlo con tus sugerencias' : ''}${f.contact ? ', no perder datos y contestar a los demás mensajes' : ' y no perder datos'}.</p>
<h2>Quién más los ve</h2>
<p>En la partida, los demás ven tu nombre, aspecto y liga. Salvo que te ocultes, la clasificación enseña a cualquiera el nombre y los tokens de los 20 primeros, los de tu liga ven tus puntos y tu puesto, y tus vecinos de la ciudad, tu parcela y tu mejor ronda de la semana en el campo de tiro. ${where(f)}${f.hosting ? ' Esa empresa trata los datos solo para que la máquina funcione.' : ''}${f.network ? `</p>\n<p>${network(f)}` : ''}${f.byEmail ? ' Lo que nos escribas pasa también por la empresa que lleva nuestro correo.' : ''}${f.network ? ' Nosotros no damos nada a nadie más, salvo que una ley obligue.' : f.hosting || f.country ? ' Nadie más recibe nada, salvo que una ley obligue.' : ''}</p>
<h2>Qué queda en tu navegador</h2>
<p>Si inicias sesión, la cookie <code>bitlets_session</code>, o <code>__Host-bitlets_session</code> con HTTPS, te mantiene dentro hasta que cierres el navegador, o 60 días si marcas «Mantener la sesión abierta». Al jugar o cambiar algo en el menú, <code>bitlets</code> guarda tus opciones, tu último equipo y el próximo, lo que el juego te ha enseñado y abierto, tu nombre de invitado y tu aspecto hasta que borres los datos de esta web. Si juegas sin cuenta, <code>bitlets-back</code> te deja volver a tu partida hasta que acabe o cierres la pestaña.${cookies(f)} Nada de esto te sigue, y por eso no hay aviso de cookies.</p>
<h2>Tus derechos y dónde usarlos</h2>
<p><b>Puedes oponerte</b> en cualquier momento a lo que hacemos por un interés legítimo, por motivos de tu situación particular. ${f.contact ? `Escribe a ${f.contact}.` : 'Salvo para la clasificación, hace falta un contacto, y este servidor no lo da.'}</p>
${rows([
    ['Ver y llevarte tus datos', '<b>Cuenta</b>, Tus datos, <b>Descargar</b>. Todo menos las claves que protegen la cuenta.'],
    ['Corregirlos', '<b>Cuenta</b>, Nombre, <b>Cambiar</b>. El aspecto, en <b>Tu bit</b>.'],
    ['Borrar lo jugado', '<b>Cuenta</b>, Estadísticas y colección, <b>Poner a cero</b>.'],
    ['Borrarlo todo', `<b>Cuenta</b>, Borrar cuenta, <b>Borrar</b>. Al momento y para siempre${f.noBackups ? '' : '. De las copias, cuando caducan'}.`],
    ['Salir de la clasificación', '<b>Cuenta</b>, Clasificación, <b>Ocultarme</b>.'],
    ['Limitar su uso', f.contact ? `Escribe a ${f.contact}.` : 'Hace falta un contacto, y este servidor no lo da.'],
    ['Reclamar', 'Ante la autoridad de protección de datos de tu país. En España, la <a href="https://www.aepd.es">AEPD</a>. <a href="https://www.edpb.europa.eu/about-edpb/our-members_en">Otras de Europa</a>.'],
  ])}
<p>Es gratis. ${f.contact ? 'Si escribes, la respuesta tarda un mes como mucho. Si es complicado puede tardar dos más, y te avisaremos dentro del primero. Tu mensaje se guarda tres años como mucho. ' : ''}Nadie te pedirá la contraseña ni los códigos.</p>`,

  terms: (f) => `<h1>Condiciones de uso</h1>
<p>Son las reglas de <b>${f.server}</b>. Al jugar aquí las aceptas. Otros servidores de Bitlets pueden tener otras.</p>
<h2>Quién puede jugar</h2>
<p>Sin cuenta, cualquiera. ${age(f)}</p>
<h2>Nombres</h2>
<p>Elige uno que podrías decir en clase. No valen los que insultan o atacan a alguien, los sexuales, los que se hacen pasar por otra persona ni los que cuentan datos personales de alguien. Lo mismo vale para lo que dibujes en tu parcela. ${f.contact ? `Si ves uno así, escribe a ${f.contact} y di cuál es.` : ''}</p>
<h2>Juego limpio</h2>
${list([
    'Engañar y traicionar a otros bits está permitido. De eso va el juego.',
    'No uses programas que jueguen por ti o te den ventaja.',
    'Si encuentras un fallo, cuéntalo en vez de aprovecharlo.',
    'No ataques el servidor ni entres en cuentas de otros.',
  ])}
<h2>Tokens</h2>
<p>Son puntos. No valen dinero: no los vendemos ni los venderemos, y tampoco puedes venderlos tú. Lo mismo pasa con las armas, las skins y las cuentas. Puedes perderlos jugando, o gastarlos en aspectos para tu bit, que no se devuelven, en equipo para las partidas, que también puedes perder, y en tu parcela, donde al vender recuperas una parte. Las reglas y los números pueden cambiar para que el juego esté equilibrado.</p>
${f.suggestions ? '<h2>Sugerencias</h2>\n<p>Si nos mandas una idea, dejas que la usen este servidor y quienes hacen Bitlets, gratis y sin volver a preguntarte. No prometemos hacerla, ni ninguna recompensa. No mandes nada que sea de otra persona.</p>\n' : ''}<h2>Si alguien no cumple</h2>
<p>Según lo grave que sea, ${operator(f)} puede cambiarle el nombre, borrarle la cuenta o cerrarle el paso. Si te pasa y crees que es un error, escribe${f.contact ? ` a ${f.contact}` : ''}: te dirá por qué y lo mirará otra vez.</p>
<h2>Lo que no podemos prometer</h2>
${f.alpha ? '<p>Mientras el juego esté en alfa, podemos poner a cero el progreso de todos. Avisaremos antes en el juego.</p>\n' : ''}<p>Este servidor es gratis. Puede fallar, perder datos o cerrar. Si va a cerrar para siempre, intentaremos avisar antes para que descargues tus datos. Nada de esto te quita los derechos que te da la ley.</p>
<h2>Tu cuenta</h2>
<p>Puedes borrarla cuando quieras. Guarda bien la contraseña y pide un código de recuperación por si la olvidas: no pedimos correo, así que sin ninguno de los dos no podemos devolvértela. Si pasas ${f.inactive} sin usarla, se borra.</p>
<h2>El juego es libre</h2>
<p>Puedes copiar Bitlets, cambiarlo y abrir tu propio servidor. Lo permiten las licencias de su código (<a href="https://www.gnu.org/licenses/agpl-3.0.html">AGPL-3.0</a>) y de sus imágenes y sonidos (<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es">CC BY-SA 4.0</a>). Estas condiciones son solo para usar este servidor y no te quitan nada de eso. Su código está en ${f.source}.</p>
<h2>Si cambian</h2>
<p>Las nuevas estarán en esta página, con su fecha. Si no te convencen, puedes irte y borrar tu cuenta.</p>`,

  notice: (f) => `<h1>Aviso legal</h1>
${rows([
    ['Servidor', f.server],
    ['Quién lo lleva', f.operator ?? '<span class="missing">No lo ha dicho</span>'],
    ['Contacto', f.contact ?? '<span class="missing">No lo ha dicho</span>'],
    f.details ? ['Otros datos', f.details] : null,
    ['Dónde está', where(f)],
    ['Código del juego', f.source],
  ])}
${f.operator && f.contact ? '' : '<p>Esta página la escribe el juego con lo que cada servidor dice de sí mismo. A este le falta decir quién responde de él.</p>'}
<p>${f.contact ? `Para avisar de un nombre ofensivo o de algo que creas ilegal, escribe a ${f.contact} y di qué es y dónde lo has visto. ` : ''}Bitlets es un juego libre y cualquiera puede abrir un servidor. De este responde solo quien lo lleva.</p>`,
};

function where(f: Facts): string {
  const outside = f.outside ? ' Ese país está fuera del Espacio Económico Europeo.' : '';
  if (f.country) return `El servidor está en ${f.country}${f.hosting ? `, en una máquina de ${f.hosting}` : ''}.${outside}`;
  return f.hosting ? `El servidor está en una máquina de ${f.hosting}. No ha dicho en qué país.` : 'Quien lleva el servidor no ha dicho en qué país está ni de quién es la máquina.';
}
/** The company that the connections pass through before they get here. What it publishes of itself is in docs/privacy.md. */
const network = (f: Facts) => (f.cloudflare ? `Tu conexión pasa por ${f.network}, que puede ver todo lo que envías y recibes, contraseña incluida, y tu dirección IP. Nos protege de ataques, ${ofCloudflare}`
  : `Tu conexión pasa por ${f.network}, que ve tu dirección IP. Si abre el cifrado, también puede ver lo que envías y recibes, contraseña incluida. ${unsaid('el servidor')}`);
/** The rest is the same for the website. */
export const ofCloudflare = `con ayuda de otras empresas. Guarda tu IP, sin decir cuánto tiempo. Puede llevar los datos fuera de la UE, a Estados Unidos y otros países, con el Marco de Privacidad de Datos y las cláusulas tipo de <a href="${CLOUDFLARE.contract}">su contrato</a>. Por su cuenta usa datos como tu IP para <a href="${CLOUDFLARE.policy}">proteger y mejorar sus servicios</a>.`;
export const unsaid = (what: string) => `Quien lleva ${what} no ha dicho si lo hace, ni cuánto tiempo guarda tu dirección, ni en qué países.`;
export const cookies = (f: Facts) => (f.network ? ` ${f.network} puede añadir las suyas contra los ataques${f.cloudflare ? ', como <code>__cf_bm</code>, que caduca a la media hora sin uso' : ''}.` : '');
