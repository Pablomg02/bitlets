/**
 * The passwords attackers try first. Few of the famous ones reach ten characters: the long ones are a well-known word with something predictable around it
 * ("password123", "P@ssw0rd2024!"), or a walk over the keyboard. So this keeps the words and checks those patterns, which covers far more than a list
 * of the same size. It was written for Bitlets and copies no published list, so it has no license of its own.
 */
const WORDS = new Set(`
password passwords passwort passw pass passcode contrasena contraseña contrasenya clave micontraseña micontrasena motdepasse senha secret secreto letmein letmeinnow
admin administrator administrador root login guest user usuario username master welcome welcomeback bienvenido changeme changemenow change default temporal temporary test testing tester prueba demo
access system server computer ordenador internet samsung google facebook instagram twitter youtube whatsapp tiktok microsoft windows apple iphone android linux ubuntu oracle cisco amazon netflix spotify yahoo hotmail gmail
qwerty qwertyuiop qwert qwertz azerty asdf asdfgh asdfghjkl zxcvbn zxcvbnm abc abcd abcde abcdef abcdefg abcdefgh aaa xxx zzz
iloveyou iloveu ilovemyself ilovegod iloveme loveyou loveme lovely lover lovers love mylove amor amorcito amoremio miamor teamo teamomucho tequiero tequieromucho tkm teextraño corazon corazoncito cariño princesa princess prince principe preciosa bonita hermosa guapa guapo linda baby babygirl babyboy angel angels angelito angelica
sunshine rainbow flower flowers butterfly mariposa estrella estrellita star stars starlight moonlight moon luna sol sunflower summer winter spring autumn verano invierno primavera otoño snow snowflake snowball rain thunder lightning storm fire firefly phoenix
monkey dragon dragons tiger tigers lion lions eagle eagles falcon wolf wolves panther leopard jaguar cheetah bear bears shark dolphin dolphins turtle penguin panda koala rabbit bunny kitty kitten kittens cat cats dog dogs doggy puppy puppies horse horses pony chicken buttercup hellokitty spider scorpion snake cobra viper bulldog bulldogs gato gatito gatita perro perrito perrita tigre leon lobo caballo
football futbol soccer baseball basketball baloncesto hockey tennis tenis golf golfer rugby volleyball boxing karate skateboard snowboard surfing swimming running racing ferrari porsche lamborghini mercedes mustang corvette camaro bmw audi honda toyota yamaha kawasaki suzuki harley harleydavidson chevrolet chevy ducati
barcelona realmadrid madrid atletico atleticomadrid betis sevilla valencia athletic liverpool arsenal chelsea manchester manchesterunited manutd united juventus milan intermilan acmilan boca bocajuniors riverplate river america cruzazul chivas bayern dortmund lakers yankees cowboys steelers packers raiders patriots redskins broncos dodgers redsox celtics bulls chicago
messi ronaldo cristiano cristianoronaldo cr7 neymar beckham zidane iniesta casillas ramos jordan michaeljordan kobe kobebryant lebron
superman batman spiderman ironman wonderwoman superwoman hulk wolverine deadpool joker avengers marvel naruto sasuke goku vegeta dragonball onepiece pikachu pokemon charizard digimon starwars skywalker lukeskywalker darthvader yoda matrix terminator godzilla harrypotter hogwarts dumbledore gandalf frodo legolas hobbit startrek enterprise tinkerbell mickey mickeymouse minnie donald snoopy garfield scooby scoobydoo simpsons homer bart spongebob bobesponja
minecraft fortnite roblox callofduty warcraft worldofwarcraft starcraft diablo counterstrike halo zelda mario supermario luigi sonic nintendo playstation xbox gamer gaming gameboy videogame videojuego leagueoflegends valorant overwatch grandtheftauto gta assassin assassins amongus clashofclans clashroyale freefire
bitlets bitlet bits compute token tokens tokenes agent agente robot robots claude chatgpt openai artificial
michael michelle jennifer jessica ashley daniel daniela david andrew matthew joshua jonathan christopher christian christine christina nicholas nicole stephanie stephen steven thomas robert richard william charlie charles anthony alexander alexandra alexis alexandre alejandro alejandra andrea andres antonio amanda amber anna annie austin brandon brittany benjamin brian bradley carlos carolina caroline catherine chelsea claudia cristina cristian cameron courtney danielle dennis diana diego dominic dylan eduardo edward elizabeth emily emma eric fernando fernanda francisco francesco gabriel gabriela gabriella george gerardo giovanni gloria gregory guillermo hannah heather henry hector ignacio isabel isabella isabelle jackson jacob jaime james jasmine javier jeremy jesus joanna joaquin john johnny jordan jorge jose josemaria joseph juan juancarlos julia julian juliana julie justin karen karina katherine kathleen katie kevin kimberly laura lauren leonardo linda lorena louis lucas lucia luis madison manuel marcela marco marcos margaret margarita maria mariajose mariana marina mario martin martha martina mateo matias maxwell megan melanie melissa mercedes miguel miguelangel miranda monica morgan natalia natalie nathan nicolas oliver olivia oscar pablo pamela patricia patrick paula pedro peter philip rachel rafael raquel raul rebecca ricardo roberto rodrigo rosa ruben russell ryan samantha samuel sandra santiago sara sarah savannah scott sebastian sergio shannon sharon silvia sofia sophia sophie susana sydney tamara tatiana taylor teresa tiffany timothy tyler valentina valeria vanessa veronica victor victoria vincent virginia viviana walter wendy whitney xavier ximena yolanda zachary
mother mom mommy mama mami mamá mamapapa father daddy dad papa papi papá family familia mifamilia brother sister hermano hermana hijo hija friend friends friendship bestfriend amigo amigos amistad forever foreverlove together
jesuschrist jesucristo jesusislord god godisgood dios diosesamor diosmio diosteama jehova blessed blessing faith heaven church amen trustno trustnoone
chocolate cookie cookies cupcake candy caramelo banana orange naranja apple apples cherry strawberry fresa pineapple watermelon blueberry coffee cafe pizza cheese cheeseburger pepper peppermint vanilla cinnamon ginger honey sugar bacon burger tequila whiskey vodka heineken budweiser corona cerveza
red blue green yellow purple black white silver golden gold diamond diamonds crystal pearl rojo azul verde amarillo morado negro blanco plata oro diamante
music musica guitar guitarra guitarhero piano drummer metal metallica slipknot nirvana linkinpark greenday beatles thebeatles rockstar rocknroll rockyou rock hiphop eminem beyonce rihanna shakira madonna michaeljackson justinbieber bieber onedirection taylorswift blink ironmaiden acdc pinkfloyd ledzeppelin badbunny blackpink
america american argentina australia brasil brazil california canada chile colombia dallas denver ecuador england españa espana espanol español florida france galicia germany hawaii houston ireland italia jamaica japan london losangeles mexico newyork oakland paris peru phoenix portugal puertorico scotland spain sweden switzerland texas venezuela venice vegas lasvegas virginia washington
freedom liberty libertad peace peaceful paz victory justice hope esperanza happy happiness feliz felicidad smile smiley sonrisa lucky destiny dream dreams dreamer sueños paradise heaven magic magical mystery miracle passion beautiful beauty sexy sexygirl hottie cutie cutiepie sweet sweetheart sweetie sweetpea honeybee
hello hellohello helloworld hola holamundo holahola goodbye goodluck goodmorning whatever whatsup nothing something anything everything everyone nobody whocares idontknow noidea nose nomeacuerdo olvidado forgot forgotten remember
fuckyou fuckoff fuckthis fucker asshole bitch bullshit shithead puta putamadre hijodeputa mierda cabron pendejo joder caramba
killer hunter ninja samurai warrior guerrero soldier soldado pirate pirata knight wizard vampire zombie demon devil satan lucifer ghost shadow darkness dark legend monster beast slayer sniper gangster gangsta player playboy playgirl cowboy cowgirl trouble maverick ranger rangers viking spartan spartans gladiator hero superhero captain commander general major sergeant officer police doctor teacher student estudiante school escuela colegio college university universidad instituto boss
january february march april june july august september october november december enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre monday tuesday wednesday thursday friday saturday sunday lunes martes miercoles jueves viernes sabado domingo
one two three uno dos tres cuatro unodostres onetwothree number numero number1 money dinero millionaire millonario business success winner ganador champion champions campeon campeones trustme openup opensesame abretesesamo security seguridad private privado keyboard teclado monitor printer mouse
correcthorsebatterystaple thequickbrownfox loremipsum supercalifragilistic abracadabra
`.trim().split(/\s+/));

