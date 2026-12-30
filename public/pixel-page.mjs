import {getBrowserConsent} from './consent-banner.mjs';

// Páginas estáticas sem o aplicativo da loja compartilham o mesmo mecanismo de recusa.
const notice=document.createElement('aside');
notice.className='cookie-notice';
notice.id='cookie-notice';
notice.hidden=true;
notice.setAttribute('aria-label','Aviso de cookies');
notice.innerHTML=`
 <div><strong>Privacidade e cookies</strong>
  <p><span data-pixel-notice hidden>O Pixel da Meta mede visitas antes da sua escolha. Rejeitar opcionais interrompe os próximos envios. </span>Análise interna e envio de compras à Meta dependem do seu aceite. <a href="/cookies.html">Política de cookies</a></p>
  <p data-consent-error role="status" hidden></p>
 </div>
 <div class="cookie-actions">
  <button type="button" class="btn outline small" data-consent-choice="accept">Aceitar opcionais</button>
  <button type="button" class="btn outline small" data-consent-choice="reject">Rejeitar opcionais</button>
 </div>`;
document.body.append(notice);
void getBrowserConsent().start();
