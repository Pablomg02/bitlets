import { list, rows } from './html.ts';
import type { Facts, LegalTexts } from './index.ts';

const age = (f: Facts) => `Para crear una cuenta hay que tener ${f.minimumAge} años, o el permiso de tu madre, tu padre o tu tutor.${f.signup ? '' : ' Ahora mismo este servidor no admite cuentas nuevas.'}`;
const operator = (f: Facts) => (f.operator ? `<b>${f.operator}</b>` : 'quien lleva el servidor');

export const es: LegalTexts = {
  other: 'English', skip: 'Ir al texto', pages: 'Páginas legales', revised: 'Texto revisado el', tabs: { privacy: 'Privacidad', terms: 'Condiciones', notice: 'Aviso legal' },

  privacy: (f) => `<h1>Privacidad</h1>
${list([
    'Puedes jugar sin cuenta. Al salir no queda guardado nada con tu nombre.',
    'Con una cuenta guardamos el nombre que elijas, tu contraseña de forma que nadie puede leerla y lo que consigues jugando.',
    'No pedimos correo, no hay anuncios ni rastreadores y no vendemos datos.',
    'Tu nombre lo ven los demás. No uses el de verdad.',
    'Puedes descargar o borrar todo cuando quieras, en <b>Cuenta</b>.',
  ])}
<h2>Quién responde de tus datos</h2>
${f.operator && f.contact ? `<p><b>${f.operator}</b> lleva este servidor y decide sobre tus datos. Para lo que necesites, escribe a ${f.contact}. Cada servidor de Bitlets va por su cuenta: lo que guarda este no llega a ningún otro.</p>`
    : `<p class="missing">${f.operator ? `<b>${f.operator}</b> lleva este servidor, pero no ha dicho cómo escribirle` : f.contact ? `Quien lleva este servidor no ha dicho cómo se llama. Su contacto es ${f.contact}` : 'Quien lleva este servidor no ha dicho cómo se llama ni cómo escribirle'}. La ley le pide las dos cosas. Mientras falten, es mejor que no crees una cuenta aquí.</p>`}
<h2>Qué guardamos, para qué y hasta cuándo</h2>
${rows([
    ['Tu cuenta', `Nombre, aspecto, contraseña, código de recuperación y cuándo la creaste y la usaste por última vez. También tus tokens, armas, colección y estadísticas. Es lo que hace falta para que sigas donde lo dejaste. Hasta que la borres o pases <b>${f.inactive}</b> sin usarla.`],
    ['Tus sesiones', 'Navegador y sistema, como Firefox en Linux, cuándo entraste y la última vez que la usaste. Así puedes ver si alguna no es tuya. Hasta que la cierres o pasen <b>60 días</b>.'],
    ['Verificación en dos pasos', 'Si la activas, la clave de tu aplicación, cifrada, y tus códigos de reserva. Hasta que la desactives.'],
    ['Cambios recientes', 'Tu nombre anterior, <b>30 días</b>, para que nadie se haga pasar por ti. Tu código de recuperación anterior, <b>7 días</b>, por si lo cambió un intruso. Los avisos de seguridad, hasta que los cierres.'],
    ['Tu dirección IP', 'Solo en la memoria del servidor y <b>unas horas</b> como mucho, para frenar a quien prueba contraseñas o intenta saturarlo.'],
    ['Las partidas', 'En la memoria mientras duran. Nadie las graba. Si juegas sin cuenta y subes tokens, te esperan <b>15 minutos</b> por si creas una.'],
    ['Contadores', `Totales de cada día para equilibrar el juego: qué armas se usan, por dónde se mueve la gente. No llevan nombres, aunque si un día juega una sola persona son los suyos. <b>${f.telemetry}</b>.`],
    ['Copias de seguridad', f.noBackups ? 'No se hacen: si el servidor se estropea, las cuentas se pierden.' : `De las cuentas, por si algo se rompe. Lo que borres sigue en ellas hasta que caducan: ${f.backups ? `<b>${f.backups}</b>` : 'quien lleva el servidor no ha dicho cuándo'}.`],
    ['Registros', f.noLogs ? 'Ninguno guarda tu dirección IP.' : `El programa que recibe las conexiones puede anotar tu dirección IP, para encontrar fallos y ataques. ${f.logs ? `<b>${f.logs}</b>` : 'Quien lleva el servidor no ha dicho cuánto tiempo'}.`],
  ])}
${f.changed ? '<p>Este servidor usa una versión cambiada del juego. Si guarda algo más, tiene que decírtelo quien lo lleva.</p>' : ''}
<h2>Por qué nos lo permite la ley</h2>
<p>Lo de tu cuenta, porque sin ello no podemos darte lo que pides al crearla (artículo 6.1.b del RGPD, la ley europea de datos). El resto, por un interés legítimo (6.1.f): proteger las cuentas y el servidor, tener una clasificación, equilibrar el juego y no perder datos.</p>
<h2>Quién más los ve</h2>
<p>En la partida, los demás ven tu nombre y tu aspecto. La clasificación enseña a cualquiera el nombre y los tokens de los 20 que más tienen. No damos datos a nadie más, salvo que una ley nos obligue.</p>
<p>${where(f)}</p>
<h2>Qué queda en tu navegador</h2>
<p>Si entras en una cuenta, la cookie <code>bitlets_session</code>, para no pedirte la contraseña cada vez. Dura 60 días o hasta que cierres sesión. Cuando cambias algo en el menú, <code>bitlets</code>: tus opciones, tu nombre de invitado y tu aspecto, hasta que borres los datos de esta web. No sirven para seguirte, así que no hay ningún aviso que aceptar.</p>
<h2>Tus derechos y dónde usarlos</h2>
${rows([
    ['Ver y llevarte tus datos', '<b>Cuenta</b>, Tus datos, <b>Descargar</b>. Está todo menos las claves que protegen tu cuenta.'],
    ['Corregirlos', '<b>Cuenta</b>, Nombre, <b>Cambiar</b>. El aspecto, en <b>Tu bit</b>.'],
    ['Borrar lo jugado', '<b>Cuenta</b>, Estadísticas y colección, <b>Poner a cero</b>.'],
    ['Borrarlo todo', '<b>Cuenta</b>, Borrar cuenta, <b>Borrar</b>. Es al momento y para siempre.'],
    ['Oponerte o limitarlos', `Puedes pedir que dejemos de usar algo, por ejemplo tu nombre en la clasificación. ${f.contact ? `Escribe a ${f.contact}` : 'Para eso hace falta un contacto, y este servidor no lo da'}.`],
    ['Reclamar', 'Ante la autoridad de protección de datos de tu país. En España es la <a href="https://www.aepd.es">AEPD</a>. <a href="https://www.edpb.europa.eu/about-edpb/about-edpb/members_en">Las demás de Europa</a>.'],
  ])}
<p>Es gratis y la respuesta llega en un mes como mucho. Nunca te pediremos la contraseña ni tus códigos.</p>
<h2>Edad</h2>
<p>${age(f)}</p>`,

  terms: (f) => `<h1>Condiciones de uso</h1>
<p>Son las reglas de <b>${f.server}</b>. Al jugar aquí las aceptas. Otros servidores de Bitlets pueden tener otras.</p>
<h2>Quién puede jugar</h2>
<p>Sin cuenta, cualquiera. ${age(f)}</p>
<h2>Nombres</h2>
<p>Elige uno que podrías decir en clase. No valen los que insultan o atacan a alguien, los sexuales, los que se hacen pasar por otra persona ni los que cuentan datos de nadie. ${f.contact ? `Si ves uno así, escribe a ${f.contact} y di cuál es.` : ''}</p>
<h2>Juego limpio</h2>
${list([
    'Engañar y traicionar a otros bits está permitido. De eso va el juego.',
    'No uses programas que jueguen por ti o te den ventaja.',
    'Si encuentras un fallo, cuéntalo en vez de aprovecharlo.',
    'No ataques el servidor ni entres en cuentas de otros.',
  ])}
<h2>Tokens</h2>
<p>Son puntos. No valen dinero: no los vendemos ni los venderemos, y tampoco puedes venderlos tú. Lo mismo pasa con las armas, las skins y las cuentas. Puedes perderlos jugando, y si guardas más de ${f.safeTokens}, los que pasan de ahí bajan un poco cada día que no juegas. Las reglas y los números pueden cambiar para que el juego esté equilibrado.</p>
<h2>Si alguien no cumple</h2>
<p>Según lo grave que sea, ${operator(f)} puede cambiarle el nombre, borrarle la cuenta o cerrarle el paso. Si te pasa y crees que es un error, escribe${f.contact ? ` a ${f.contact}` : ''}: te dirá por qué y lo mirará otra vez.</p>
<h2>Lo que no podemos prometer</h2>
<p>Este servidor es gratis. Puede fallar, perder datos o cerrar. Si va a cerrar para siempre, intentaremos avisar antes para que descargues tus datos. Nada de esto te quita los derechos que te da la ley.</p>
<h2>Tu cuenta</h2>
<p>Puedes borrarla cuando quieras. Guarda bien la contraseña y el código de recuperación: no pedimos correo, así que sin ellos no podemos devolvértela. Si pasas ${f.inactive} sin usarla, se borra.</p>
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
  if (f.country && f.hosting) return `El servidor está en ${f.country}, en una máquina de ${f.hosting}.`;
  if (f.country) return `El servidor está en ${f.country}.`;
  return f.hosting ? `El servidor está en una máquina de ${f.hosting}. No ha dicho en qué país.` : 'Quien lleva el servidor no ha dicho en qué país está ni de quién es la máquina.';
}
