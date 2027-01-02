import { ELIMINATION, MAX_TEAM, METRE, WORLD_H, WORLD_W } from '@bitlets/shared';
import type { GuideTexts } from './index.ts';

export const es: GuideTexts = {
  site: { guide: 'Guía de juego', developers: 'Desarrolladores', play: 'Jugar', soon: 'Próximamente', suggest: 'Proponer mejoras', otherLanguage: 'English', menu: 'Capítulos', chapters: 'Capítulos de la guía', onThisPage: 'En esta página', previous: 'Anterior', next: 'Siguiente', skip: 'Saltar al texto', title: 'Guía de Bitlets', licence: 'Textos e imágenes con licencia <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es">CC BY-SA 4.0</a>.', basedOn: 'Basado en', home: 'Ir al inicio', code: 'Código', lost: ['Aquí no hay nada', 'Esta página no existe, o alguien la ha borrado.'] },
  groups: { begin: 'Empezar', survive: 'Sobrevivir', fight: 'Luchar', explore: 'Explorar' },
  words: {
    weapon: 'Arma', price: 'Precio', free: 'Gratis', notSold: 'No se vende', points: 'Puntos', byWeapon: 'El de su arma', damage: 'Daño', rate: 'Cadencia', reach: 'Alcance', walking: 'Al andar', hits: 'impactos', health: 'Vida', drops: 'Suelta', speed: 'Velocidad', recharge: 'Recarga', seconds: 'segundos', metres: 'metros', perSecond: 'por segundo', perShot: 'por disparo',
    same: 'Igual', faster: 'más rápido', slower: 'más lento', carried: 'Pasajeros', time: 'Tiempo', battery: 'Batería', ability: 'Da habilidad', effect: 'Efecto', keyMouse: 'Ratón', most: 'Balas de repuesto, como mucho', machinesHere: 'Máquina', pellets: 'perdigones', sold: 'Venta', zoom: 'Ampliar',
    bugNames: { leak: 'Fuga', daemon: 'Daemon', firewall: 'El Cortafuegos', goose: 'El Ganso', trojan: 'Troyano', sniffer: 'Sniffer', shell: 'Caparazón', worm: 'Gusano', miner: 'Minero', monolith: 'El Monolito', ransomware: 'El Ransomware', overflow: 'El Desbordamiento' },
  },
  chapters: {
    start: {
      title: 'Guía rápida', lead: 'Lo que necesitas para tu primera partida, en dos minutos. El resto lo irás viendo en los demás capítulos.', alt: 'Siete bits junto al lago del pueblo, con unos cuantos tokens en el suelo',
      body: (p, to) => `
<p>Juegas con un <strong>bit</strong> y luchas por los recursos de Isla Caché contra otros ${p.roomSize - 1}, entre personas y bots. Esos recursos son los tokens. Tus primeras partidas no acaban y nadie gana: entras en una que ya está en marcha, consigues lo que puedas y te vas cuando quieras. Lo difícil es irte con ello. Más adelante también puedes jugar ${to('modes', 'eliminaciones')}, en las que solo queda uno.</p>
<p>Lo que saques es tuyo. Con una cuenta, sirve para construir ${to('plot', 'la casa')} de la IA para la que juegas, que empieza con un solo ordenador viejo.</p>
<h2>Tu primera partida</h2>
${p.steps([
  { picture: 'leak', alt: 'Tres fugas de colores en la hierba', title: 'Caza fugas', text: `Son las bolas lentas de colores. Hacen poco daño y sueltan ${p.tokens(p.BUGS.leak.tokens)} cada una. Pasa por encima de los tokens para recogerlos. El primer bug que borres suelta además un ${p.t.patch.patch.toLowerCase()}, y al llegar a ${p.n(p.FIRST_WEAPON.bugs)} te dan un arma para esa partida.` },
  { picture: 'scooter', alt: 'Un bit junto a dos máquinas expendedoras y dos patinetes', title: 'Ve a una máquina', text: `Salen en el minimapa. Un ${p.t.patch.patch.toLowerCase()} cuesta ${p.cost('patch')} y te devuelve ${p.PATCHES.patch.heal} de vida. Con ${p.cost('shotgun')} ya tienes una escopeta.` },
  { picture: 'hook', alt: 'Un bit vaquero atrapa a otro con un gancho', title: 'Cuidado con los demás', text: `Encima de un bit ves cuántos tokens lleva, a partir de ${p.facts.shownFrom}. Si borras a uno, la mitad cae al suelo. Si te borran a ti, pasa lo mismo.` },
  { picture: 'cloak', alt: 'Un bit medio escondido en una nube de humo junto al bosque', title: 'Busca un sitio tranquilo', text: 'Cuando lleves una cantidad que te dolería perder, aléjate de los caminos y de las máquinas.' },
  { picture: 'uploaded-es', alt: 'Pantalla del juego: a salvo en la nube, con 340 tokens', title: 'Sube a la nube', text: `Pulsa <kbd>T</kbd> y no te muevas durante ${p.uploadSeconds(0)} segundos, y uno más por cada ${p.uploadStep} tokens que lleves. Cuando termine, ya no los pierdes aunque te borren.` },
])}
<h2>Los controles</h2>
${p.keys()}
<h2>Cuatro consejos</h2>
<ul class="plain">
<li><strong>Sube antes de que sea tarde.</strong> Al principio, varias subidas pequeñas valen más que una grande que no llega. Cuando ya te defiendas, ${to('upload', 'quedarte tiene premio')}.</li>
<li><strong>No vayas por la carretera si llevas mucho.</strong> Es por donde pasa todo el mundo.</li>
<li><strong>Guarda una habilidad para huir.</strong> ${p.t.ability.dash}, ${p.t.ability.blink} o ${p.t.ability.cloak} te sacan de casi cualquier apuro.</li>
<li><strong>No ataques a los bugs grandes</strong> con la pistola. Vuelve cuando tengas algo mejor, o compañía.</li>
</ul>
<p>¿Quieres saber más? Empieza por ${to('bugs', 'los bugs')}, que es de donde salen los tokens, o por ${to('upload', 'cómo subir a la nube')} sin que te pillen.</p>`,
    },
    modes: {
      title: 'Modos de juego', lead: 'Una partida sin fin, o una que acaba cuando solo queda un bit. Lo eliges cada vez que pulsas Jugar.', alt: '',
      body: (p, to) => `
${p.figure('modes-es', 'Ventana para elegir cómo jugar', 'Los dos modos de juego. Debajo, una partida propia.')}
<p>Esta ventana sale a partir de tu primera subida. Antes, <strong>${p.t.play}</strong> te lleva directamente a rey de la isla, donde es más fácil aprender.</p>
<h2>${p.t.modes.king.name}</h2>
<p>La partida no acaba nunca y ya está en marcha cuando entras. Gana tokens, ${to('upload', 'súbelos')} cuando quieras y vuelve todas las veces que te apetezca. Los demás capítulos hablan de este modo, y casi todo vale también para una eliminación.</p>
<h2>${p.t.modes.elimination.name}</h2>
${p.figure('elimination-es', 'Pantalla del juego durante una eliminación: una pared de luz cruza la isla', 'El borde. Lo que queda detrás se ha borrado.')}
<p>Empezáis ${p.n(ELIMINATION.size)} bits a la vez, con una sola vida cada uno, y gana el último en pie. Dura seis o siete minutos. Antes esperas unos segundos a que llegue más gente, hasta ${p.n(ELIMINATION.wait)} si no para de entrar, y los bots ocupan los huecos.</p>
<ul class="plain">
<li><strong>La isla se va borrando</strong> desde el mar hacia dentro, en ${p.n(ELIMINATION.edge.length)} pasos. El círculo blanco del mapa es donde se parará el borde la próxima vez, y una flecha te lleva hasta allí. Fuera pierdes vida, más en cada paso, y ninguna armadura te protege.</li>
<li><strong>Puedes llevar menos:</strong> cosas por valor de hasta ${p.n(ELIMINATION.most)} tokens. Los tokens guardados se quedan en casa.</li>
<li><strong>Puedes subir a la nube e irte</strong> solo durante los primeros ${p.n(Math.floor(ELIMINATION.uploads / 60))} minutos y ${p.n(ELIMINATION.uploads % 60)} segundos, y sin el ${to('upload', 'extra por quedarte')}. Ahí acaba tu partida. Después, la nube se cierra.</li>
<li><strong>Cada uno va por su cuenta.</strong> No hay ${to('pacts', 'pactos')} ni equipos de amigos. Tampoco viene El Monolito.</li>
</ul>
<h3>Qué se llevan los últimos</h3>
${p.table(['Puesto', 'De lo que llevabas', 'Premio, hasta'], ELIMINATION.prizes.map((v, i) => [p.n(i + 1), i ? `El ${p.percent(ELIMINATION.keeps)} de los tokens que habías ganado` : 'Todo, también las cosas', p.tokens(v)]))}
<p>El premio nunca es mayor que lo que hayas ganado tú en esa partida, así que esconderte hasta el final no te da nada. Del puesto ${p.n(ELIMINATION.prizes.length + 1)} para abajo pierdes lo que llevabas, como siempre.</p>
<p>Si te borran, puedes quedarte a ver cómo acaba o irte a jugar otra.</p>
<h2>Una partida propia</h2>
<p>Los dos modos se pueden jugar también en ${to('friends', 'una partida privada')}, con tus amigos o solo con bots. Ahí no se guarda nada, así que es un buen sitio para practicar.</p>`,
    },
    screen: {
      title: 'Pantalla y controles', lead: 'Qué es cada cosa que ves mientras juegas y qué hace cada tecla.', alt: 'Dos bits frente a frente junto a un lago',
      body: (p, to) => `
<h2>Lo que ves al jugar</h2>
${p.tour('hud-es', 'Pantalla del juego durante una partida', [
  { x: 14.5, y: 4.5, title: 'Tus tokens', text: 'Lo que llevas encima. Es tu dinero y también tu puntuación, y lo pierdes si te borran. Hasta que subas a la nube por primera vez, debajo pone qué buscar ahora. Después, qué ganas si te quedas.' },
  { x: 82.5, y: 15, title: 'Mapa y clasificación', text: `La flecha roja eres tú, las caritas verdes son tus amigos y los aliados que tengas cerca, y la corona es quien va primero, si lleva ${p.facts.leaderFrom} tokens o más. También salen las máquinas, y una flecha dorada marca el taller. Con el botón de al lado o la <kbd>N</kbd> pasa a ser un radar que te sigue y enseña lo que tienes cerca, pero no a tus rivales, salvo a quien va primero o lleva una MK5. Haz clic en el mapa o pulsa la <kbd>M</kbd> para verlo en grande, con los nombres y una leyenda. Debajo sale quien más tokens lleva ahora mismo, y tu puesto.` },
  { x: 42, y: 34, title: 'Tu bit', text: 'Tiene un anillo blanco en el suelo. Encima ves su vida y, si llevas armadura, otra barra azul. La corona la lleva quien va primero.' },
  { x: 14, y: 31, title: 'Otros bits', text: 'Sobre cada uno ves su nombre, su vida, su armadura en azul y los tokens que lleva, si ya tiene unos cuantos. La carita junto al nombre indica que es un bot.' },
  { x: 18.8, y: 91.5, title: 'Vida y armadura', text: `La barra azul es la armadura y se gasta antes. Empiezas con ${p.facts.health} de vida. Si pasas ${p.facts.healAfter} segundos sin recibir daño, te vas curando.` },
  { x: 36.5, y: 88.5, title: 'Balas', text: 'Las del cargador y las que te quedan. Se ponen en rojo cuando van a acabarse.' },
  { x: 43.6, y: 88.5, title: 'La otra arma', text: 'La que llevas a la espalda. Cambias de una a otra con la X.' },
  { x: 51, y: 88.5, title: 'Habilidades', text: 'Las dos que has elegido. Se oscurecen mientras se recargan.' },
  { x: 69, y: 88.5, title: 'Consumibles', text: `Hasta ${p.MAX_PATCHES}. Cada uno dice qué hace. Se usan con los números o pulsando en ellos.` },
  { x: 91, y: 88.5, title: 'Paz, tienda, subir a la nube y menú', text: 'Paz dice que no disparas. La tienda se abre en cualquier sitio, pero es más cara que las máquinas. Subir guarda lo que llevas. Salir por el menú lo pierde.' },
])}
<h2>Las teclas</h2>
${p.keys()}
<p>También puedes moverte con las flechas y disparar con la barra espaciadora. Las teclas van por su posición, así que funcionan igual en cualquier teclado.</p>
<h3>En el móvil o la tableta</h3>
<p>El pulgar izquierdo anda y el derecho apunta, los pongas donde los pongas. Empuja más el derecho para disparar, o da un toque para disparar una vez. Un botón amarillo dice lo que haría la F. Toca una habilidad o un consumible para usarlo, o arrastra desde los que van a algún sitio para apuntar; vuelve al botón si te arrepientes.</p>
<h3>La tecla F hace lo que toca</h3>
<p><kbd>F</kbd> sirve para casi todo, y el juego muestra qué hará junto a lo que vayas a usar. Si hay varias cosas a mano, este es el orden: aceptar un pacto, coger algo del suelo, bajarte del vehículo, aquello a lo que te has acercado (un cofre, una máquina o alguien a quien proponerle un pacto), un vehículo y, por último, lo que solo está cerca. Si te acaban de hacer daño, el vehículo va antes que el cofre, la máquina y el pacto, para que puedas escapar.</p>
<h2>Antes de entrar</h2>
${p.figure('menu-es', 'Menú principal del juego', 'El menú: jugar, los desafíos, tu parcela y la ciudad.')}
<p>Al pulsar <strong>${p.t.play}</strong> eliges primero ${to('modes', 'cómo quieres jugar')} y después qué te llevas a la isla. Las dos ventanas aparecen a partir de tu primera subida: antes no hay nada que elegir y entras directamente.</p>
${p.figure('prepare-es', 'Ventana para elegir qué llevarse a la isla', 'A la izquierda, lo que no pierdes. A la derecha, lo que puedes perder y lo que vale.')}
<p>A un lado está lo que no pierdes y al otro lo que pierdes si te borran. Cada cosa dice lo que vale, y caben hasta ${p.n(p.ENTRY.at(-1)!)} tokens entre todas, o ${p.n(ELIMINATION.most)} en una eliminación:</p>
<ul class="plain">
<li><strong>Un arma básica:</strong> pistola o cuchillo, o la katana cuando la ganes. Va siempre contigo y no la pierdes aunque te borren. Tienes la comparación en ${to('weapons', 'Armas')}. También puedes llevarte una de las armas ${to('collection', 'que tengas guardadas')}, y las balas, los consumibles y la armadura que te quedaran de otras partidas.</li>
<li><strong>Dos habilidades</strong> de las seis que hay siempre, o una de las que hayas encontrado en lugar de la segunda. Están todas en ${to('abilities', 'Habilidades')}.</li>
<li><strong>Tokens para gastar:</strong> si tienes cuenta, puedes meter parte de los que has guardado, salvo en una eliminación. Lee antes ${to('tokens', 'cuándo merece la pena')}.</li>
</ul>
<p>Arriba tienes el aspecto de tu bit, ${to('tokens', 'la tienda')}, ${to('collection', 'tu inventario')} y la clasificación. Al principio hay menos: cada una de tus primeras ${p.ALL_OPEN} subidas abre algo nuevo, y el menú te dice qué toca después.</p>
<p>En <strong>Opciones</strong> puedes cambiar el volumen del sonido y de la música, bajar la calidad de imagen si el juego va a tirones, inclinar más la cámara, quitar el temblor o esconder los nombres.</p>`,
    },
    account: {
      title: 'Invitado o con cuenta', lead: 'Puedes jugar sin registrarte. Con una cuenta, lo que subas a la nube se queda contigo.', alt: 'Un bit astronauta delante de un montón de tokens, al atardecer',
      body: (p, to) => `
<h2>La diferencia</h2>
${p.table(['', 'Invitado', 'Con cuenta'], [
  ['Jugar', 'Sí', 'Sí'], ['Guardar los tokens que subes', 'No', 'Sí'], ['Empezar una partida con tokens', 'No', `Hasta ${p.n(p.ENTRY.at(-1)!)}`], ['Conservar las armas, la armadura y lo demás que saques', 'No', 'Sí'], [to('plot', 'Construir tu casa'), 'No', 'Sí'], ['Comprar aspectos', 'No', 'Sí'], ['Ganar desafíos', 'No', 'Sí'], ['Colección y estadísticas', 'No', 'Sí'], ['Salir en la clasificación del servidor', 'No', 'Sí'],
])}
<p>¿Has jugado de invitado y te ha salido una partida buenísima? Cuando subes a la nube, el juego te ofrece crear una cuenta y quedarte lo que llevabas. Tienes ${p.CLAIM_MINUTES} minutos.</p>
<h2>Crear una cuenta</h2>
<p>Solo hacen falta un nombre y una contraseña (${p.t.account.passwordHelp.toLowerCase()}). No te pedimos el correo.</p>
<p>A cambio, en <strong>Cuenta</strong> puedes pedir un <strong>código de recuperación</strong>. Es la única forma de volver a entrar si olvidas la contraseña y solo se enseña una vez, así que guárdalo.</p>
<p>Allí también puedes activar la verificación en dos pasos, que te recomendamos, y salir de la clasificación.</p>
<h2>Cada servidor es un mundo</h2>
<p>Tu cuenta y tus tokens son del servidor en el que juegas. Si mañana entras en el de otra persona, allí empiezas de cero.</p>
<h2>Si se corta la conexión</h2>
<p>Tu bit se queda en la isla ${p.RESUME_SECONDS} segundos, quieto y sin defenderse. El juego te dice cuántos quedan y vuelve solo en cuanto hay conexión. Si cierras o recargas la página, te ofrece volver al abrirla otra vez. Si vuelves a tiempo, sigues donde estabas. Si no, lo pierdes todo, y el juego te cuenta qué, así que desconectarse no sirve para escapar de una pelea.</p>
<p>Si quien para es el servidor, los tokens que llevabas van directos a tu cuenta, y lo demás, a tu inventario. Si juegas como invitado, no cierres la página: tienes ${p.CLAIM_MINUTES} minutos desde que vuelva para crear una y quedártelos.</p>
<p>Lo siguiente que querrás saber es ${to('tokens', 'qué hacer con los tokens guardados')}.</p>`,
    },
    friends: {
      title: 'Jugar con amigos', lead: 'Manda un enlace y jugad en el mismo equipo. No hace falta montar ningún servidor.', alt: 'Cinco bits de colores en fila, a la orilla de la isla',
      body: (p, to) => `
<h2>En el mismo equipo</h2>
<ol class="plain">
<li>En el menú, pulsa <strong>${p.t.withFriend}</strong>. El enlace se copia solo: mándalo.</li>
<li>Entra cuando quieras, antes o después que tus amigos. Quien abra el enlace aparece lo más cerca de ti que se pueda.</li>
</ol>
<p>Podéis ser hasta ${p.FRIENDS.most}, en una partida pública de rey de la isla. No os podéis hacer daño, os repartís los tokens que cojáis cerca y siempre veis dónde están los demás. Lo que subáis a la nube se guarda, como siempre.</p>
<p>Todo el mundo aparece en la costa, aunque los demás estéis más adentro. Si acabas de pelear con otro bit, tus amigos aparecen a unos ${p.metres(p.FRIENDS.away)}: para venir a ayudarte hay que andar un poco.</p>
<p>Si os borran o subís a la nube, podéis volver con vuestros amigos. El enlace vale mientras juegue alguno de vosotros, y ${p.FRIENDS.minutes} minutos más.</p>
<h2>Una partida privada</h2>
<ol class="plain">
<li>Pulsa <strong>${p.t.play}</strong> y, debajo de los ${to('modes', 'modos de juego')}, <strong>${p.t.createRoom}</strong>. Sale tras tus primeras subidas. Elige cómo vais a jugar y cómo de bien lo hacen los bots.</li>
<li>Copia el enlace y mándaselo a tus amigos. También pueden escribir el código en esa misma ventana.</li>
<li>Entra tú también: una partida vacía se cierra al minuto. Quien abra el enlace solo tiene que pulsar <strong>Entrar</strong>. Una eliminación empieza cuando lo dice el primero que entró.</li>
</ol>
<p>La isla es la misma y tiene los mismos bugs. Los huecos se llenan con bots. Pueden ser una mezcla, como en las partidas públicas, o todos fáciles, normales o difíciles.</p>
${p.tip('<strong>En una partida privada no se guarda nada.</strong> Ni los tokens, ni las armas que descubras, ni las estadísticas. Si no fuera así, dos amigos podrían dejarse ganar por turnos para hacerse ricos. Si metes tokens de tu cuenta, los recuperas al salir.')}
<h2>Si sois más</h2>
<p>En rey de la isla entras en la partida pública con más gente que tenga sitio, así que es fácil coincidir. En una eliminación, quienes pulsáis más o menos a la vez jugáis la misma. Quien no sea de tu equipo es un rival hasta que ${to('pacts', 'hacéis un pacto')}.</p>
<h2>Vuestro propio servidor</h2>
<p>El código de Bitlets es libre. Si queréis vuestras propias normas, con otro número de bits o sin cuentas nuevas, cualquiera puede montar un servidor. Se explica en la guía para desarrolladores.</p>`,
    },
    bugs: {
      title: 'Bugs', lead: 'Son IA que aparecen en la isla igual que los bichos en el mundo real. Llevan tokens dentro.', alt: 'Dos fugas, dos daemons, El Cortafuegos y El Ganso entre las ruinas, al atardecer',
      body: (p, to) => `
${p.bugs()}
<p>Los tokens caen al suelo al borrar el bug, y se los queda quien primero pase por encima. Aunque lo hayas borrado tú.</p>
<h2>Fuga</h2>
${p.figure('leak', 'Tres fugas de colores junto a la carretera')}
<p>Lenta y casi inofensiva. Vive en la costa, junto a donde apareces. Es la mejor forma de reunir tus primeros tokens.</p>
<h2>Daemon</h2>
${p.figure('daemon', 'Tres daemons, parecidos a perros, corren por un campo al anochecer')}
<p>Va en manada y corre tanto como tú con la pistola en la mano. De noche te detecta desde más lejos. Si te persiguen varios, no huyas en línea recta: pon una casa de por medio o métete entre los árboles.</p>
<h2>Troyano</h2>
${p.figure('trojan', 'Una fuga verde y, a su lado, dos troyanos: uno cerrado, con el cañón asomando, y otro abierto, con un caballo de madera dentro')}
<p>De lejos parece una fuga, pero tiene ruedas y le asoma un arma por detrás. Si te acercas, se abre y dispara. Tarda casi un segundo en sacarla y para a descansar entre tiros: aprovecha esos momentos.</p>
<p>Lleva una ${p.t.weapon.smg.toLowerCase()}, una ${p.t.weapon.shotgun.toLowerCase()} o un ${p.t.weapon.rifle.toLowerCase()}, y suelta justo la que lleva, con lo que le quede en el cargador. También suelta una armadura ligera o media.</p>
<h2>Sniffer</h2>
${p.figure('sniffer', 'Un sniffer, parecido a un perro de hocico largo, apunta con una línea roja a un bit que huye')}
<p>Todo nariz. Te huele desde lejos, guarda las distancias y te apunta con un ${p.t.weapon.sniper.toLowerCase()}. Su línea roja lo delata, como la de cualquiera que lleve esa arma. Dispara, se aparta y vuelve a apuntar: muévete, pon algo en medio o ve a por él, que de cerca se defiende mal.</p>
<p>Nunca hay más de ${p.n(p.BUGS.sniffer.count.middle)}, todos en el ${to('island', 'centro de la isla')}, y son los que traen los francotiradores, porque ninguna máquina los vende. Al caer dejan también una armadura media. Cuando borran a uno, el siguiente tarda ${p.n(p.BUGS.sniffer.back / 60)} minutos y aparece en otro sitio del centro.</p>
<h2>Caparazón</h2>
${p.figure('shell', 'Dos caparazones: uno verde se esconde tras sus placas y otro azul tiene la espalda rosa al alcance de un bit con katana')}
<p>Por delante es todo armadura, verde si es ligera y azul si es media. Por detrás solo hay piel: ahí nada para tus golpes, y duelen un ${p.percent(p.BUGS.shell.behind.times - 1)} más. Se gira despacio, así que acércate y rodéalo.</p>
<p>Suelta la armadura que le ves. Si se la rompes, te la llevas a medias. Por la espalda, entera.</p>
<h2>Gusano</h2>
${p.figure('worm', 'Un gusano rosa y largo, con una boca redonda llena de dientes, y las dos mitades de otro')}
<p>Es débil y se borra enseguida. Entonces se parte en dos y las dos mitades van a por ti. No se vuelven a partir, y entre las dos sueltan ${p.tokens(p.BUGS.worm.tokens)}, ni uno más. Déjate sitio para retroceder.</p>
<h2>Minero</h2>
${p.figure('miner', 'Un bug redondo con casco amarillo y pico, junto a un montón de tokens')}
<p>No se mueve nunca. Mientras no haya nadie a menos de ${p.metres(p.BUGS.miner.digs.alone)}, cava, y el montón que tiene al lado crece hasta ${p.tokens(p.BUGS.miner.digs.most)}. Es todo para quien lo borre, así que mira el montón antes de atacar. Cuando ve a alguien, para: esperar a su lado es perder el tiempo.</p>
<p>Al primer golpe pide ayuda, y los bugs pequeños que estén a menos de ${p.metres(p.BUGS.miner.calls.reach)} van a por ti. Mira antes alrededor, o date prisa.</p>
<h2>El Cortafuegos</h2>
${p.figure('firewall', 'El Cortafuegos marca un círculo rojo en el suelo mientras un bit huye')}
<p>Vive entre ruinas, cerca del centro de la isla. Antes de golpear pinta un círculo rojo en el suelo: tienes algo menos de un segundo para salir. Quien se quede dentro pierde ${p.n(p.BUGS.firewall.damage)} de vida y sale volando. Si le disparas desde lejos, te lanza cosas adonde vas a estar: no retrocedas en línea recta, cambia de dirección.</p>
<p>Al caer suelta ${p.tokens(p.BUGS.firewall.tokens)}, una habilidad y un ${p.t.weapon.raygun.toLowerCase()} con una skin que solo tiene él. También una armadura pesada.</p>
<h2>El Ganso</h2>
${p.figure('goose', 'El Ganso, enfadado, persigue a un bit rosa junto al lago')}
<p>Hay uno y no para quieto. Vive lejos de la costa, aunque puede seguirte hasta allí. Si lo borran, vuelve al cabo de un rato. Corre más que tú, incluso con el cuchillo, pero se cansa: si aguantas unos segundos, te deja en paz. Si le disparas desde lejos, o le pegas un rato sin dejar que te alcance, se para, grazna y embiste en línea recta: apártate a un lado. Con un ${p.t.patch.overclock} corres más que él, salvo si llevas un fusil, el francotirador o un arma de energía.</p>
<p>Merece la pena: suelta ${p.tokens(p.BUGS.goose.tokens)}, una habilidad, una armadura pesada y su propio ${p.t.weapon.raygun.toLowerCase()}. Nadie sabe quién lo programó.</p>
<h2>El Ransomware</h2>
${p.figure('ransomware', 'El Ransomware, un candado rojo con patas, dispara con un congelador a un bit que se aleja, cubierto de hielo')}
<p>Un candado con patas y un ${p.t.weapon.freezer.toLowerCase()}, en el ${to('island', 'centro de la isla')}. Es lento y aguanta muchísimo. Una línea roja dice dónde va a disparar. Si te congela, se desliza hasta ti, se abre y se queda el ${p.percent(p.BUGS.ransomware.blow.takes.part)} de tus tokens. Si no, sus golpes solo hacen daño.</p>
<p>Lo que ha quitado lo lleva escrito encima, y cae todo cuando alguien lo borra, para quien llegue antes. Así que cuanto más ha robado, más vale.</p>
<ul><li><strong>Cambia de dirección</strong> mientras dispara, o ponte detrás de algo.</li><li><strong>Quédate lejos:</strong> si tiene mucho que deslizarse, te da tiempo a salir del círculo rojo.</li><li><strong>Ataca mientras recarga.</strong></li></ul>
<h2>El Desbordamiento</h2>
${p.figure('overflow', 'El Desbordamiento, naranja y saliéndose de su depósito, barre el suelo con un láser mientras un bit se aleja')}
<p>Una fuga que ya no cabe en su depósito, con un ${p.t.weapon.laser.toLowerCase()}. Cuanta menos vida le queda más grande se hace, y pasa del verde al amarillo y luego al rojo. Su rayo sale más caliente y dura más, y descansa menos.</p>
<ul><li><strong>Mira la línea antes del rayo.</strong> A veces te apunta a ti y a veces va por delante, esperando a que te metas en él. Aléjate de ella.</li><li><strong>Gira despacio:</strong> de cerca, das la vuelta a su alrededor más deprisa de lo que puede seguirte. Tampoco te pegues: cuando el suelo se ponga rojo, da un paso atrás.</li><li><strong>Deja el final para cuando estés bien.</strong> Es cuando más peligro tiene.</li></ul>
<p>Hay uno de cada. Dejan el arma que usan, una habilidad rara o mejor, una armadura media, un consumible y balas. Lo puede coger cualquiera. Lo hacéis entre dos, o uno solo si va bien preparado y es rápido. El siguiente tarda ${p.n(p.BUGS.overflow.back / 60)} minutos y aparece en otro sitio.</p>
<h2>El Monolito</h2>
${p.figure('monolith', 'El Monolito, un gigante hecho de ordenadores viejos con una pantalla por cara, a punto de golpear a tres bits')}
<p>Cada ${p.n(p.megaMinutes)} minutos, más o menos, el mapa marca un sitio lejos de la costa y empieza una cuenta atrás de un minuto. Ahí cae El Monolito. Si nadie lo borra, se va a los ${p.n(p.MEGA.stays / 60)} minutos.</p>
<p>Se repara solo todo el rato, así que por tu cuenta no vas a ninguna parte: hacéis falta cuatro o cinco. Mientras viva, quien tienes al lado te sirve más vivo. También los bits que no conoces, y casi todos los bots piensan lo mismo.</p>
<ul><li><strong>Levanta los brazos:</strong> va a golpear todo lo que tiene alrededor. Sal del círculo.</li><li><strong>Se le ponen los ojos azules:</strong> dispara por el suelo a los que están más lejos. Apártate a un lado.</li><li><strong>Se le pone la cara amarilla:</strong> caen cosas donde está cada uno, tres veces seguidas. No te pares.</li></ul>
<p>Sus ${p.tokens(p.BUGS.monolith.tokens)} son para todos los que ayudaron. La mitad se reparte a partes iguales y la otra mitad según lo que hizo cada uno, a partir del ${p.percent(p.MEGA.loot.least)} de su vida. Además hay un arma especial, una armadura pesada y una habilidad legendaria, para tres de vosotros al azar. Tu parte solo la ves y la coges tú, aunque te borrasen durante la pelea: tienes ${p.n(p.MEGA.loot.seconds)} segundos para ir a por ella. Arriba, en la pantalla, pone cuánto te tocaría.</p>
<p>Cuando la recoges es como todo lo que llevas. A partir de ahí, cada uno decide si se va en paz.</p>
${p.tip(`<strong>A los grandes, mejor en grupo.</strong> El reparto de un ${to('pacts', 'pacto')} compensa: sobrevivís más y, mientras uno distrae, los demás disparan.`)}`,
    },
    tokens: {
      title: 'Tokens', lead: 'Un token es cómputo, que es lo que quiere toda IA. Son tu dinero y también tu puntuación.', alt: 'Dos bits se disputan un montón de tokens junto a un campo de trigo',
      body: (p, to) => `
<h2>Ganarlos y perderlos</h2>
${p.table(['Qué pasa', 'Qué ocurre con los tokens'], [
  ['Borras un bug', 'Caen al suelo y se los queda quien pase por encima'], ['Borras a un bit', `Cae el ${p.percent(p.DROP_SHARE)} de los suyos y el resto desaparece`], ['Compras en una máquina', 'Pagas con los que llevas, así que baja tu puntuación'], ['Subes a la nube', 'Van todos a tu cuenta'], ['Vendes algo del inventario', 'Te dan la mitad de su valor'], ['Te borran', 'Pierdes los que llevabas; los guardados no se tocan'], ['Sales por el menú', 'Pierdes los que llevabas'],
])}
<p>Los tokens del suelo duran un rato y después desaparecen. No los dejes para luego.</p>
<h2>¿Gastar o ahorrar?</h2>
<p>Cada compra te hace más fuerte y te baja en la clasificación. No hay una respuesta buena: un ${p.t.weapon.rifle.toLowerCase()} de ${p.cost('rifle')} se paga solo si sabes usarlo, y es dinero tirado si te borran al minuto.</p>
<h2>Empezar con tokens guardados</h2>
<p>Si tienes cuenta, puedes entrar en una partida de rey de la isla con ${p.ENTRY.slice(1, -1).map((v) => p.n(v)).join(', ')} o ${p.n(p.ENTRY.at(-1)!)} de tus tokens. No te dan ventaja al aparecer: tienes que llegar vivo a una máquina para gastarlos, y si te borran los pierdes.</p>
<p>El máximo son ${p.n(p.ENTRY.at(-1)!)} para que nadie pueda comprar la victoria. Lo hemos probado con bots durante horas y, de media, <strong>entrar sin nada es lo que mejor sale</strong>. Mete tokens si tienes un plan, no por si acaso.</p>
<p>También puedes prepararte en casa, en ${to('collection', 'la armería')}: es más cara que una máquina, pero apareces con ello puesto.</p>
<p>Si entras con un arma guardada, lo que vale cuenta para ese máximo. Es más de lo que cuesta en una máquina: con un ${p.t.weapon.raygun.toLowerCase()} puedes meter hasta ${p.n(Math.max(...p.ENTRY.filter((v) => v <= p.entryWith('raygun'))))} tokens. Las habilidades que hay que encontrar cuentan igual: ${p.n(p.ABILITIES.repair.price)} una de tipo «${p.t.rarity.rare.toLowerCase()}», ${p.n(p.ABILITIES.blades.price)} una de tipo «${p.t.rarity.ultra.toLowerCase()}» y ${p.n(p.ABILITIES.meteors.price)} una de tipo «${p.t.rarity.legendary.toLowerCase()}». También cuentan las balas, los consumibles y la armadura que saques del inventario.</p>
<h2>Para qué ahorrar</h2>
<p>Sobre todo, para ${to('plot', 'tu casa')}. Con una cuenta tienes una parcela con una casita y un ordenador viejo dentro, y los tokens guardados la convierten en un centro de datos: una casa más grande, mejores servidores y algo que les dé energía. Entre todos los servidores te dan capacidad de cómputo, y para eso construyes.</p>
<p>También hacen unos pocos tokens al día. Un servidor sin energía se apaga, pero no se rompe. Y si pasas un tiempo sin jugar, la casa sigue como la dejaste.</p>
<p>Tu casa está en ${to('plot', 'una ciudad')}, junto a las de tus vecinos, si tú quieres. Y cada semana te da puntos en ${to('plot', 'una liga')}.</p>
<h2>La tienda</h2>
<p>En el menú, los tokens guardados compran aspectos: ${p.goods.count} cosas, desde ${p.tokens(p.goods.least)} hasta ${p.n(p.goods.most)}. Hay cuerpos, ojos, gorros, acabados, pinturas para las armas, rastros y formas de borrar, de subir y de escribir tu nombre. Ninguna te ayuda en la partida y todas son tuyas para siempre. Puedes probártelo todo antes de comprar, también sin cuenta.</p>
<p>Una pintura va en cualquier arma que lleves y no se pierde nunca. Si el arma tiene skin propia, se ve esa.</p>
<p>La clasificación cuenta lo que gastas aquí, así que comprar nunca te quita el puesto. Y no jugar no cuesta nada: tus tokens seguirán ahí cuando vuelvas.</p>
<h2>No son dinero</h2>
<p>Los tokens no son una criptomoneda y no se compran ni se venden. Tampoco se pueden pasar de un servidor a otro. Lo único que puedes hacer con ellos es ${to('machines', 'gastarlos en las máquinas')}, en tu aspecto o en ${to('plot', 'tu casa')}.</p>`,
    },
    machines: {
      title: 'Máquinas y tienda', lead: 'Dónde gastar los tokens. En las máquinas hay lo que necesitas, en la tienda portátil lo justo y en el mercado negro, lo más fuerte.', alt: 'Dos bits delante de dos máquinas, al atardecer',
      body: (p, to) => `
<p>Acércate a una máquina y pulsa <kbd>F</kbd>. Compra con el ratón o con los números, y cambia de estante con <kbd>Tab</kbd>. Todas venden lo mismo: la roja se abre por los consumibles y la azul, por las armas. Hay una en cada pueblo y cuatro más en <strong>la plaza</strong>, donde se cruzan las dos carreteras del centro. Si no ves ninguna, una flecha en el borde de la pantalla te lleva a la más cercana. Mientras miras el catálogo te pueden atacar, así que decide antes de llegar.</p>
${p.figure('shop-es', 'Pantalla del juego con el catálogo de una máquina', 'El catálogo se abre a un lado, sin parar la partida.')}
<h2>Armas</h2>
${p.shelf('hardware', { smg: 'Muchas balas en un momento, de cerca.', shotgun: 'Para pelear de cerca.', double: 'Dos tiros casi a la vez y una recarga larga.', rifle: 'Mucho daño seguido, pero pesa.', burst: `${p.WEAPONS.burst.burst.shots} balas certeras cada vez que disparas.`, raygun: 'Atraviesa a todos los que pille en línea.', ammo: `Sirven para todas las armas del mismo tipo que la que lleves. El precio depende del tipo: ${p.bulletPrices()}.` })}
<p>Al comprar un arma sueltas la que hubieras encontrado antes. La básica se queda contigo. Tienes todos los números en ${to('weapons', 'Armas')}.</p>
<h2 id="upgrades">Mejoras</h2>
<p><strong>Las armas solo se mejoran en el taller.</strong> Está en medio de la plaza, en el ${to('island', 'centro de la isla')}, y se reconoce por el rayo de luz dorada. Mejora el arma que llevas en la mano, también la básica, paso a paso:</p>
${p.upgrades(['Paso', 'Dispara y recarga', 'Daño', 'Precio'])}
<p>Solo valen los tokens que hayas ganado en la isla en esa vida. <strong>La mejora también es solo para esa vida:</strong> si subes el arma a la nube, se guarda como la encontraste y te devuelven la mitad de lo que costaron sus mejoras, las pagaras tú u otro. Si te borran, el arma cae al suelo ya mejorada y la coge otro.</p>
<p>Con una MK5 ganas a casi cualquiera que lleve la misma arma. Contra dos a la vez, no. Además, todos ven en el mapa a quien lleva una.</p>
<h2>Defensa</h2>
${p.shelf('armor', { light: `Absorbe ${p.ARMOR.light.points} de daño antes que tu vida.`, medium: `Lo mismo, con ${p.ARMOR.medium.points}.`, charge: `Repone ${p.CHARGE.points} puntos de la armadura que llevas.`, bomb: 'Para proponer un pacto. Cada uno cuesta el doble que el anterior.' })}
<p>Cómo funciona la armadura está en ${to('fights', 'Peleas y botín')}, y el chaleco bomba en ${to('pacts', 'Pactos')}.</p>
<h2>Consumibles</h2>
<p>Puedes llevar ${p.MAX_PATCHES} y los usas con <kbd>1</kbd>, <kbd>2</kbd> y <kbd>3</kbd> cuando quieras, incluso en mitad de una pelea. Cada uno vale una vez.</p>
${p.shelf('patches')}
${p.cards([
  { picture: 'frost', alt: 'Un bit congelado anda despacio dentro de un círculo de hielo y otro se escapa', title: p.t.patch.frost, text: `La lanzas adonde apuntas, hasta a ${p.metres(p.PATCHES.frost.reach)}, y las paredes la paran. Quien esté a menos de ${p.metres(p.PATCHES.frost.radius)} cuando cae pierde un ${p.percent(1 - p.PATCHES.frost.speed)} de velocidad, bugs incluidos. Con el ratón o con el dedo, pulsa primero el botón y luego el sitio.` },
  { picture: 'smoke', alt: 'Una nube de humo espesa esconde a quien está dentro, y un bit lo busca', title: p.t.patch.smoke, text: `Una nube de ${p.metres(p.PATCHES.smoke.radius * 2)} de ancho a tu alrededor. Nadie ve a quien está dentro salvo su equipo, tampoco los bots ni los bugs. Si disparas o lanzas algo desde ahí, todos te ven un momento.` },
], 'two')}
<h3>Bugs en un tarro</h3>
<p>Con un tarro puedes atrapar un bug vivo y llevártelo a casa como ${to('plot', 'mascota')}. Primero hazle daño: cuando le salga un tarro encima, acércate y usa el tuyo. Los grandes no caben.</p>
${p.jars(['Bug', 'Vida que puede quedarle', 'Rareza'])}
<p>El bug que atrapas no suelta nada ni cuenta como borrado. Ocupa el sitio de un consumible hasta que subas a la nube. Si te borran, otro puede llevárselo.</p>
<h3>Sin pagar</h3>
<p>Cada vez que empiezas, el primer bug que borras suelta un ${p.t.patch.patch.toLowerCase()}. Después sueltan algo de vez en cuando, y ${to('bugs', 'los grandes')}, menos El Monolito, siempre. Si te borran, los que lleves caen al suelo. Si borras a alguien, puedes recoger los suyos. Los que te queden al subir a la nube se guardan en ${to('collection', 'tu inventario')}, menos el ${p.t.patch.patch.toLowerCase()} del primer bug.</p>
<h2>Cofres</h2>
${p.figure('boxes', 'Dos cofres morados con correas doradas junto a una casa: uno está cerrado, y al lado del abierto hay un parche y unas balas')}
<p>Hay ${p.n(p.BOX_COUNT)} en la isla, junto a las casas, en las ruinas y en las granjas. Son morados o dorados: las cajas de madera solo estorban. Acércate a uno, pulsa <kbd>F</kbd> y quédate quieto ${p.BOXES.seconds} segundos. Si andas, disparas o te dan, hay que empezar de nuevo.</p>
<p>Dentro hay consumibles, balas, a veces una armadura y, menos veces, un arma de las que venden las máquinas. Tokens, nunca. Todo cae al suelo y lo puede coger cualquiera.</p>
${p.table(['Dónde', 'Con armadura', 'Con un arma'], [['Costa', p.percent(p.BOX_KINDS.coast.armor), p.percent(p.BOX_KINDS.coast.weapon)], ['Interior', p.percent(p.BOX_KINDS.inland.armor), p.percent(p.BOX_KINDS.inland.weapon)], ['Centro', p.percent(p.BOX_KINDS.middle.armor), p.percent(p.BOX_KINDS.middle.weapon)]])}
<p>Los del ${to('island', 'centro de la isla')} son dorados, pueden traer una ${p.t.armor.medium.toLowerCase()} y suelen tener las armas más caras.</p>
<p><strong>Hace un ruido que te delata,</strong> aunque nadie te pueda ver. Una vez abierto, el cofre desaparece y sale otro en otro sitio, igual de lejos del mar.</p>
<h2 id="market">El mercado negro</h2>
<p><strong>Lo más fuerte no se compra en casa.</strong> Se consigue en la isla, comprándolo en el mercado negro o quitándoselo a quien lo lleve. Abre en una de las cuatro carreteras que salen de la plaza, cada vez en una distinta, con una unidad de cada cosa. Lo verás por su rayo de luz violeta. El mapa dice dónde está, qué queda y cuánto tiempo.</p>
${p.market(['Qué', 'Precio'])}
<p>Abre ${p.n(p.MARKET.open / 60)} minutos con un arma, una habilidad y una ${p.t.armor.heavy.toLowerCase()}, y se lo lleva quien llegue antes. Solo valen los tokens que hayas ganado en la isla en esa vida, no los que traías. Lo que compras es tuyo si ${to('upload', 'sales de allí con ello')}, y si te borran lo puede coger otro.</p>
<h2>La tienda portátil</h2>
<p>Pulsa <kbd>B</kbd> en cualquier sitio. Cuesta más o menos la mitad más que una máquina y solo tiene lo básico: ${p.t.patch.patch.toLowerCase()} por ${p.ordered('patch')}, ${p.t.armor.light.toLowerCase()} por ${p.ordered('light')}, ${p.t.charge.toLowerCase()} por ${p.ordered('charge')} y balas. Armas, ninguna.</p>
<p>Lo que pides tarda ${p.SHOP.seconds} segundos en llegar y lo pagas entonces. Puedes seguir andando, pero <strong>si te hacen daño o empiezas a subir a la nube, se cancela</strong>. Sirve para prepararte, no para salvarte en mitad de una pelea.</p>
${p.tip('<strong>Los patinetes y las motos se recargan junto a las máquinas.</strong> Llega, compra y sal sobre ruedas.')}`,
    },
    upload: {
      title: 'Subir a la nube', lead: 'La única forma de irte con lo que has conseguido. También es cuando más fácil lo tienen para borrarte.', alt: 'Un bit sube a la nube dentro de un rayo de luz, de noche, mientras otro le dispara',
      body: (p, to) => `
<h2>Cómo se hace</h2>
<p>Pulsa <kbd>T</kbd> y quédate quieto. Tarda ${p.uploadSeconds(0)} segundos, y uno más por cada ${p.uploadStep} tokens que lleves. Un rayo de luz sube hasta el cielo y les dice a todos los que estén cerca dónde estás.</p>
${p.uploads()}
<p>Se cancela si te mueves, si usas ${p.t.ability.dash} o ${p.t.ability.blink} o si te hacen daño, y hay que empezar de nuevo. Puedes girarte y disparar mientras subes.</p>
<h2>Qué te llevas</h2>
<ul class="plain">
<li><strong>Todos los tokens</strong> que llevas encima. Con ellos pagas ${to('plot', 'tu casa')} y ${to('tokens', 'tu aspecto')}.</li>
<li><strong>El arma que hayas encontrado,</strong> la lleves en la mano o a la espalda. Se queda en ${to('collection', 'tu inventario')}. Si está lleno, se vende por la mitad de su precio: una escopeta, por ejemplo, suma ${p.tokens(p.saleValue('shotgun'))}. La que te prestan los bugs se queda en la isla.</li>
<li><strong>La habilidad que hayas encontrado,</strong> de la misma manera.</li>
<li><strong>Las balas, los consumibles y la armadura,</strong> que también se quedan en ${to('collection', 'tu inventario')}. Las balas con las que empieza todo el mundo no cuentan.</li>
<li><strong>Lo que hayas descubierto,</strong> que pasa a tu ${to('collection', 'colección')}. Esto lo conservas aunque te borren.</li>
</ul>
<h2>El extra por quedarte</h2>
<p>Cuanto más ganas en una misma vida, más añade subirlo. El máximo, con ${p.n(p.BONUS.at(-1)!.from)} tokens, lo dobla. Gastar no te hace bajar de tramo. Lo que traías no cuenta. La línea debajo de tus tokens dice cuántos te faltan para el siguiente.</p>
${p.bonus()}
<p>Solo es tuyo cuando lo has subido: si te borran, lo pierdes con el resto. No cuenta para la liga ni para los desafíos, y no lo hay en las partidas privadas ni en las ${to('modes', 'eliminaciones')}, que en su lugar tienen premios.</p>
<p><strong>La primera subida de cada día te da ${p.plot.daily.extra} más,</strong> si has ganado al menos ${p.plot.daily.least} en esa vida. Hace falta una cuenta, y el día cambia a medianoche UTC.</p>
<h2>Que no te pillen</h2>
<ul class="plain">
<li>Aléjate de las carreteras y de las máquinas. El rayo solo se ve desde unos ${p.sight} metros, así que cuanta menos gente pase por ahí, mejor.</li>
<li>No esperes a ir primero. A quien más tokens lleva lo ve todo el mundo en el mapa, con una corona. A partir de ${p.n(p.HUNT.from)} van a por él, y también a por quien suba tanto. Te avisamos: encárgate de quien venga y sube después, que tardan un rato en volver.</li>
<li>Borra primero los bugs que tengas cerca. Una fuga despistada también interrumpe la subida.</li>
<li>Guarda el escudo para los últimos segundos. Para todo el daño, y con él la subida no se corta.</li>
<li>Si has hecho un pacto, que te cubran. Subir por turnos es de lo mejor que tiene ir en grupo.</li>
</ul>`,
    },
    weapons: {
      title: 'Armas', lead: 'Hay doce. Las mejores pesan más, y todas menos las básicas se pueden perder.', alt: 'Cinco bits en fila, cada uno con un arma distinta',
      body: (p, to) => `
${p.weapons()}
<p>Todos los bits tienen ${p.facts.health} de vida, y el cuerpo que elijas no cambia nada. El alcance de la escopeta engaña: los perdigones se abren, y de lejos solo te dará alguno.</p>
<h2>Cuál borra antes</h2>
<p>El tiempo mínimo para borrar a un bit sin protección, si aciertas todos los disparos:</p>
${p.quickest()}
<p>El cuchillo empata con la escopeta en los números, pero antes tienes que llegar. Lo compensa que con él corres más.</p>
<h2>Elegir bien</h2>
<ul class="plain">
<li><strong>${p.t.weapon.pistol}:</strong> sirve para todo y no destaca en nada. Buena para empezar.</li>
<li><strong>${p.t.weapon.knife}:</strong> para quien prefiere correr. Va muy bien con ${p.t.ability.hook} o ${p.t.ability.blink}.</li>
<li><strong>${p.t.weapon.katana}:</strong> con ${p.hits('katana')} cortes basta y llega más lejos que el cuchillo, pero fallar sale caro. Se gana en ${to('collection', 'un desafío')}.</li>
<li><strong>${p.t.weapon.smg}:</strong> la más barata de la máquina. Vacía sus ${p.WEAPONS.smg.magazine} balas en menos de dos segundos, así que acércate y no falles.</li>
<li><strong>${p.t.weapon.shotgun}:</strong> buena por lo que cuesta. Úsala pegado a alguien o al doblar una esquina.</li>
<li><strong>${p.t.weapon.double}:</strong> los dos tiros, casi juntos, pueden borrar a quien tengas pegado y no lleve armadura. Si no lo borran, te espera una recarga larga: corre o cambia al arma básica.</li>
<li><strong>${p.t.weapon.rifle}:</strong> ideal contra bugs grandes. Te hace lento, así que no cuentes con escapar.</li>
<li><strong>${p.t.weapon.burst}:</strong> con un clic salen ${p.WEAPONS.burst.burst.shots} balas, aunque sueltes el botón. Mantiene la puntería de lejos y pesa aún más que el otro fusil.</li>
<li><strong>${p.t.weapon.raygun}:</strong> no falla por poco y atraviesa a todos los que estén en línea. Entre disparo y disparo pasa más de un segundo.</li>
<li><strong>${p.t.weapon.sniper}:</strong> ${p.hits('sniper')} disparos desde más lejos que nadie. De cerca no sirve y es la que más pesa: si te alcanzan, cambia al arma básica.</li>
<li><strong>${p.t.weapon.freezer}:</strong> cada acierto frena, y ${p.WEAPONS.freezer.chill.hits} seguidos dejan a alguien clavado en el sitio. Pega poco más que la pistola, así que congela y remata con lo que más duela.</li>
<li><strong>${p.t.weapon.laser}:</strong> para quien tiene buen pulso. Cuanto más tiempo lo mantienes sobre alguien, más duele, y si lo pierdes empieza de nuevo.</li>
</ul>
<h2>La línea del francotirador</h2>
<p>Quien lo lleva en la mano enseña a todos una línea roja y fina hacia donde apunta. Si te apunta a ti, se hace más gruesa y la imagen se abre para que veas quién es. Al sacarlo y al recargar, la línea se ve un momento antes de que pueda disparar, y también cuando sale de la ${p.t.ability.cloak}. Sal de la línea o pon algo en medio: no atraviesa paredes.</p>
<p>No lo vende ninguna máquina. Los ${to('bugs', 'sniffers')} llevan uno, El Monolito puede dejar otro y lo dan algunos desafíos mensuales. Lo normal es quitárselo a quien lo tenga.</p>
<h2 id="traits">Armas con rasgo</h2>
<p>Un arma que se gana arriesgando puede ser algo distinta de las demás de su clase. Lo ves en su nombre antes de cogerla, y en el suelo la marca un anillo azul. Nunca es mejor sin más: cada rasgo da algo y quita algo.</p>
${p.traits()}
<p>Los tienen los bugs que llevan armas, los cofres dorados, El Monolito y ${to('machines', 'el mercado negro')}. Las máquinas y la armería no, y ${to('plot', 'el banco de armas de tu parcela')} puede poner uno. El rasgo va con el arma: si la subes, te lo quedas, y si te borran, pasa a otro.</p>
<h2>El congelador y el láser</h2>
<p>Solo se venden en ${to('machines', 'el mercado negro')}. ${to('bugs', 'El Ransomware')} lleva un ${p.t.weapon.freezer.toLowerCase()} y ${to('bugs', 'El Desbordamiento')}, un ${p.t.weapon.laser.toLowerCase()}. También los dan El Monolito y algunos desafíos mensuales. Los dos usan balas de energía, y de cada una salen varios disparos.</p>
<ul class="plain">
<li><strong>Si te congelan,</strong> no puedes andar, ni usar ${p.t.ability.dash} o ${p.t.ability.blink}, durante ${p.n(p.FROZEN.seconds)} segundo. Sí puedes disparar y usar el escudo. Después nadie puede volver a congelarte en ${p.n(p.FROZEN.immune)} segundos, aunque sean varios.</li>
<li><strong>Para que no te congelen,</strong> no te quedes a tiro: el escudo para el frío, y detrás de algo no te llegan los disparos. Si pasa algo más de un segundo sin que te den, la cuenta vuelve a empezar.</li>
<li><strong>Contra el láser,</strong> ponte detrás de algo. Se para en lo primero que toca, y al volver a darte empieza desde abajo.</li>
</ul>
<h2>Balas</h2>
<p>Las armas de fuego tienen cargador, y te puedes quedar sin balas. Las comparten todas las armas del mismo tipo. Empiezas con el cargador lleno y otros ${p.START_MAGAZINES} de repuesto. Dos tienen el cargador pequeño y traen más: la ${p.t.weapon.double.toLowerCase()}, ${p.supplies('double')} cartuchos de repuesto, y el ${p.t.weapon.burst.toLowerCase()}, ${p.supplies('burst')} balas.</p>
${p.magazines()}
<ul class="plain">
<li><strong>Recarga con <kbd>R</kbd>.</strong> Si disparas con el cargador vacío, se recarga solo. Puedes andar mientras tanto, pero no disparar.</li>
<li><strong>Se corta</strong> si cambias de arma, si empiezas a subir a la nube o si te pones a conducir. Mientras subes solo tienes lo que quede en el cargador.</li>
<li><strong>Hay más balas</strong> en los bugs, en los bits que borres, que sueltan la mitad de las suyas, y en ${to('machines', 'las máquinas')}. Las del suelo se cogen al pasar por encima.</li>
<li><strong>Sin ninguna</strong> te quedan los golpes: quitan ${p.SHOVE.damage} de vida, y solo de cerca.</li>
</ul>
<h2>Dos armas</h2>
<p>El arma básica con la que empiezas va siempre contigo. Además puedes llevar otra: comprada, cogida del suelo o guardada de otra partida. Cambias de una a otra con <kbd>X</kbd>. Si coges una nueva, sueltas la que habías encontrado antes.</p>
<p>Lo que llevas a la espalda también pesa, aunque la mitad que en la mano. Con el cuchillo y un fusil a la espalda corres menos que solo con el cuchillo.</p>
<p><strong>La primera llega sola.</strong> Mientras solo tengas un arma básica, cada ${p.n(p.FIRST_WEAPON.bugs)} bugs que borras cae una ${p.t.weapon.smg.toLowerCase()} o una ${p.t.weapon.shotgun.toLowerCase()}. Es prestada, así que no va a tu inventario.</p>
<p>Las armas del suelo duran menos de medio minuto. También las consigues en ${to('machines', 'las máquinas')}, quitándoselas a otro bit o borrando a ${to('bugs', 'los bugs que llevan una')}: troyanos, sniffers y todos los grandes. De vez en cuando hay una en ${to('machines', 'un cofre')}.</p>
<h2>Skins</h2>
<p>Una misma arma puede tener colores distintos. Es solo el aspecto: una skin nunca cambia el daño, ni la velocidad, ni nada. Están todas en la ${to('collection', 'colección')}.</p>
<h2>Armas de los desafíos</h2>
<p>La katana es tuya para siempre cuando la ganas. Los ${to('collection', 'desafíos semanales y mensuales')} dan armas protegidas: durante ${p.PROTECTED_DAYS} días nadie te las puede quitar, y después son como las demás.</p>`,
    },
    abilities: {
      title: 'Habilidades', lead: 'Llevas dos, en Q y E. Se recargan solas.', alt: 'Un bit azul aguanta los disparos de otro dentro de una burbuja',
      body: (p, to) => `
<p>Eliges dos antes de entrar. Durante la partida puedes cambiar <strong>la segunda</strong>, la de <kbd>E</kbd>, por la que encuentres: las sueltan algunos bugs y todos los bits. Montado en un vehículo no puedes usarlas.</p>
<p>La etiqueta dice lo que cuesta encontrar cada una en la isla: los bugs sueltan más las de tipo «${p.t.rarity.common.toLowerCase()}» y menos las de tipo «${p.t.rarity.ultra.toLowerCase()}». Hay seis que puedes elegir siempre antes de entrar, y otras cuatro que hay que encontrar.</p>
<h2>Las que tienes siempre</h2>
${p.abilities({
  dash: { alt: 'Un bit azul acelera y deja su silueta detrás', text: `Un acelerón de unos ${p.facts.dashMetres} metros hacia donde apuntas, andes hacia donde andes. Para huir, apunta antes hacia la salida. Es la que menos tarda en volver.` },
  blink: { alt: 'Un bit verde desaparece de un sitio y aparece en otro', text: `Te teletransportas ${p.facts.blinkMetres} metros hacia donde apuntas. Cruza paredes, si al otro lado hay sitio.` },
  shield: { alt: 'Una burbuja para las balas que van hacia un bit', text: `Una burbuja que para todo el daño durante ${p.s(p.facts.shield)}. Si disparas, se rompe.` },
  pulse: { alt: 'Una onda empuja a un bit y a dos bugs', text: `Empuja a todos los de alrededor y les quita ${p.facts.pulseDamage} de vida. Perfecta cuando te rodea una manada.` },
  hook: { alt: 'Un bit atrapa a otro con un gancho', text: `Trae hacia ti al primero que toque y le quita ${p.facts.hookDamage} de vida. A los grandes no los mueve, salvo a El Ganso: solo les quita la vida.` },
  cloak: { alt: 'Un bit se vuelve casi invisible dentro de una nube de humo', text: `Tus rivales no te ven durante ${p.s(p.facts.cloak)}, tampoco en el mapa, y los bugs y los bots dejan de perseguirte. Si disparas, reapareces.` },
})}
<h2>Las que hay que encontrar</h2>
<p>Las sueltan los bugs, y las de tipo «${p.t.rarity.legendary.toLowerCase()}» solo ${to('bugs', 'los bugs grandes')} y ${to('machines', 'el mercado negro')}. También las dan algunos ${to('collection', 'desafíos')}. Si subes a la nube con una, se queda ${to('collection', 'en tu inventario')}.</p>
${p.foundAbilities({
  repair: { alt: 'Un bit se cura rodeado de cruces verdes', text: `Recuperas ${p.ABILITIES.repair.heal} de vida en ${p.s(p.ABILITIES.repair.seconds)}. Cualquier golpe la corta, así que escóndete antes o ponte un escudo.` },
  blades: { alt: 'Tres katanas giran alrededor de un bit y alcanzan a otro', text: `Tres katanas giran a tu alrededor durante ${p.s(p.ABILITIES.blades.seconds)}. Cada corte quita ${p.ABILITIES.blades.damage} de vida. No atraviesan paredes.` },
  meteors: { alt: 'Meteoritos cayendo sobre círculos rojos junto a un bit que huye', text: `Caen ${p.ABILITIES.meteors.count} alrededor del sitio al que apuntas, a ${p.metres(p.ABILITIES.meteors.reach)}. Cada uno quita ${p.ABILITIES.meteors.damage} de vida, pero el suelo avisa antes en rojo.` },
  helper: { alt: 'Un bug pequeño con una cinta roja ataca a un bit', text: `Una fuga domesticada va contigo ${p.s(p.ABILITIES.helper.seconds)} y ataca a quien esté peleando contigo. Tiene ${p.ABILITIES.helper.hp} de vida y se la puede borrar.` },
})}
<h2>Parejas que funcionan</h2>
<ul class="plain">
<li><strong>${p.t.ability.hook} y cuchillo o escopeta:</strong> tú decides la distancia.</li>
<li><strong>${p.t.ability.hook} y ${p.t.ability.blades}:</strong> lo que traigas se queda dentro del torbellino.</li>
<li><strong>${p.t.ability.shield} y ${p.t.ability.repair}:</strong> nadie te corta la cura mientras dura la burbuja.</li>
<li><strong>${p.t.ability.cloak} y ${p.t.ability.dash}:</strong> para quien prefiere no pelear.</li>
<li><strong>${p.t.ability.shield} y ${p.t.ability.pulse}:</strong> para aguantar mientras ${to('upload', 'subes a la nube')}.</li>
</ul>
${p.tip(`<strong>${p.t.patch.reboot}</strong> es un consumible de ${p.cost('reboot')} que recarga las dos habilidades al momento.`)}`,
    },
    fights: {
      title: 'Peleas y botín', lead: 'Qué ganas al borrar a otro bit, qué pierdes si te borran y cómo salir vivo.', alt: 'Dos bits se disparan entre las ruinas',
      body: (p, to) => `
<h2>Si borras a alguien</h2>
<p>En el suelo quedan su armadura, sus consumibles, la mitad de sus balas, el ${p.percent(p.DROP_SHARE)} de sus tokens, su arma y una de sus dos habilidades. Los tokens, las balas, los consumibles y la armadura los recoges al pasar.</p>
<p>Del arma y la habilidad <strong>solo puedes quedarte una</strong>. Al coger una con <kbd>F</kbd>, la otra desaparece. Una persona nunca pierde su arma básica, así que si no llevaba otra solo queda la habilidad. Los bots sí sueltan la suya cuando tiene una skin.</p>
${p.tip('<strong>Mira alrededor antes de agacharte.</strong> Los disparos atraen a gente, y quien llega el último a una pelea suele ser quien se lleva el botín.')}
<h2>Si te borran</h2>
<p>Pierdes los tokens que llevabas, el arma que hubieras encontrado, las balas, los consumibles y la armadura. Vuelves a la costa con tu arma básica y las dos habilidades que elegiste. Al aparecer tienes un escudo de ${p.s(p.facts.spawnShield)}, que se va en cuanto disparas. Los bots no empiezan una pelea contigo durante ${p.TRUCE} segundos, salvo que dispares a alguien o cojas lo que se había ganado otro.</p>
<h2>Curarte</h2>
<p>Si pasas ${p.facts.healAfter} segundos sin que te toquen, recuperas ${p.facts.healRate} de vida por segundo. Para algo más rápido, un ${p.t.patch.patch.toLowerCase()} devuelve ${p.PATCHES.patch.heal} al instante.</p>
<h2>La armadura</h2>
${p.armor({ light: `En las máquinas, por ${p.cost('light')}. La llevan los caparazones, y a veces la sueltan los daemons y los troyanos. También hay en los cofres.`, medium: `En las máquinas, por ${p.cost('medium')}. La sueltan los troyanos, los sniffers, El Ransomware, El Desbordamiento y los caparazones azules. También hay en los cofres dorados.`, heavy: `La sueltan El Cortafuegos, El Ganso y El Monolito, y el mercado negro la vende por ${p.tokens(p.MARKET.price.heavy)}. Pesa: andas un ${p.percent(p.ARMOR.heavy.slower)} más despacio.` })}
<p>Es la barra azul. Se gasta antes que tu vida y no vuelve sola: <strong>recárgala en una máquina</strong>, ${p.CHARGE.points} puntos por ${p.cost('charge')}. Aunque se quede a cero la sigues llevando puesta.</p>
<p>Todo el mundo ve la que llevas y cuánto le queda. Si te borran, cae al suelo al menos a media carga y se la pone quien pase por encima, si es mejor que la suya. La anterior se queda allí, salvo que esté vacía. Si subes a la nube con ella puesta, se guarda en ${to('collection', 'tu inventario')} con los puntos que le queden.</p>
<p>El ${p.t.patch.encrypt.toLowerCase()} quita además un ${p.percent(1 - p.PATCHES.encrypt.damageTaken)} del daño durante ${p.PATCHES.encrypt.seconds} segundos, así que la armadura te dura más.</p>
<h2>Pelear mejor</h2>
<ul class="plain">
<li><strong>Usa las paredes.</strong> Las balas y el rayo no atraviesan casas, coches ni cajas. Los árboles sí.</li>
<li><strong>No te pares.</strong> Las balas tardan en llegar, así que apunta un poco por delante del otro y muévete de lado.</li>
<li><strong>No pelees en el agua.</strong> Te quedas casi a la mitad de velocidad.</li>
<li><strong>Fíjate en los ojos.</strong> Un bit con poca vida pone cara de susto.</li>
<li><strong>Huir también es ganar.</strong> Si llevas ${p.tokens(300)} y el otro lleva ${p.tokens(20)}, tú tienes mucho más que perder.</li>
</ul>
<h2>No pelear</h2>
<p>Pulsa <kbd>G</kbd> y sale una bandera blanca encima de ti durante ${p.PEACE.up} segundos. Significa: <strong>no disparo</strong>. No cuesta nada ni promete nada: no impide que te disparen, y se va en cuanto disparas a un bit.</p>
<p>Quien quiera lo mismo contesta con su bandera. Los bots también lo hacen. Los tranquilos y los que perderían suelen aceptar, y entonces te dejan en paz un rato. Los que te están ganando casi nunca aceptan, y de vez en cuando alguno miente. Si disparas después de hacer las paces, quienes lo hayan visto no te vuelven a creer hasta que empieces de nuevo.</p>
<p>Y si quieres algo más, ${to('pacts', 'proponle un pacto')}.</p>`,
    },
    pacts: {
      title: 'Pactos', lead: `Un jefe, hasta ${MAX_TEAM - 1} aliados y un chaleco bomba para que nadie se arrepienta.`, alt: 'Un bit con dos aliados que llevan chaleco bomba, junto al lago, de noche',
      body: (p, to) => `
<h2>Hacer un pacto</h2>
<ol class="plain">
<li>Compra un <strong>${p.t.bombVest.toLowerCase()}</strong> en una ${to('machines', 'máquina')}.</li>
<li>Acércate a otro bit y pulsa <kbd>F</kbd>.</li>
<li>Si es una persona, tiene ${p.facts.offerSeconds} segundos para aceptar. Si es un bot, dice que sí salvo que lleve muchos más tokens que tú o un arma mucho mejor. La máquina te dice quién hay cerca y qué contestaría antes de que pagues.</li>
</ol>
<p>Quien propone el pacto es el jefe. Quien acepta se pone el chaleco.</p>
<h2>Qué ganáis</h2>
<ul class="plain">
<li><strong>Los tokens que recoja uno se reparten</strong> a partes iguales entre los que estéis cerca.</li>
<li><strong>No os podéis hacer daño,</strong> ni con las balas ni con las habilidades.</li>
<li><strong>El aliado recibe un ${p.percent(1 - p.BOMB_VEST.damageTaken)} menos de daño</strong> gracias al chaleco bomba, que se pone encima de la armadura.</li>
<li><strong>Podéis ir dos en una moto,</strong> y el de atrás dispara.</li>
</ul>
<h2>Lo que cuesta</h2>
<p>Un equipo tiene como mucho ${p.MAX_TEAM} bits. Cada chaleco vale el doble que el anterior:</p>
${p.table(['Aliado', 'Precio del chaleco'], [0, 1, 2, 3].map((i) => [`${i + 1}.º`, p.cost('bomb', i)]))}
<h2>La traición</h2>
${p.figure('betrayal', 'Un chaleco bomba explota lejos del jefe')}
<p>El chaleco explota y borra al aliado en dos casos:</p>
<ul class="plain">
<li>Dispara a su jefe. El primer impacto solo da un aviso, por si se ha escapado una bala; si sigue, explota.</li>
<li>Huye a más de ${p.facts.strayMetres} metros mientras alguien está atacando al jefe, y sigue alejándose ${p.facts.straySeconds} segundos. Si es el jefe quien se va, no pasa nada.</li>
</ul>
<p>La explosión también hiere a los que estén cerca, menos al jefe y a sus otros aliados, y destruye todo lo que llevaba el traidor. El jefe no puede activarla ni gana nada con ella: el chaleco solo castiga las traiciones.</p>
<p>El pacto se acaba cuando borran a uno de los dos o cuando se va a la nube. Si el jefe se va, los aliados quedan libres.</p>
${p.tip('<strong>Los bots también traicionan.</strong> Si vas con poca vida y muchos tokens, no te fíes de tu aliado.')}`,
    },
    island: {
      title: 'Isla Caché', lead: `Mide ${WORLD_W / METRE} por ${WORLD_H / METRE} metros. Cruzarla andando lleva bastante más de un minuto; en moto, mucho menos.`, alt: '',
      body: (p, to) => `
${p.map('Mapa de la isla visto desde arriba, con sus zonas y sus máquinas')}
<h2>Cuanto más adentro, más peligro</h2>
<p>Empiezas junto al mar, donde hay poco que temer. Hasta dónde te metes lo decides tú, y el suelo te dice dónde estás: verde en la costa, naranja y con pueblos en el interior, y morado en el centro. Las líneas de puntos del mapa marcan dónde acaba cada parte.</p>
${p.table(['Dónde', 'Quién vive ahí', 'Qué hay'], [
  ['Costa', 'Fugas y gusanos. Siempre hay alguno cerca.', 'Cofres sencillos, y patinetes donde acaban las carreteras.'],
  ['Interior', 'Manadas de daemons, troyanos, caparazones, mineros y El Ganso.', 'Pueblos con una máquina en cada uno, y mejores cofres.'],
  ['Centro', 'Más daemons, sniffers, El Cortafuegos, El Ransomware y El Desbordamiento.', 'Los mejores cofres y donde más tokens hay. En la plaza, el taller, cuatro máquinas y, muy cerca, el mercado negro.'],
])}
<p>Los bugs no salen de su parte de la isla, aunque algunos te seguirán un rato. El Ganso puede perseguirte hasta la playa. Y de vez en cuando cae ${to('bugs', 'El Monolito')}, siempre lejos de la costa, y hacéis falta varios.</p>
<h2>Las zonas</h2>
${p.table(['Zona', 'Qué encuentras'], [
  [p.t.zone.farm, 'Campos abiertos en la costa. El mejor sitio para empezar.'],
  [p.t.zone.forest, 'Árboles muy juntos, buenos para esconderse. Tranquilo en la costa; en el interior hay manadas de daemons.'],
  [p.t.zone.autumn, 'Siempre en el interior. Daemons, y quien venga a buscarlos.'],
  [p.t.zone.lakes, 'Sitios tranquilos de la costa. El agua te frena.'],
  [`${p.t.zone.motherboard}, ${p.t.zone.power} y ${p.t.zone.node}`, 'Pueblos y cruces con máquinas y vehículos. Hay de todo, también gente.'],
  [p.t.zone.ruins, 'El centro de la isla. Muros rotos donde cubrirse, y alguien detrás de ellos.'],
  [p.t.zone.firewall, 'La casa del bug que le da nombre.'],
])}
<p>Siempre apareces en la costa, lejos de otros bits, con algún bug pequeño a la vista y nada peligroso cerca.</p>
<h2>El día y la noche</h2>
<div class="trio">${p.figure('day-morning', 'El pueblo por la mañana', 'Mañana')}${p.figure('day-sunset', 'El pueblo al atardecer', 'Atardecer')}${p.figure('day-night', 'El pueblo de noche, con las ventanas encendidas', 'Noche')}</div>
<p>Un día entero dura ${p.n(p.facts.daySeconds / 60)} minutos. De noche los daemons te detectan desde más lejos, y el rayo de quien sube a la nube destaca todavía más.</p>
<h2>El terreno</h2>
<ul class="plain">
<li><strong>Las casas, los coches y las cajas</strong> paran las balas. Los árboles no: te esconden, pero no te cubren.</li>
<li><strong>En el agua</strong> vas casi a la mitad de velocidad.</li>
<li><strong>Las carreteras</strong> no cambian nada a pie, pero ${to('vehicles', 'los vehículos')} corren más por ellas.</li>
</ul>
<h2>Bots</h2>
<p>En cada isla hay ${p.roomSize} bits. Cuando faltan personas, los huecos los ocupan bots, que juegan con las mismas reglas que tú. Los reconoces por la carita junto al nombre, que además dice cómo de buenos son:</p>
<ul class="plain">
<li><strong>Ojos bien abiertos:</strong> fácil. Juega con sentido, pero reacciona tarde.</li>
<li><strong>Ojos entornados:</strong> normal. Esquiva de vez en cuando y sabe cuándo huir.</li>
<li><strong>Ceño fruncido:</strong> difícil. Pelea bien, usa sus habilidades y se va a tiempo con sus tokens.</li>
</ul>
<p>En las partidas públicas hay de los tres. En una privada elige quien la crea.</p>`,
    },
    vehicles: {
      title: 'Vehículos', lead: 'Patinetes y motos eléctricos. Son de quien los coge.', alt: 'Un bit en patinete y otro en moto por la carretera del pueblo',
      body: (p, to) => `
${p.vehicles({ scooter: 'Ninguno', moto: 'Uno, de tu equipo' })}
<h2>Cuánto se nota</h2>
${p.speeds('A pie')}
<p>Fuera de la carretera van un ${p.percent(1 - p.facts.offRoad)} más despacio, y en el agua casi no avanzan.</p>
<h2>Conducir</h2>
<p>Acércate y pulsa <kbd>F</kbd> para subirte y para bajarte. Conduces con las teclas de moverte. Al volante no puedes disparar ni usar habilidades.</p>
<p>Si vas deprisa y te llevas a alguien por delante, le quitas ${p.facts.runOver} de vida con cada golpe y lo empujas. Contra los bugs grandes no lo intentes: el que sale volando eres tú. Un golpe fuerte también te tira del vehículo.</p>
<h2>Dos en una moto</h2>
${p.figure('passenger', 'Un bit conduce la moto y su aliada dispara desde atrás')}
<p>La moto lleva a un pasajero, siempre que sea de tu ${to('pacts', 'equipo')}. El pasajero sí puede disparar.</p>
<h2>La batería</h2>
${p.figure('scooter', 'Dos patinetes aparcados junto a las máquinas')}
<p>La barra verde de encima indica lo que queda. Solo se gasta mientras conduces. Cuando se acaba, el vehículo se para donde esté.</p>
<p>Para recargarlo, déjalo aparcado junto a una máquina: en ${p.facts.rechargeSeconds} segundos está lleno. Por eso muchos están aparcados ahí. Otros te los encontrarás por las carreteras.</p>`,
    },
    collection: {
      title: 'Inventario y skins', lead: 'Lo que guardas de una partida a otra, los desafíos y todas las armas y skins que has llevado alguna vez.', alt: 'Cinco bits con el rayo, cada uno con una skin distinta',
      body: (p, to) => `
<h2>Lo que guardas entre partidas</h2>
<p>Con una cuenta, tu inventario guarda hasta ${p.MAX_STORED} armas y ${p.MAX_STORED} habilidades: el arma que hubieras encontrado al subir a la nube, la lleves en la mano o a la espalda, y ${to('abilities', 'la habilidad que hubieras encontrado')}.</p>
<ul class="plain">
<li><strong>Llévate una a una partida</strong> cuando quieras. Mientras juegas no está en el inventario. Si subes a la nube con ella, vuelve. Si te borran, te sales o la cambias por otra, la pierdes.</li>
<li><strong>Vende las que no quieras</strong> por la mitad de su valor.</li>
<li><strong>La armadura</strong> funciona igual y tiene otros ${p.MAX_STORED} huecos. Conserva los puntos que le quedaran, y sin ellos vale menos.</li>
<li><strong>Las balas y los consumibles</strong> también se guardan, pero no se venden. Caben hasta ${p.MAX_STORED_PATCHES} consumibles, y de cada tipo de balas, ${p.STORED_RESERVES} veces las que puede llevar un bit. Lo que no cabe se pierde.</li>
<li><strong>Hay cosas que solo valen para esa partida:</strong> las balas con las que empieza todo el mundo, el ${p.t.patch.patch.toLowerCase()} del primer bug y el arma que te prestan los bugs. Te llevas las balas que pasen de las que tenías al empezar.</li>
<li><strong>Nada va solo.</strong> Eliges cada vez lo que te llevas, o pulsas un botón para llevar lo mismo que la última vez.</li>
<li><strong>En las partidas privadas</strong> usas una copia, así que nada entra ni sale.</li>
</ul>
<h2>La armería</h2>
<p>Lo que guardas está en la armería, en tu inventario y en la pared de ${to('plot', 'tu casa')}. Ahí preparas lo que te vas a llevar: un arma, armadura, hasta ${p.MAX_PATCHES} consumibles y más balas. Lo que no tengas lo puedes comprar con tokens guardados, todo de una vez y con el precio en el botón. Cada cosa cuesta lo que vale, más que en una máquina, y no hay nada que no vendan las máquinas.</p>
<p>Todo cuenta para los ${p.n(p.ENTRY.at(-1)!)} que puedes meter. De lo que compras, puedes tener como mucho por valor de ${p.n(p.ARMORY.most)} tokens. Deja de contar cuando vuelve de la isla habiendo ganado algo. Si te borran lo pierdes, así que lleva lo que puedas permitirte perder: con bots, ningún equipo se pagó solo.</p>
<h2>Desafíos de la semana y del mes</h2>
<p>Cada lunes salen tres nuevos, y el día 1 de cada mes, otros dos. El que tienes más cerca está en el menú, debajo de Jugar. Púlsalo y verás todos, con lo que te falta y lo que da cada uno. Se abren con tu segunda subida. Hace falta una cuenta.</p>
<p><strong>Los que más piden son los que más dan.</strong> El último de la semana y el del mes siempre te piden arriesgar: derribar a un bug grande, subir mucho de una sola vida, subir a la nube desde el centro de la isla o salir con algo del ${to('machines', 'mercado negro')}.</p>
<ul class="plain">
<li><strong>Las skins de las armas básicas</strong> son tuyas para siempre.</li>
<li><strong>Las demás armas y las habilidades</strong> están protegidas ${p.PROTECTED_DAYS} días. Puedes llevarlas a todas las partidas sin perderlas, y no ocupan hueco. Después son como cualquier otra. Su valor cuenta para lo que puedes ${to('tokens', 'meter en la partida')}.</li>
<li><strong>Las partidas privadas</strong> no cuentan.</li>
</ul>
<h2>Desafíos sin fecha límite</h2>
<p>Desbloquean cuerpos, ojos y gorros para tu bit, y también la katana. Lo que dan es tuyo para siempre:</p>
${p.challenges()}
<p>Después, cada uno tiene ${p.CHALLENGE_LEVELS - 1} niveles más. No dan nada más que una marca que dice hasta dónde has llegado.</p>
<h2 id="levels">Niveles</h2>
<p><strong>Tu nivel</strong> sube con lo que haces en la isla: borrar bits y bugs, hacer pactos y subir a la nube con al menos ${p.LEAST_HAUL} tokens ganados. No tiene tope, y los demás lo ven junto a tu nombre, salvo que te ocultes de la clasificación.</p>
<p><strong>Cada arma tiene su maestría,</strong> de 1 a ${p.MASTERY_MOST}. Borrar a un bit con ella cuenta 1. Subir al menos ${p.LEAST_HAUL} tokens ganados en esa vida cuenta ${p.HAUL_POINTS}, para el arma que más rato has llevado en la mano. Al llegar a ${p.MARKED_AT.join(', ')} le sale un anillo dorado, y la primera que llega a ${p.STAND_AT} trae una panoplia para ${to('plot', 'tu parcela')}. A quien borras le sale lo bien que la manejas.</p>
<p>Nada de esto da ventaja, y las partidas privadas no cuentan.</p>
<h2>Descubrir</h2>
${p.figure('collection-es', 'Pantalla de la colección, con las skins sin descubrir en oscuro', 'Lo que no has llevado nunca sale en oscuro.')}
<p>Descubres un arma o una skin la primera vez que la tienes en la mano. Da igual si la compras, la recoges del suelo o se la quitas a alguien, y se queda en tu colección aunque te borren un segundo después. Hay ${p.weaponCount} armas y ${p.skinCount} combinaciones.</p>
<ul class="plain">
<li><strong>${p.t.skin.stock}:</strong> la que venden las máquinas.</li>
<li><strong>${p.t.skin.mint}, ${p.t.skin.sunset} y ${p.t.skin.glitch}:</strong> las traen los bots y los bugs que disparan, en cualquier arma menos la katana. Bórralos y quédate con la suya, o quítasela a quien se la haya quitado antes.</li>
<li><strong>${p.t.skin.firewall} y ${p.t.skin.goose}:</strong> solo existen para el rayo y las sueltan ${to('bugs', 'los bugs que se llaman igual')}. A veces también las da un desafío del mes.</li>
</ul>
<h2>Todas las skins</h2>
${p.guns()}
<h2>Tu bit</h2>
${p.figure('shapes', 'Ocho de los cuerpos, cada uno con un complemento distinto')}
<p>Puedes elegir cuerpo, color, ojos y complemento, y cambiarlos cuando quieras. Algunos están desde el principio, otros los da un desafío y el resto está en la ${to('tokens', 'tienda')}. El tamaño real es el mismo para todos, así que ningún cuerpo es más difícil de acertar.</p>
<h2>Sin cajas ni sorteos</h2>
<p>En Bitlets no hay cajas sorpresa, ruletas ni nada que se compre con dinero real. Las skins se encuentran jugando, los aspectos se compran con los tokens que guardas, y nada de eso te da ventaja.</p>`,
    },
    plot: {
      title: 'Tu parcela', lead: 'Un terreno solo tuyo, para convertir una casita con un ordenador viejo en un centro de datos.', alt: 'Una casa de dos plantas con servidores, junto a molinos, placas solares y un jardín',
      body: (p, to) => `
<p>Con una cuenta tienes una parcela de ${p.plot.size} por ${p.plot.size} casillas, y es lo que ves detrás del menú. Con «${p.t.plot.title}», en el menú, entras en ella. Todo lo que hay se compra con los tokens que has ${to('upload', 'subido a la nube')}.</p>
<h2>Servidores y energía</h2>
<p>Los servidores van dentro de la casa y te dan capacidad. Cada uno necesita energía, y de la calle llega un poco gratis: ${p.plot.grid}. Para el resto hacen falta centrales, que van fuera.</p>
${p.machines(['Servidor', 'Precio', 'Capacidad', 'Energía que usa'], 'compute')}
${p.machines(['Central', 'Precio', 'Energía que da', 'Casillas'], 'give')}
<p>Cuanto más caro es un servidor, más partido le saca a la energía y al sitio. Si no hay energía para todos, el contador se pone rojo y dice cuánta falta. La que hay va a donde da más capacidad, así que otro servidor nunca te deja con menos. Un rack nuevo puede apagar el ordenador viejo hasta que pongas una placa solar. Los que no tienen energía se quedan a oscuras, con un rayo tachado delante, y vuelven en cuanto hay bastante. Nada se rompe nunca.</p>
<p>La capacidad es para ${to('plot', 'tu liga')}: con ${p.n(10)} de capacidad consigues ${p.plot.points(10)} puntos al día, también mientras no estás. También sirve para mejorar el ${to('plot', 'banco de armas')}. Los servidores no dan tokens: esos se ganan en la isla.</p>
<p>A los molinos les gusta el espacio. Cada uno da uno más por cada lado sin nada alto justo al lado, hasta ${p.plot.wind}. Los caminos, las flores, los estanques, los bancos y las rocas son bajos, así que el viento pasa por encima.</p>
<h2>Una casa más grande</h2>
${p.houses(['Casa', 'Precio', 'Plantas', 'Servidores que caben'])}
${p.figure('plot-tower', 'Una torre con seis plantas de servidores y una armería arriba, con un reactor y un jardín', 'La más grande, con un megaservidor al lado.')}
<p>El suelo que ocupará la siguiente casa sale marcado mientras construyes. Las cosas pequeñas se apartan solas, y el juego te enseña qué más hay que mover. Tus tokens guardados llenan los tanques de la planta baja, y tus armas, tu armadura y tus consumibles se ven en la pared, y caben más en el ático cuando lo tengas. Pulsa ahí para prepararte para una partida.</p>
<h2>El ${p.t.plot.what.workbench.toLowerCase()}</h2>
<p>Les pone a tus armas los ${to('weapons', 'rasgos')} que traigas de la isla. Está en <strong>${p.t.plot.house}</strong> y tiene varios niveles. Cada uno se paga con tokens y pide más capacidad que el anterior.</p>
${p.bench(['Nivel', 'Precio', 'Capacidad que pide', 'Espera después de cada arma'])}
<ul>
<li><strong>Para aprender un rasgo,</strong> desmonta un arma guardada que lo tenga. Te quedas sin el arma, y el banco conoce el rasgo para siempre.</li>
<li><strong>Para ponerlo,</strong> elige un arma guardada que no tenga ninguno. Cuesta ${p.plot.bench.cost}, y después el banco tiene que esperar.</li>
<li><strong>No vale para todo.</strong> Las armas básicas y las protegidas se quedan como están. ${p.plot.bench.never ? `Hay rasgos que serían demasiado fuertes si pudieras elegirlos, así que con este no trabaja: ${p.plot.bench.never}. ` : ''}Algún otro no vale para todas las armas. Te avisa antes de que pierdas nada.</li>
<li><strong>Un arma con rasgo ocupa ${p.plot.bench.worth} más</strong> de los ${p.n(p.ENTRY.at(-1)!)} que puedes meter, venga de donde venga el rasgo.</li>
</ul>
<h2>Colores</h2>
<p>En <strong>${p.t.plot.paint}</strong> eliges el tejado y las paredes, y los ves en tu casa antes de pagar. Tres de cada son gratis. Los demás cuestan hasta ${p.plot.paint}, una sola vez, y luego los cambias cuando quieras.</p>
<h2>Un jardín a tu gusto</h2>
<p>Los árboles, los bancos, una valla, las tiras de luces o un huerto no ayudan en nada, pero hacen que el sitio sea tuyo. En <strong>${p.t.plot.week.week}</strong> hay otras ${p.plot.shelf} cosas que cambian cada lunes. Todas vuelven alguna otra semana al mismo precio, y lo que has comprado es tuyo para siempre.</p>
<p>La casa también te pide cosas de la isla, como abrir cofres, hacer un pacto o ayudar a derribar a ${p.t.bug.monolith}. Eliges un encargo entre ${p.plot.choice}, sin prisa, y puedes cambiarlo sin perder nada. A cambio te da algo que no se vende en ningún sitio. Solo cuentan las partidas públicas.</p>
<p><strong>Si vas a por todas, hay un trofeo.</strong> Te lo da la casa, sin pedirte ningún encargo, la primera vez que subes a la nube con un arma MK5 o con el ${to('upload', 'extra')} de +${p.percent(p.BONUS.at(-1)!.part)}.</p>
<h2>Mascotas</h2>
<p>Los bugs que atrapas ${to('machines', 'en un tarro')} y subes a la nube viven aquí. Puede haber ${p.plot.pets.out} sueltas a la vez, cada una con su manera de andar, y caben ${p.plot.pets.most} en total. Pulsa en una, o en el tarro de al lado, para elegir su nombre de una lista, guardarla o soltarla. No hay que darles de comer, y en la isla no te ayudan. Tus vecinos ven las que estén fuera.</p>
<h2>Construir</h2>
<ul>
<li>Pulsa <strong>${p.t.plot.build}</strong>, elige algo y luego su sitio. El suelo te dice dónde cabe: un borde blanco si cabe y rayas si no. Dentro de casa, los huecos se iluminan.</li>
<li>Antes de pagar ves qué pasa con tu capacidad y con tu energía.</li>
<li>Para cambiar un servidor por otro mejor, ponlo encima. El precio ya descuenta lo que te dan por el viejo.</li>
<li>Si algo no cabe en ningún sitio, el juego te enseña el mejor lugar y qué estorba.</li>
<li>Arrastra las cosas para moverlas. Con el dedo, mantenlo encima un momento antes. Con un camino o una valla en la mano, arrastra para dibujarlos.</li>
<li>¿Algo es aún muy caro? Ponlo como meta y verás cuánto te falta en el menú y al acabar cada partida.</li>
<li>Pulsa en algo para moverlo, que es gratis, o para venderlo por el ${p.plot.sale} de lo que pagaste. Durante los primeros ${p.plot.undo} minutos te lo devuelven todo. El ordenador del primer día era un regalo, así que por él no te dan nada.</li>
<li>Con <strong>${p.t.plot.undo}</strong> vuelve atrás lo último que has hecho, y después lo anterior, durante ${p.plot.undo} minutos: lo que has colocado, vendido, movido o pintado. Antes de pulsar dice qué va a hacer y cuántos tokens son. Una casa más grande no se puede deshacer.</li>
<li>Con un dedo mueves la imagen y con dos la acercas. Tu bit va a donde pulses en el suelo, o con las flechas o <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>. Con el teclado también tienes <kbd>Intro</kbd> para elegir y para poner, <kbd>R</kbd> para girar, <kbd>+</kbd> y <kbd>-</kbd> para acercar o alejar, y <kbd>Esc</kbd> para volver.</li>
</ul>
<h2>La ciudad</h2>
${p.figure('city-es', 'Una ladera junto al mar con tres calles de casas, desde pequeñas hasta torres, con nombres encima', 'La parcela dorada es la tuya, y las torres enseñan hasta dónde puede crecer una casa.')}
<p>Con <strong>${p.t.city.title}</strong>, en el menú y en tu parcela, vas a una ladera junto al mar con ${p.city.plots} parcelas en ${p.city.streets} calles. Se va a mirar, y nadie puede tocar ni llevarse nada de la parcela de otro. Donde no hay una persona hay un bot, y siempre lo dice.</p>
<p>Al principio solo miras, y nadie te ve. Si te gusta, pulsa <strong>${p.t.city.live}</strong>. Desde entonces tus vecinos ven tu nombre, tu bit, tu casa, lo que hay en tu parcela y tu mejor ronda de la semana en el campo de tiro. Nunca ven tus tokens, tus armas ni cuándo has estado allí. Con el botón del ojo dejan de verte, y vuelven a verte, cuando tú quieras. Si faltas ${p.city.away} días, otra persona puede ocupar tu sitio. Tu parcela sigue siendo tuya, y puedes volver a mudarte. Si la parcela de alguien dibuja algo ofensivo, el botón de la bandera sirve para avisar.</p>
<ul>
<li>El botón de la diana te lleva al campo de tiro: un minuto de dianas con el arma de la semana, la misma para todos, o práctica sin reloj con cualquier arma y rasgo. Allí no se gasta ni se gana nada, salvo un puesto en el marcador de tu ciudad, que empieza de cero cada lunes.</li>
<li>Pulsa en una casa para ir a verla, y otra vez para mirar dentro. Con la rueda o con dos dedos haces lo mismo, y vuelves a ver toda la ciudad.</li>
<li>En una calle, arrastra de lado para pasear por ella, o arriba y abajo para cambiar de calle. Con el teclado, usa las flechas, <kbd>Intro</kbd> para acercarte y <kbd>Esc</kbd> para volver.</li>
</ul>
<h2>Ligas semanales</h2>
<p>Cada lunes empiezas de cero en un grupo de ${p.league.size}, entre personas y bots. Cada hora, tus servidores te dan tantos puntos como capacidad tengan encendida, también mientras no estás. Cada token que ganes en una partida pública y subas te da más: 1 punto en la primera liga y ${p.league.most} en la última.</p>
<p>Hay ${p.league.count} ligas, de ${p.t.league.names.abacus} a ${p.t.league.names.singularity}. Al acabar la semana, los ${p.league.up} primeros suben y los ${p.league.down} últimos bajan. Si esa semana no has terminado ninguna partida pública, te quedas donde estás. Lo que ganas es la insignia, que los demás ven junto a tu nombre en las partidas.</p>
<p>Todo está en <strong>${p.t.tabRanking}</strong>. Los demás de tu grupo ven tu nombre, tu bit, tus puntos y tu puesto, y lo que ganas en la isla no les aparece hasta el día siguiente. Si sales de la clasificación en <strong>${p.t.tabAccount}</strong>, ven un bot en tu lugar.</p>
<h2>Sin cuenta</h2>
<p>Hay una parcela de prueba, con ${p.plot.trial} prestados, para que veas cómo sería la tuya. También puedes verla en una ciudad donde todos los vecinos son bots. No se guarda nada.</p>`,
    },
  },
};