/** What fingers and memory run along, forwards or backwards. */
const TRACKS = [
  '01234567890', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjklñ', 'zxcvbnm', 'qwertzuiop', 'azertyuiop', '1q2w3e4r5t6y7u8i9o0p', 'q1w2e3r4t5y6u7i8o9p0', '1qaz2wsx3edc4rfv5tgb6yhn7ujm', 'qazwsxedcrfvtgbyhnujm', 'zaq12wsxcde34rfvbgt56yhnmju7',
  '1a2b3c4d5e6f7g8h9i0j', 'a1b2c3d4e5f6g7h8i9j0', '147258369', '159753', '789456123', '!@#$%^&*()',
].flatMap((t) => [t, [...t].reverse().join('')]);

/** Made of nothing but pieces of those tracks, such as "qwerty123456" or "abc987654". */
function walks(s: string): boolean {
  for (let i = 0; i < s.length; ) {
    let n = 3; if (!TRACKS.some((t) => t.includes(s.slice(i, i + n)) && s.length - i >= n)) return false;
    while (i + n < s.length && TRACKS.some((t) => t.includes(s.slice(i, i + n + 1)))) n++;
    i += n;
  }
  return s.length > 0;
}
/** The same few characters over and over: "1111111111", "abcabcabca". */
const repeats = (s: string) => [1, 2, 3, 4, 5].some((every) => s.length >= every * 2 && [...s].every((c, i, all) => i < every || c === all[i - every]));
const LEET: Record<string, string> = { '@': 'a', '4': 'a', '3': 'e', '0': 'o', '5': 's', $: 's', '7': 't', '!': 'i', '1': 'i' };
const isWord = (s: string) => {
  const spell = (one: string) => s.replace(/[@4305$7!1]/g, (c) => (c === '1' ? one : LEET[c]!));
  return [s, spell('i'), spell('l')].some((w) => WORDS.has(w) || (w.length % 2 === 0 && w.slice(0, w.length / 2) === w.slice(w.length / 2) && WORDS.has(w.slice(w.length / 2))));
};

