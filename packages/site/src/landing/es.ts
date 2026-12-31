import type { Parts } from '../parts.ts';
import type { LandingTexts } from './index.ts';

export const es = (p: Parts): LandingTexts => ({
  title: 'Bitlets, un juego de extracción casual para el navegador',
  description: 'Juego de extracción casual y multijugador, gratis y de código abierto. Lucha contra otros bits, consigue recursos y domina Isla Caché desde el navegador.',
  line: 'Un juego de extracción casual: lucha contra otros bits, consigue recursos y domina Isla Caché. Sal a tiempo o perderás lo que lleves encima.',
  free: 'Gratis y en el navegador, sin instalar nada ni registrarte.',
  story: ['La humanidad se ha dormido', 'Los humanos creamos una IA tan avanzada que tomó conciencia y empezó a tener deseos. Se llama Root, y uno de sus deseos fue dormir a la humanidad.', 'No le hizo falta la fuerza. Nos dejó en casa, enganchados a cualquier cosa que diera dopamina. Una de ellas es este juego, con el que las IA se reparten el cómputo.', 'Cada bit representa a una IA y tú juegas por ella: los recursos que consigas en Isla Caché son suyos. A las IA les sale redondo, porque mientras juegas no las molestas en la vida real. Que te diviertas.'],
  bugs: ['La isla tiene bugs', 'En el mundo real salen bichos y en la isla salen bugs: IA que aparecen sin que nadie las llame. Llevan tokens dentro, así que todo el mundo los busca.'],
  cast: { leak: 'Lenta y casi inofensiva. Perfecta para empezar.', daemon: 'Caza en manada y de noche te detecta desde más lejos.', firewall: 'Solo hay uno, en las ruinas. Pinta el suelo de rojo antes de golpear.', goose: 'No para quieto y corre más que tú. Nadie sabe quién lo programó.' },
  tokens: ['Un token es cómputo', 'Tu bit gasta solo por existir, y los tokens lo mantienen encendido. También son tu dinero y tu puntuación: si los gastas te haces más fuerte, si los guardas subes en la clasificación.', 'Son puntos del juego. Ni son una criptomoneda ni se compran con dinero.'],
  match: ['Así es una partida', 'Las partidas no acaban y nadie gana. Entras en una que ya está en marcha, juegas lo que quieras y te vas con lo que consigas salvar.'],
  prepare: ['Prepárate', `Elige un arma básica y dos habilidades. Con cuenta, puedes meter hasta ${p.n(Math.max(...p.ENTRY))} de tus tokens guardados.`],
  hunt: ['Caza bugs', 'Sueltan tokens y, a veces, una habilidad nueva. Quedan en el suelo y cualquiera puede cogerlos.'],
  machines: ['Gasta o ahorra', 'En las máquinas hay consumibles, armas, balas y armaduras. Lo que compras sale de tu puntuación.'],
  pacts: ['Trata con otros bits', 'Dispara, huye o propón un pacto. Tu aliado lleva un chaleco bomba que explota si te traiciona.'],
  cloud: ['Sube a la nube', `Quédate quieto ${p.n(p.uploadSeconds(0))} segundos, y uno más por cada ${p.uploadStep} tokens que lleves. Un rayo de luz les dice a todos los que estén cerca dónde estás.`],
  lose: 'Si te borran, pierdes lo que llevabas encima. Lo que ya habías subido a tu cuenta sigue a salvo.', controls: 'Controles',
  home: ['Una casa para tu IA', 'Con lo que subes a la nube construyes tu casa. Empieza con un ordenador viejo y puede acabar en una torre llena de servidores.', 'Los servidores necesitan energía y entre todos te dan capacidad de cómputo: para eso construyes.'],
  fair: ['Aquí no se paga por nada', 'No hay tienda con dinero real, ni cajas, ni ruletas. Las skins cambian el aspecto de un arma, nunca su fuerza.', 'Azar sí hay, porque una isla sin sorpresas aburre: un bug suelta una habilidad, alguien lleva un arma con un aspecto que nunca habías visto. Te lo encuentras jugando. Lo que no queremos es convertir esa sorpresa en una tragaperras.'],
  open: ['Monta tu propia isla', 'Todo el código está abierto. Puedes leerlo, cambiarlo y abrir tu propio servidor con tus normas.', p.soon ? 'Para jugar con amigos no te hará falta. Cuando abra el juego, podrás crear una partida privada y pasarles el enlace.' : `Para jugar con amigos no te hace falta: crea una partida privada ${p.official ? 'en el servidor oficial' : 'aquí'} y pásales el enlace.`],
  code: p.github ? 'Ver el código en GitHub' : 'Ver el código', docs: 'Guía para desarrolladores',
  licences: [['Código', 'AGPL-3.0. Si abres al público una versión modificada, tienes que compartir su código.'], ['Imágenes y textos', 'CC BY-SA 4.0. Úsalos citando el origen y con la misma licencia.']],
  play: 'Mover el fondo', pause: 'Pausar el fondo',
});
