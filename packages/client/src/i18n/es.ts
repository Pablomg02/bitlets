import type { Texts } from './en.ts';

export const es: Texts = {
  tagline: 'No hay cómputo para todos. Llévate el tuyo.',
  play: 'Jugar', connecting: 'Conectando…', reconnecting: 'Se ha cortado la conexión. Volviendo…',
  createRoom: 'Crear partida', joinRoom: 'Entrar en {code}', roomTitle: 'Partida privada', roomText: 'Manda este enlace a tus amigos. Lo que ganes o pierdas aquí no se guarda.', roomEnter: 'Entrar', copyLink: 'Copiar enlace', copied: 'Copiado',
  playersOnline: '{n} jugando ahora', nobodyOnline: 'Ahora no juega nadie, pero los bots nunca se van',
  guest: 'Invitado', name: 'Nombre', namePlaceholder: 'Tu nombre', saved: 'tokens guardados', rank: 'n.º {n} en este servidor',
  tabKit: 'Equipo', tabBit: 'Tu bit', tabCollection: 'Colección', tabRanking: 'Clasificación', tabOptions: 'Opciones', tabAccount: 'Cuenta',
  baseWeapon: 'Arma base, siempre tuya', twoAbilities: 'Dos habilidades', bring: 'Tokens que metes en la partida', bringHelp: 'Los gastas en una máquina una vez dentro. Puedes perderlos.', bringGuest: 'Los invitados entran sin nada. Con una cuenta puedes guardarlos.', bringNone: 'Ninguno',
  protectedDays: 'protegida, quedan {n} días', protectedDay: 'protegida, último día',
  shape: 'Cuerpo', color: 'Color', eyes: 'Ojos', hat: 'Skin', close: 'Cerrar', back: 'Volver',
  camera: 'Cámara', cameraLow: 'Baja', cameraTilted: 'Inclinada', quality: 'Calidad de imagen', qualities: { auto: 'Automática', high: 'Alta', medium: 'Media', low: 'Baja' }, sound: 'Sonido', music: 'Música', soundLow: 'Bajo', soundMedium: 'Medio', soundHigh: 'Alto', names: 'Nombres y vida', shake: 'Temblor de cámara', language: 'Idioma', on: 'Sí', off: 'No',
  privacy: 'Privacidad', source: 'Código fuente',

  signIn: 'Iniciar sesión', signUp: 'Crear cuenta', signOut: 'Cerrar sesión', password: 'Contraseña', passwordHelp: 'Al menos 8 caracteres', noEmail: 'No hace falta correo.', haveAccount: 'Ya tengo cuenta', noAccount: 'No tengo cuenta', forgot: 'He olvidado la contraseña',
  recoverTitle: 'Contraseña nueva', recoveryCode: 'Código de recuperación', newPassword: 'Contraseña nueva', recoverDo: 'Cambiar contraseña',
  recoveryTitle: 'Guarda este código', recoveryText: 'Es la única forma de volver a entrar si olvidas la contraseña. No podemos enseñártelo otra vez.', recoveryDone: 'Ya lo tengo',
  accountWhy: 'Guarda tus tokens, estadísticas y colección. Como invitado lo pierdes todo al salir.', removeAccount: 'Borrar cuenta', removeText: 'Tus tokens, estadísticas y colección se borran para siempre. Escribe tu contraseña para confirmarlo.', removed: 'Cuenta borrada',
  claimTitle: 'Quédate tus {n} tokens', since: 'Bit desde {date}',

  mostUsed: 'Arma más usada', none: 'Ninguna todavía', weaponsFound: 'Armas descubiertas', skinsFound: 'Skins descubiertas', kills: 'Borrados', deaths: 'Veces que te borran', bugsKilled: 'Bugs', played: 'Tiempo jugado', bestUpload: 'Mejor subida', uploads: 'Subidas', driven: 'Sobre ruedas', collectionGuest: 'Crea una cuenta y aquí se quedan todas las armas y skins que lleves alguna vez.',
  weaponStats: '{time} en la mano, borrados: {kills}', howStock: 'En las máquinas de Hardware', howFound: 'Descubres un arma la primera vez que la llevas. Las skins especiales las llevan otros bits.', howFirewall: 'La tiene El Cortafuegos', howGoose: 'La tiene El Ganso',
  rankingEmpty: 'Nadie ha guardado un token todavía. Puedes ser el primero.', rankingHelp: 'Tokens guardados en este servidor',
  idle: 'Mientras no estabas, existir te ha costado {n} tokens. Los primeros {safe} están siempre a salvo.',

  cancelUpload: 'Cancelar (T)', upload: 'Subir a la nube (T)', menuKey: 'Menú (Esc)', leaveTitle: '¿Salir de la partida?', leaveText: 'Pierdes lo que llevas encima: {n} tokens. Para conservarlos, súbelos antes a la nube.', leaveDo: 'Salir', stay: 'Seguir jugando',
  dismount: 'Bajarte', pactWith: 'Pactar con {name}', acceptPact: 'Unirte a {name}', closeShop: 'Cerrar', battery: '{vehicle}, batería', vest: 'chaleco', pacts: 'pacto ×{n}', emptySlot: 'Hueco vacío', usePatch: 'Usar {name}', passenger: '{vehicle}, de pasajero',
  moveKeys: 'Moverte', aimKeys: 'Apuntar y disparar', abilityKeys: 'Habilidades', useKey: 'Coger, montar, comprar, pactar', patchKeys: 'Usar parches', uploadKey: 'Subir a la nube lo que llevas', mouse: 'Ratón',

  deletedBy: 'Te ha borrado {name}', deletedByBug: { leak: 'Te ha borrado una fuga', daemon: 'Te ha borrado un daemon', firewall: 'Te ha borrado El Cortafuegos', goose: 'Te ha borrado El Ganso' }, deletedPlain: 'Te han borrado', deletedByVest: 'Tu chaleco ha explotado', lostVest: 'Has traicionado a tu jefe. La explosión ha destruido todo lo que llevabas.',
  lostNothing: 'Apenas llevabas tokens, así que poco has perdido.', lostSome: 'Llevabas {n} tokens. La mitad ha caído al suelo y la otra mitad ha desaparecido.', again: 'Reiniciar', toMenu: 'Ir al menú',
  uploadedTitle: 'A salvo en la nube', uploadedSold: 'Incluye {n} por tu arma.', uploadedSaved: 'Ya tienes {n} guardados.', uploadedGuest: 'Crea una cuenta en los próximos {n} minutos y son tuyos.', uploadedPrivate: 'Las partidas privadas son por diversión, así que no se guardan.', keepThem: 'Quedármelos',
  inThisMatch: 'En esta partida', newDiscoveries: 'Has descubierto', survived: 'Has aguantado',

  notice: {
    welcome: 'Caza bugs para juntar tus primeros tokens', took_weapon: 'Ahora llevas: {weapon}', took_ability: 'Nueva habilidad: {ability}', bought: 'Comprado: {item}', not_enough: 'No te llegan los tokens', patches_full: 'Ya llevas tres parches', vest_worn: 'Ya llevas chaleco', already_yours: 'Ya llevas una', team_full: 'Tu equipo está completo',
    pact_ready: 'Acércate a alguien y pulsa F para pactar', pact_asked: 'Esperando a que {name} conteste', pact_offer: '{name} te quiere en su equipo. Compartís tokens, pero el chaleco explota si le traicionas', pact_silence: '{name} no ha contestado', pact_yes: '{name} está en tu equipo', pact_no: '{name} no quiere: va mejor que tú', friendly_fire: 'Le estás dando a tu jefe. Si sigues, tu chaleco explota', betrayed: '{name} te ha traicionado y su chaleco ha explotado', you_deleted: 'Has borrado a {name}. Quédate su arma o su habilidad', big_bug: 'Has borrado a {bug}',
    upload_hit: 'Subida interrumpida', upload_moved: 'Te has movido: subida cancelada', battery_empty: 'Sin batería. Déjalo junto a una máquina y se recarga', discovered: 'Descubierta: {weapon}',
  },
  error: {
    version: 'Hay una versión nueva del juego. Recarga la página.', full: 'El servidor está lleno. Prueba dentro de un momento.', no_room: 'Esa partida ya no existe.', bad_join: 'El servidor no nos ha entendido. Recarga la página.', kicked: 'El servidor ha cerrado la conexión.', elsewhere: 'Estás jugando en otra pestaña.', offline: 'No se puede conectar con el servidor.',
    bad_name: 'Usa de 3 a 16 letras, números, - o _.', bad_password: 'Usa al menos 8 caracteres.', name_taken: 'Ese nombre ya está cogido.', wrong: 'El nombre y la contraseña o el código no coinciden.', slow_down: 'Demasiados intentos. Espera unos minutos.', signup_closed: 'Este servidor no admite cuentas nuevas.', rooms_closed: 'Este servidor no tiene partidas privadas.', rooms_full: 'Hay demasiadas partidas privadas abiertas. Prueba dentro de un minuto.', playing: 'Estás en una partida. Sal antes.', signed_out: 'Tu sesión ha caducado. Entra otra vez.',
  },
  noGraphics: 'Tu navegador no puede mostrar gráficos 3D', noGraphicsText: 'Prueba con otro navegador o activa la aceleración por hardware.',

  weapon: { knife: 'Cuchillo', pistol: 'Pistola', shotgun: 'Escopeta', rifle: 'Fusil rápido', raygun: 'Rayo' },
  weaponInfo: { knife: 'Pega fuerte, de cerca, y corres más', pistol: 'Cumple a cualquier distancia', shotgun: '{pellets} perdigones, de cerca', rifle: '{rate} balas por segundo, pesa', raygun: 'Atraviesa a todos' },
  skin: { stock: 'De serie', mint: 'Menta', sunset: 'Atardecer', glitch: 'Glitch', firewall: 'Cortafuegos', goose: 'Ganso' },
  ability: { dash: 'Dash', blink: 'Salto', shield: 'Escudo', pulse: 'Onda', hook: 'Gancho', cloak: 'Niebla' },
  abilityInfo: { dash: 'Un acelerón hacia donde andas', blink: 'Te teletransportas 5 metros', shield: 'Lo para todo un momento', pulse: 'Empuja a todos los de alrededor', hook: 'Trae a alguien hacia ti', cloak: 'Nadie te ve' },
  patch: { patch: 'Parche', overclock: 'Overclock', encrypt: 'Cifrado', reboot: 'Reinicio' },
  patchInfo: { patch: 'Recupera {heal} de vida', overclock: '{speed} % más rápido, {seconds} s', encrypt: '{less} % menos de daño, {seconds} s', reboot: 'Recarga tus habilidades' },
  vestName: { vest: 'Chaleco', bomb: 'Chaleco bomba' }, vestInfo: { vest: '{less} % menos de daño', bomb: 'Para proponer un pacto' },
  machine: { patches: 'Parches', hardware: 'Hardware' },
  vehicle: { scooter: 'Patinete', moto: 'Moto' },
  bug: { leak: 'una fuga', daemon: 'un daemon', firewall: 'El Cortafuegos', goose: 'El Ganso' },
  zone: { forest: 'Bosque Aleatorio', autumn: 'Árboles de Decisión', farm: 'Granja de Servidores', lakes: 'Lagos de Datos', ruins: 'Código Heredado', firewall: 'El Cortafuegos', node: 'Nodo', motherboard: 'Placa Base', power: 'Fuente de Alimentación', sea: 'El Mar' },
  shapes: { ball: 'Bola', cube: 'Cubo', toast: 'Tostada', ghost: 'Fantasma', star: 'Estrella', mushroom: 'Seta', pill: 'Pastilla', onigiri: 'Onigiri' },
  hats: { none: 'Nada', headband: 'Cinta', cowboy: 'Vaquero', pirate: 'Pirata', astronaut: 'Astronauta', duck: 'Pato', chef: 'Chef' },
  eyeKinds: { dots: 'Puntos', round: 'Redondos', visor: 'Visor' },
};
