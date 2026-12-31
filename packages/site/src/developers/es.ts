import type { DeveloperTexts } from './index.ts';

export const es: DeveloperTexts = {
  title: 'Guía para desarrolladores',
  groups: { first: 'Primeros pasos', server: 'Tu servidor', code: 'El código', together: 'Participar' },
  words: { setting: 'Ajuste', normally: 'Si no lo tocas', meaning: 'Qué cambia', yes: 'Sí', no: 'No', commands: 'Órdenes', inEnglish: ' (en inglés)' },
  settings: {
    SERVER_NAME: 'El nombre que ven tus jugadores en el menú.', ROOM_SIZE: 'Cuántos bits hay en cada isla, contando los bots.', MAX_ROOMS: 'Cuántas partidas puede haber a la vez.', ALLOW_PRIVATE_ROOMS: 'Si los jugadores pueden crear partidas privadas.',
    ALLOW_SIGNUP: 'Si se pueden crear cuentas nuevas. Con «No», entran los invitados y las cuentas que ya existan.', MAX_PER_ADDRESS: 'Cuánta gente puede jugar desde una misma conexión. Súbelo si es para un colegio o una oficina.', SIGNUPS_PER_HOUR: 'Cuántas cuentas se pueden crear en una hora desde una misma conexión.', SOURCE_URL: 'Dónde está el código. Si cambias el juego, pon aquí la dirección de tu versión.',
  },
  chapters: {
    start: {
      title: 'Para desarrolladores', lead: 'Todo el código de Bitlets está abierto. Aquí tienes cómo probarlo en tu ordenador, abrir tu propio servidor y cambiar el juego.', alt: 'Un bit rojo delante de las dos máquinas expendedoras y otro con sombrero de vaquero al lado',
      body: (p, to, guide) => `
<h2>¿Qué quieres hacer?</h2>
${p.table(['Quieres', 'Ve a'], [
  ['Jugar con amigos', `${guide('friends', 'Jugar con amigos')}. No te hace falta un servidor: el oficial ${p.soon ? 'tendrá' : 'tiene'} partidas privadas.`],
  ['Tener tu propio servidor', to('host', 'Montar un servidor')], ['Poner tus normas', to('rules', 'Tus normas')], ['Cambiar el juego', to('change', 'Cambiar el juego')], ['Ayudar con el proyecto', to('join', 'Enviar un cambio')], ['Saber qué te permite la licencia', to('rights', 'Qué puedes hacer')],
], 'loose')}
<h2>Pruébalo en tu ordenador</h2>
<p>Necesitas Git y Node.js ${p.node} o más nuevo. Con estas órdenes tienes el juego entero, con su servidor y sus bots:</p>
${p.run(p.clone, 'cd bitlets', 'npm install', 'npm run dev')}
<p>Después abre <code>http://localhost:5173</code>. Al guardar un archivo, el juego y el servidor se actualizan solos. Para jugar contra ti, abre una ventana privada y entra como invitado.</p>
<p>Las cuentas que crees se guardan en la carpeta <code>data</code>. Si la borras con el servidor parado, empiezas de cero.</p>
<h2>Órdenes útiles</h2>
${p.table(['Orden', 'Qué hace'], [
  ['<code>npm run dev</code>', 'Arranca el juego para trabajar en él'], ['<code>npm test</code>', 'Pasa las pruebas'], ['<code>npm run check</code>', 'Lo comprueba todo: tipos, pruebas y que el juego y la web se pueden construir'], ['<code>npm run build</code>', 'Construye el juego'], ['<code>npm start</code>', 'Arranca lo construido, en <code>http://localhost:8080</code>'], ['<code>npm run site</code>', 'Construye esta web'],
], 'loose')}`,
    },
    rights: {
      title: 'Qué puedes hacer', lead: 'Casi todo, si dejas a los demás la misma libertad que has tenido tú.', alt: '',
      body: (p, to) => `
<p>El proyecto tiene dos licencias: una para el código y otra para las imágenes y los textos. Esto es un resumen. Lo que vale es el texto de cada una.</p>
<h2>El código</h2>
<p>Lleva la licencia ${p.repo('LICENSE', 'AGPL-3.0')}. Los modelos en 3D y los sonidos también son código: el juego los construye al arrancar.</p>
<ul class="plain">
<li><strong>Puedes</strong> usarlo, leerlo, cambiarlo, copiarlo y abrir servidores, también para ganar dinero.</li>
<li><strong>Si abres un servidor sin cambiar nada</strong>, no tienes que hacer nada más. El juego ya enlaza a este código.</li>
<li><strong>Si cambias el juego y otros juegan con tu versión</strong>, tienes que ofrecerles tu código con la misma licencia. Para eso está el ajuste <code>SOURCE_URL</code>, en ${to('rules', 'Tus normas')}.</li>
<li><strong>No puedes</strong> cerrar tu versión ni quitar los avisos de licencia y de autoría.</li>
</ul>
<h2>Imágenes y textos</h2>
<p>Llevan la licencia ${p.repo('LICENSE-ASSETS.md', 'CC BY-SA 4.0')}. Puedes usarlos y modificarlos, también para vender algo, si cumples esto: di de dónde salen, enlaza la licencia y di si los has cambiado. Si publicas una versión modificada, usa la misma licencia.</p>
${p.tip('<strong>Que se note que es el tuyo.</strong> Ponle otro nombre a tu servidor, para que nadie crea que es el oficial. Es el ajuste <code>SERVER_NAME</code>.')}
<h2>Lo que no aceptamos aquí</h2>
<p>En este proyecto no entran cajas sorpresa, azar de pago ni nada que se compre con dinero real. La licencia no te impide ponerlos en tu versión.</p>`,
    },
    host: {
      title: 'Montar un servidor', lead: 'Un ordenador con Linux, un dominio y un rato. El juego, las cuentas y las partidas van en un solo programa.', alt: '',
      body: (p, to) => `
<h2>Sin dominio, para verlo</h2>
<p>Si tienes Podman, estas órdenes construyen el juego y lo abren solo en tu ordenador, en <code>http://localhost:8080</code>. Al cerrarlo no queda nada guardado.</p>
${p.run(p.clone, 'cd bitlets', 'podman build -t localhost/bitlets .', 'podman run --rm -p 127.0.0.1:8080:8080 localhost/bitlets')}
<h2>Qué necesitas</h2>
<ul class="plain">
<li>Un servidor con Linux y Podman ${p.host.podman} o más nuevo.</li>
<li>${p.host.memory} GB de memoria y ${p.host.disk} GB libres en el disco.</li>
<li>Un dominio que apunte a ese servidor, con los puertos 80 y 443 abiertos.</li>
</ul>
<h2>Los pasos</h2>
<ol class="plain">
<li>Preparar el ordenador, una sola vez.</li><li>Descargar el juego y construirlo.</li><li>Crear la clave que protege la verificación en dos pasos, y guardarla en un sitio seguro.</li><li>Decir cuál es tu dominio.</li><li>Arrancarlo. El certificado para <code>https</code> se pide solo.</li>
</ol>
<p>Las órdenes exactas de cada paso, y qué hacer si algo falla, están en ${p.doc('docs/self-hosting.md', 'la guía para montar un servidor')}.</p>
<h2>La web va aparte</h2>
<p>Para jugar basta con el juego. Si además quieres una web, elige:</p>
<ul class="plain">
<li><strong>Enlazar la oficial.</strong> Con el ajuste <code>GUIDE_URL=${p.officialSite}</code>, el menú de tu juego lleva a su guía. No tienes que montar nada más.</li>
<li><strong>Montar la tuya.</strong> Portada, guías y privacidad, con tus direcciones y los números de tu versión del juego. Usa los mismos ajustes que tu servidor, y vale en cualquier sitio que sirva archivos. Los pasos están en ${p.doc('docs/site.md#put-it-online', 'el documento de la web')}.</li>
</ul>
<h2>Cuánta gente cabe</h2>
<p>Con los ajustes normales, ${p.n(p.players)} personas en ${p.maxRooms} partidas. Un ordenador rápido aguanta más: hay ${p.doc('docs/architecture.md#load', 'medidas y una herramienta para medir el tuyo')}.</p>
<h2>A qué te comprometes</h2>
<ul class="plain">
<li><strong>Actualizarlo.</strong> Las novedades traen también arreglos de seguridad.</li>
<li><strong>Hacer copias.</strong> Si se rompe el disco, se pierden las cuentas de todos. Lo cuenta ${to('data', 'Cuentas y datos')}.</li>
<li><strong>Cuidar los datos de tus jugadores.</strong> Quien monta el servidor es responsable de lo que se guarda en él.</li>
</ul>`,
    },
    rules: {
      title: 'Tus normas', lead: 'Unas se cambian con un ajuste. Las demás, en el código.', alt: '',
      body: (p, to) => `
<h2>Con un ajuste</h2>
${p.settings()}
<p>Si montaste el servidor con Podman, van en el archivo <code>bitlets.env</code>, uno por línea y sin comillas, y hay que reiniciar el juego. Si lo arrancas a mano, van delante de la orden:</p>
${p.run('SERVER_NAME="La isla de Ana" ROOM_SIZE=20 npm start')}
<p>Donde la tabla dice Sí o No, escribe <code>true</code> o <code>false</code>. Hay algunos más, sobre todo técnicos, en ${p.doc('docs/architecture.md#settings', 'la lista completa')}.</p>
<h2>En el código</h2>
<p>Los precios, el daño de las armas, la velocidad de los vehículos, lo que suelta cada bug o los tokens que se pierden al ser borrado no tienen ajuste. Están juntos en tres archivos fáciles de leer:</p>
${p.paths([['packages/shared/src/content.ts', 'Armas, habilidades, consumibles, vehículos y bugs, con sus números.'], ['packages/shared/src/economy.ts', 'Los tokens: cuántos puedes meter, cuántos caen, cuánto se tarda en subirlos y cuánto cabe en un inventario.'], ['packages/shared/src/goods.ts', 'Lo que vende la tienda del menú, con sus precios.']])}
<p>En ${to('change', 'Cambiar el juego')} hay un ejemplo. Recuerda que entonces tienes que ${to('rights', 'ofrecer tu código')} a quien juegue.</p>
<h2>Cada servidor es un mundo</h2>
<p>Las cuentas y los tokens son de cada servidor y no pasan de uno a otro. Por eso puedes regalar mil tokens en el tuyo sin estropearle la partida a nadie.</p>`,
    },
    data: {
      title: 'Cuentas y datos', lead: 'Qué guarda un servidor, dónde y cómo no perderlo.', alt: '',
      body: (p, to) => `
<h2>Qué hay en la carpeta de datos</h2>
${p.table(['Archivo', 'Qué contiene'], [
  ['<code>bitlets.sqlite</code>', 'Las cuentas: nombre, tokens, inventario, lo que han comprado, colección, estadísticas y sesiones abiertas'], ['<code>telemetry.sqlite</code>', 'Contadores para equilibrar las armas, sin nombres ni direcciones'], ['<code>secret.key</code>', 'La clave de la verificación en dos pasos, si no la has puesto tú en <code>SECRET_KEY</code>'],
], 'loose')}
<p>No se pide el correo a nadie. De las contraseñas solo se guarda un resumen del que no se pueden sacar. Las partidas privadas no guardan nada.</p>
<h2>Copias de seguridad</h2>
<p>Con el servidor de Podman, esta orden hace una copia mientras la gente juega:</p>
${p.run('podman exec bitlets node backup.ts > copia.sqlite')}
<ul class="plain">
<li><strong>No copies el archivo a mano</strong> con el juego en marcha: le faltarían los últimos cambios.</li>
<li><strong>Llévate las copias a otro ordenador</strong>, y guárdalas en privado.</li>
<li><strong>Guarda la clave aparte.</strong> No va en las copias, y sin ella el servidor no arranca si alguien usa la verificación en dos pasos.</li>
</ul>
<p>Cómo recuperar una copia o mudarse a otro ordenador está en ${p.doc('docs/self-hosting.md#restore', 'la guía para montar un servidor')}.</p>
<h2>Cuando se apaga</h2>
<p>Al parar el servidor, lo que llevaba cada jugador va a su cuenta. Los invitados tienen ${p.CLAIM_MINUTES} minutos para crear una cuenta cuando vuelva y quedarse con lo suyo. Aun así, las partidas se cortan. Busca un momento tranquilo.</p>
<p>Lo que hace falta para montarlo está en ${to('host', 'Montar un servidor')}.</p>`,
    },
    code: {
      title: 'Dónde está cada cosa', lead: 'Un solo repositorio, en TypeScript, con el juego, el servidor y esta web.', alt: '',
      body: (p, to) => `
<h2>Los paquetes</h2>
${p.paths([['packages/shared', 'La isla, las reglas y la simulación. Lo usan el servidor y el navegador, así que los dos hacen las mismas cuentas.'], ['packages/server', 'Las partidas, las cuentas, la base de datos y las estadísticas.'], ['packages/client', 'Lo que ves: el dibujo en 3D, los menús, el sonido y los textos en español e inglés.'], ['packages/site', 'La portada, la guía de juego y esta guía.']])}
<h2>Por dónde empezar a leer</h2>
${p.paths([['packages/shared/src/sim/sim.ts', 'Las reglas de una partida: disparos, tokens, pactos y subidas.'], ['packages/shared/src/sim/bots.ts', 'Cómo deciden los bots.'], ['packages/shared/src/world.ts', 'Cómo se construye la isla.'], ['packages/server/src/match/room.ts', 'Una partida en el servidor.'], ['packages/client/src/render/models.ts', 'Los bits, los bugs y las armas, hechos con código.']])}
<h2>Con qué está hecho</h2>
<p>Node.js en el servidor, con SQLite para guardar los datos. En el navegador, three.js para el 3D. No hay motor de juego ni otros servicios que instalar.</p>
<h2>Documentos</h2>
<p>Están en inglés, junto al código:</p>
${p.paths([['docs/design.md', 'Las reglas del juego y sus motivos.'], ['docs/architecture.md', 'Cómo encajan las piezas, los ajustes y las medidas de rendimiento.'], ['docs/self-hosting.md', 'Cómo montar y cuidar un servidor.'], ['docs/telemetry.md', 'Qué se cuenta en las partidas para equilibrar las armas.'], ['docs/site.md', 'Cómo se hace esta web.']])}
<p>Para entender qué pasa mientras juegas, sigue con ${to('match', 'Cómo funciona una partida')}.</p>`,
    },
    match: {
      title: 'Cómo funciona una partida', lead: 'El servidor decide todo. Tu navegador solo le dice qué teclas pulsas y dibuja lo que pasa.', alt: '',
      body: (p, to) => `
<h2>De la tecla a la pantalla</h2>
<ol class="plain">
<li><strong>Pulsas una tecla.</strong> El navegador la envía al servidor. Nunca dice dónde estás ni a quién has dado, solo lo que has pulsado.</li>
<li><strong>El servidor mueve la isla</strong> ${p.ticks} veces por segundo: bits, bugs, balas y tokens.</li>
<li><strong>Te cuenta lo que tienes cerca</strong> ${p.snapshots} veces por segundo. Lo que está a más de unos ${p.sight} metros no se envía, salvo dónde están los cinco que más tokens llevan, tus amigos y El Monolito.</li>
<li><strong>El navegador lo dibuja.</strong> A los demás los enseña con un poco de retraso, para que se muevan sin saltos.</li>
</ol>
<h2>Por qué no notas la espera</h2>
<p>El navegador tiene las mismas reglas que el servidor. Cuando pulsas, mueve tu bit al momento y lo corrige si el servidor dice otra cosa. Por eso andar o hacer un dash no espera a la conexión.</p>
<h2>Y las trampas</h2>
<p>Como el servidor decide el movimiento, el daño y los tokens, cambiar el juego en tu navegador no te da vida ni dinero. Tampoco te enseña a quien está escondido en la niebla o en el humo, porque ese dato no llega.</p>
${p.tip('<strong>Todo se puede repetir.</strong> El azar de una partida sale de una semilla, así que una prueba puede jugar la misma partida dos veces y obtener lo mismo.')}
<p>Los detalles están en ${p.doc('docs/architecture.md#match-loop', 'el documento de arquitectura')}. Si quieres tocar algo, ve a ${to('change', 'Cambiar el juego')}.</p>`,
    },
    change: {
      title: 'Cambiar el juego', lead: 'Dónde tocar según lo que quieras cambiar, con un ejemplo completo.', alt: '',
      body: (p, to) => `
<h2>Un ejemplo: rebajar la escopeta</h2>
<ol class="plain">
<li>Arranca el juego con <code>npm run dev</code>, como en ${to('start', 'la primera página')}.</li>
<li>Abre ${p.repo('packages/shared/src/content.ts')} y busca <code>shotgun</code>. Cambia <code>${p.price.now}</code> por <code>${p.price.then}</code>.</li>
<li>Arriba del todo, sube la versión: de <code>${p.price.version}</code> a <code>${p.price.next}</code>. Así no se mezclan las estadísticas de antes y de después.</li>
<li>Entra en una partida y mira una máquina, que pide tres cuartas partes de lo que vale cada cosa. La guía de juego también cambia sola la próxima vez que se construya.</li>
<li>Pasa <code>npm run check</code>.</li>
</ol>
<h2>Dónde está lo demás</h2>
${p.table(['Quieres cambiar', 'Archivo'], [
  ['Precios, armas, vehículos y bugs', p.repo('packages/shared/src/content.ts')], ['Cuántos tokens caen, se meten o se suben', p.repo('packages/shared/src/economy.ts')], ['Lo que vende la tienda del menú', p.repo('packages/shared/src/goods.ts')], ['Los desafíos', p.repo('packages/shared/src/challenges.ts')], ['Una regla de la partida', p.repo('packages/shared/src/sim/sim.ts')], ['La velocidad al andar', p.repo('packages/shared/src/movement.ts')], ['La forma de la isla', p.repo('packages/shared/src/world.ts')], ['Los textos', `${p.repo('packages/client/src/i18n/es.ts')} y ${p.repo('packages/client/src/i18n/en.ts')}`], ['El aspecto de los personajes', p.repo('packages/client/src/render/models.ts')], ['Los colores y la luz', p.repo('packages/client/src/render/palette.ts')], ['Los sonidos', p.repo('packages/client/src/audio/recipes.ts')],
], 'loose')}
<h2>Que no se rompa nada</h2>
<ul class="plain">
<li>Las pruebas juegan partidas de verdad. Si cambias una regla, cambia también su prueba.</li>
<li>Cada texto existe en los dos idiomas. Si falta uno, las pruebas avisan.</li>
<li>Para oír los sonidos sin jugar, abre <code>http://localhost:5173/sound-test.html</code>.</li>
</ul>
<h2>¿Está equilibrado?</h2>
<p>El servidor cuenta qué armas ganan y qué zonas se quedan vacías. <code>npm run report</code> lo resume. Cómo leerlo está en ${p.doc('docs/telemetry.md', 'el documento de estadísticas')}.</p>`,
    },
    join: {
      title: 'Enviar un cambio', lead: 'Un fallo, una idea, una traducción o código: todo ayuda.', alt: 'Cinco bits de colores juntos en la playa al atardecer',
      body: (p, to) => `
<h2>Sin escribir código</h2>
<p>Cuenta un fallo o propón una idea en ${p.repo('README.md', 'GitHub')}, en la pestaña Issues. Di qué esperabas, qué ha pasado y cómo repetirlo.</p>
<h2>Con código</h2>
<ol class="plain">
<li>Busca una tarea ${p.issues('ready', 'lista para empezar')} y comenta que la quieres. Espera la respuesta, para que no la hagáis dos a la vez. Si tu idea es grande, pregunta antes.</li>
<li>Haz tu copia del repositorio en GitHub y una rama nueva.</li>
<li>Haz el cambio y pasa <code>npm run check</code>.</li>
<li>Abre un <em>pull request</em> que diga qué cambia para quien juega y cómo lo has comprobado.</li>
</ol>
<p>El código, los comentarios y los issues van en inglés. Lo demás está en ${p.doc('CONTRIBUTING.md', 'la guía para contribuir')}. Puedes usar herramientas de IA, si entiendes y has probado lo que envías.</p>
<h2>Lo que no va a cambiar</h2>
<ul class="plain">
<li>Nada de cajas sorpresa ni de cosas que se compren con dinero real.</li><li>Las recompensas permanentes son distintas, nunca más fuertes.</li><li>Todos los cuerpos reciben los disparos igual. Las skins no dan ventaja.</li><li>El servidor decide el movimiento, el daño y los tokens.</li>
</ul>
<h2>Un fallo de seguridad</h2>
<p>No lo cuentes en un issue, que lo ve todo el mundo. ${p.advisory('Avísanos en privado')} y prueba solo en un servidor tuyo.</p>
<p>Lo que envíes seguirá siendo tuyo y se publicará con ${to('rights', 'las mismas licencias')} que el resto.</p>`,
    },
  },
};
