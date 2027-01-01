import { GITHUB, GITHUB_PAGES } from '../site.ts';
import { CLOUDFLARE, type Facts } from '../../../server/src/legal/index.ts';
import { PAGES, type PrivacyTexts } from './index.ts';

export const es: PrivacyTexts = {
  title: 'Privacidad', lead: 'Esta web es para leer. No te pide datos ni te sigue.', revised: 'Texto revisado el',
  body: (f, play, elsewhere) => { const onPages = f.hosting === PAGES; return `
<h2>Lo que aquí no hay</h2>
<ul class="plain">
<li><strong>Cookies${f.network ? ' nuestras' : ''}.</strong> La web no guarda en tu navegador nada para reconocerte.${f.network ? ` ${f.network} puede añadir cookies suyas para distinguir a las personas de los ataques${f.cloudflare ? ', como <code>__cf_bm</code>, que caduca a la media hora sin actividad' : ''}.` : ''} Por eso no hay aviso de cookies.</li>
<li><strong>Rastreadores.</strong> Tampoco anuncios ni contadores de visitas.</li>
<li><strong>Formularios ni cuentas.</strong> Las cuentas son del juego.</li>
<li><strong>Cosas de otras empresas.</strong> Los tipos de letra, las imágenes y los programas salen de este servidor. Al leer una página, tu navegador no pide nada a nadie más.</li>
</ul>
<h2>Tu dirección IP</h2>
${onPages ? `<p>Esta web la sirve GitHub, que necesita tu dirección para enviarte las páginas, como en cualquier web. Además, <a href="${GITHUB_PAGES}">la apunta por seguridad</a>, tengas o no una cuenta allí. Quien lleva la web no puede ver esos apuntes.</p>` : `<p>El servidor la necesita para enviarte las páginas, como en cualquier web. ${f.noLogs ? 'La usa en ese momento y no la apunta. Cuando algo falla, anota qué se pidió y qué pasó, sin tu dirección ni tu navegador.' : `También puede anotarla para encontrar fallos. ${f.logs ? `Lo anotado se guarda <strong>${f.logs}</strong>` : 'Quien lleva la web no ha dicho cuánto tiempo guarda lo anotado'}.`}</p>`}
${f.network && !onPages ? `<p>${network(f)}</p>
` : ''}<p>La ley europea lo permite por un interés legítimo: enseñarte lo que pides y mantener la web en marcha (artículo 6.1.f del RGPD).</p>
<h2>Quién responde de esta web</h2>
${f.operator && f.contact ? `<p><strong>${f.operator}</strong> lleva la web${onPages ? '' : ' y decide sobre estos datos'}. Escríbele a ${f.contact}.</p>`
    : `<p>${f.operator ? `<strong>${f.operator}</strong> lleva la web, pero no ha dicho cómo escribirle` : f.contact ? `Quien lleva la web no ha dicho cómo se llama. Su contacto es ${f.contact}` : 'Quien lleva la web no ha dicho cómo se llama ni cómo escribirle'}. La ley le pide las dos cosas.</p>`}
${onPages ? `<p>GitHub es de otra empresa, que decide qué apunta y durante cuánto tiempo. Puede guardarlo en Estados Unidos y en otros países de fuera del Espacio Económico Europeo. Lo explica en <a href="${GITHUB}">su declaración de privacidad</a>.</p>` : `<p>${f.country ? `El servidor está en ${f.country}${f.hosting ? `, en una máquina de ${f.hosting}` : ''}.${f.outside ? ' Ese país está fuera del Espacio Económico Europeo.' : ''}` : f.hosting ? `El servidor está en una máquina de ${f.hosting}. No ha dicho en qué país.` : 'No ha dicho en qué país está el servidor ni de quién es la máquina.'}${f.hosting ? ' Esa empresa trata los datos solo para que la máquina funcione.' : ''} Nadie más recibe los de tu visita, salvo que una ley obligue.</p>`}
<h2>Tus derechos</h2>
<p><strong>Puedes oponerte</strong> en cualquier momento a que se usen tus datos, por motivos de tu situación particular.</p>
${onPages ? `<p>También puedes preguntar qué datos tuyos hay, pedir una copia, corregirlos, borrarlos o limitar su uso. Quien lleva la web no guarda nada de tu visita. Lo que haya apuntado GitHub tienes que pedírselo a GitHub: su declaración dice cómo.</p>` : `<p>También puedes preguntar qué datos tuyos hay, pedir una copia, corregirlos, borrarlos o limitar su uso.${f.noLogs ? ` Como la web no apunta quién la visita, lo normal es que no haya nada${f.network ? `, salvo lo que tenga ${f.network}` : ''}.` : ''}</p>`}
<p>Es gratis y la respuesta tarda un mes como mucho. Si es complicado puede tardar dos más, y se te avisará dentro del primero. Tu mensaje se guarda tres años como mucho, para contestarte y porque la ley pide poder demostrarlo (artículo 6.1.c).${f.byEmail ? ' También pasa por el proveedor de correo de quien lleva la web.' : ''}</p>
<p>Si algo no te convence, puedes reclamar ante la autoridad de protección de datos de tu país. En España es la <a href="https://www.aepd.es">AEPD</a>. Aquí están <a href="https://www.edpb.europa.eu/about-edpb/our-members_en">las del resto de Europa</a>.</p>
<h2>Si sales de aquí</h2>
${!play ? `<p>El juego todavía no ha abierto. Cuando abra tendrá su propia página de privacidad, porque ese sí guarda datos, sobre todo si creas una cuenta.</p>` : `<p>El botón <strong>Jugar</strong> lleva al servidor del juego. Ese sí guarda datos, sobre todo si creas una cuenta, y los explica en <a href="${play}">su página de privacidad</a>.</p>`}
${elsewhere ? `<p>El código está en ${elsewhere}, que puede tener otras normas.</p>` : `<p>El código está en GitHub, que es de otra empresa y tiene <a href="${GITHUB}">sus propias normas</a>.</p>`}`; },
};
/** The company that the visits pass through before they get to the server. */
const network = (f: Facts) => `Antes de llegar, tu visita pasa por ${f.network}, que ve tu dirección y las páginas que pides. Trabaja para quien lleva la web: lleva las visitas al servidor y lo protege. ${f.cloudflare
  ? `Guarda tu dirección en sus registros un tiempo que no concreta. Puede tratar los datos en Estados Unidos y otros países de fuera del Espacio Económico Europeo, con las garantías de <a href="${CLOUDFLARE.contract}">su contrato</a>: el Marco de Privacidad de Datos y las cláusulas tipo europeas. Con el tráfico también hace estadísticas para proteger su red, y <a href="${CLOUDFLARE.policy}">de eso responde ella</a>.`
  : 'Quien lleva la web no ha dicho cuánto tiempo guarda esa empresa tu dirección, ni en qué países.'}`;
