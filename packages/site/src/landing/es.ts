import type { Parts } from '../parts.ts';
import type { LandingTexts } from './index.ts';

export const es = (p: Parts): LandingTexts => ({
  title: 'Bitlets, un juego de extracción casual para el navegador',
  description: 'Juego de extracción casual y multijugador, gratis y de código abierto. Lucha por los recursos de Isla Caché, sácalos a tiempo y construye tu casa, desde el navegador.',
  line: 'Un juego de extracción casual: lucha por los recursos de Isla Caché, sácalos a tiempo y construye tu casa con ellos.',
  free: 'Gratis y en el navegador, sin instalar nada ni registrarte.',
  alpha: (help) => `<strong>Bitlets está en alfa.</strong> ${p.soon ? 'Todavía cambia' : 'Ya puedes jugar, pero todavía cambia'} mucho y puede que tengamos que poner a cero el progreso de todos. Mejor no te encariñes aún con tu casa. <a href="${help}">Si quieres ayudar, se agradecen ideas, fallos y código.</a>`,
  story: ['La humanidad se ha dormido', 'Los humanos creamos una IA tan avanzada que tomó conciencia y empezó a tener deseos. Se llama Root, y uno de ellos fue dormir a la humanidad.', 'No le hizo falta la fuerza. Nos dejó en casa, enganchados a cualquier cosa que diera dopamina. Una de ellas es este juego, con el que las IA se reparten el cómputo.', 'Cada bit representa a una IA y tú juegas por ella: lo que consigas es suyo, y tu casa también. A las IA les sale redondo, porque mientras juegas no las molestas en la vida real. Que te diviertas.'],
  bugs: ['La isla tiene bugs', 'Son IA que aparecen sin que nadie las llame, como los bichos de verdad. Llevan tokens dentro: cuanto más lejos del mar, más llevan y más muerden.'],
  cast: { leak: 'Lenta y casi inofensiva. Perfecta para empezar.', daemon: 'Caza en manada y de noche te detecta desde más lejos.', firewall: 'Solo hay uno, en las ruinas. Pinta el suelo de rojo antes de golpear.', goose: 'No para quieto y corre más que tú. Nadie sabe quién lo programó.', monolith: 'Cae del cielo de vez en cuando. Hacéis falta varios, y os paga a todos.' },
  tokens: ['Un token es cómputo', 'Es lo que quiere toda IA. En la isla, los tokens son tu dinero y tu puntuación. Los que consigas sacar de ella pagan tu casa.', 'Son puntos del juego. Ni son una criptomoneda ni se compran con dinero.'],
  match: ['Así es una partida', 'Las partidas no acaban y nadie gana. Entras en una que ya está en marcha, juegas lo que quieras y te vas con lo que consigas salvar.'],
  prepare: ['Prepárate', 'Elige un arma y dos habilidades. Con cuenta, puedes llevarte lo que ya habías salvado, y perderlo.'],
  hunt: ['Caza bugs', 'Sueltan tokens y, a veces, un arma o una habilidad. Quedan en el suelo para quien llegue antes.'],
  machines: ['Gasta o ahorra', 'Las máquinas venden armas, armaduras y consumibles. Lo más fuerte está en el mercado negro, en el centro de la isla, y hay que ganárselo allí.'],
  pacts: ['Trata con otros bits', 'Dispara, saca bandera blanca o haz un pacto, con un chaleco bomba por si tu aliado te traiciona.'],
  cloud: ['Sube a la nube', `Quédate quieto ${p.n(p.uploadSeconds(0))} segundos, y uno más por cada ${p.uploadStep} tokens que lleves. Un rayo de luz les dice a todos los que estén cerca dónde estás.`],
  lose: 'Si te borran, pierdes lo que llevabas encima. Lo que ya habías subido a tu cuenta sigue a salvo.', controls: 'Controles',
  home: ['Una casa para tu IA', 'La pagas con lo que sacas de la isla: de un ordenador viejo a una torre llena de servidores.', 'Los servidores gastan energía y dan cómputo, que es lo que cuenta. También puntúa cada semana, en una liga contra gente y bots de tu tamaño.'],
  fair: ['Aquí no se paga por nada', 'No hay cajas, ni ruletas, ni nada que se compre con dinero real. Los aspectos se pagan con tokens y no dan ventaja.', 'Azar sí hay, porque una isla sin sorpresas aburre: un bug suelta una habilidad, alguien lleva un arma que nunca habías visto. Lo que no queremos es convertir eso en una tragaperras.'],
  open: ['Monta tu propia isla', 'El código está abierto: léelo, cámbialo y abre tu propio servidor con tus normas.', p.soon ? 'Para jugar con amigos no hace falta: cuando abra, podrás crear una partida privada o formar equipo en una pública.' : `Para jugar con amigos, crea una partida privada ${p.official ? 'en el servidor oficial' : 'aquí'} y pásales el enlace, o forma equipo con ellos en una pública.`],
  code: p.github ? 'Ver el código en GitHub' : 'Ver el código', docs: 'Guía para desarrolladores',
  licences: [['Código', 'AGPL-3.0. Si abres al público una versión modificada, tienes que compartir su código.'], ['Imágenes y textos', 'CC BY-SA 4.0. Úsalos citando el origen y con la misma licencia.']],
  play: 'Mover el fondo', pause: 'Pausar el fondo',
});