const LETTER = /\p{L}/u, DIGIT = /\d/;
/**
 * The digits before a word, the word up to its last letter, and the digits after it, or null if there is more than one number there. A plain scan and not a
 * pattern: this runs on the thread of the matches with text from anyone, and a pattern that hesitates over where a word ends can take seconds.
 */
function parts(s: string): [before: string, word: string, after: string] | null {
  const all = [...s]; let start = 0, end = all.length;
  while (start < end && DIGIT.test(all[start]!)) start++;
  while (end > start && !LETTER.test(all[end - 1]!)) end--;
  const numbers = all.slice(end).join('').match(/\d+/g) ?? [];
  return start === end || numbers.length > 1 ? null : [all.slice(0, start).join(''), all.slice(start, end).join(''), numbers[0] ?? ''];
}

/** Every step looks at each character a fixed number of times. Keep it that way, and call it only with a limited length. */
export function isCommon(password: string): boolean {
  const s = password.normalize('NFKC').toLowerCase(); if (repeats(s)) return true;
  // Spaces, dots and dashes between the parts fool nobody.
  const plain = s.replace(/[\s._-]+/g, ''); if (!plain || walks(plain) || repeats(plain) || isWord(plain)) return true;
  // A few digits before the word, and digits and symbols after it. A long number is fine unless it is predictable as well.
  const found = parts(plain); if (!found) return false;
  const [before, word, digits] = found, easy = (n: string) => n.length <= 4 || walks(n) || repeats(n);
  // Three letters or fewer add little to a predictable number: "123456789a".
  return easy(before) && easy(digits) && (isWord(word) || (word.length <= 3 && Math.max(before.length, digits.length) > 4));
}
