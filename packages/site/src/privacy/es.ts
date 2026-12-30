import { GITHUB } from '../site.ts';
import type { PrivacyTexts } from './index.ts';

export const es: PrivacyTexts = {
  title: 'Privacidad', lead: 'Esta web es para leer. No te pide datos ni te sigue.', revised: 'Texto revisado el',
  body: (f, play, elsewhere) => `
<h2>Lo que aquí no hay</h2>
<ul class="plain">
<li><strong>Cookies.</strong> La web no guarda en tu navegador nada para reconocerte. Por eso no hay aviso de cookies.</li>
<li><strong>Rastreadores.</strong> Tampoco anuncios ni contadores de visitas.</li>
<li><strong>Formularios ni cuentas.</strong> Las cuentas son del juego.</li>
<li><strong>Cosas de otras empresas.</strong> Los tipos de letra, las imágenes y los programas salen de este servidor. Al leer una página, tu navegador no pide nada a nadie más.</li>
</ul>
<h2>Tu dirección IP</h2>
<p>El servidor la necesita para enviarte las páginas, como en cualquier web. ${f.noLogs ? 'La usa en ese momento y no la apunta. Cuando algo falla, anota qué se pidió y qué pasó, sin tu dirección ni tu navegador.' : `También puede anotarla para encontrar fallos. ${f.logs ? `Lo anotado se guarda <strong>${f.logs}</strong>` : 'Quien lleva la web no ha dicho cuánto tiempo guarda lo anotado'}.`}</p>
<p>La ley europea lo permite por un interés legítimo: enseñarte lo que pides y mantener la web en marcha (artículo 6.1.f del RGPD).</p>
<h2>Quién responde de esta web</h2>
${f.operator && f.contact ? `<p><strong>${f.operator}</strong> lleva la web y decide sobre estos datos. Escríbele a ${f.contact}.</p>`
    : `<p>${f.operator ? `<strong>${f.operator}</strong> lleva la web, pero no ha dicho cómo escribirle` : f.contact ? `Quien lleva la web no ha dicho cómo se llama. Su contacto es ${f.contact}` : 'Quien lleva la web no ha dicho cómo se llama ni cómo escribirle'}. La ley le pide las dos cosas.</p>`}
<p>${f.country ? `El servidor está en ${f.country}${f.hosting ? `, en una máquina de ${f.hosting}` : ''}.${f.outside ? ' Ese país está fuera del Espacio Económico Europeo.' : ''}` : f.hosting ? `El servidor está en una máquina de ${f.hosting}. No ha dicho en qué país.` : 'No ha dicho en qué país está el servidor ni de quién es la máquina.'}${f.hosting ? ' Esa empresa trata los datos solo para que la máquina funcione.' : ''} Nadie más recibe los de tu visita, salvo que una ley obligue.</p>
<h2>Tus derechos</h2>
<p><strong>Puedes oponerte</strong> en cualquier momento a que se usen tus datos, por motivos de tu situación particular.</p>
<p>También puedes preguntar qué datos tuyos hay, pedir una copia, corregirlos, borrarlos o limitar su uso.${f.noLogs ? ' Como la web no apunta quién la visita, lo normal es que no haya nada.' : ''}</p>
<p>Es gratis y la respuesta tarda un mes como mucho. Si es complicado puede tardar dos más, y se te avisará dentro del primero. Tu mensaje se guarda tres años como mucho, para contestarte y porque la ley pide poder demostrarlo (artículo 6.1.c).${f.byEmail ? ' También pasa por el proveedor de correo de quien lleva la web.' : ''}</p>
<p>Si algo no te convence, puedes reclamar ante la autoridad de protección de datos de tu país. En España es la <a href="https://www.aepd.es">AEPD</a>. Aquí están <a href="https://www.edpb.europa.eu/about-edpb/our-members_en">las del resto de Europa</a>.</p>
<h2>Si sales de aquí</h2>
<p>El botón <strong>Jugar</strong> lleva al servidor del juego. Ese sí guarda datos, sobre todo si creas una cuenta, y los explica en <a href="${play}">su página de privacidad</a>.</p>
${elsewhere ? `<p>El código está en ${elsewhere}, que puede tener otras normas.</p>` : `<p>El código está en GitHub, que es de otra empresa y tiene <a href="${GITHUB}">sus propias normas</a>.</p>`}`,
};
