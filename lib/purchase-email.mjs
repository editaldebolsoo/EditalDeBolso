const escapeHtml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const currency=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const price=cents=>currency.format(cents/100);

export function purchaseEmail({items,total,accessUrl,test}){
 const subject=(test?'[Teste] ':'')+'Compra confirmada | Edital de Bolso';
 const rows=items.map(item=>`<tr>
    <td style="padding:10px 0;border-bottom:1px solid #dce2e6">${escapeHtml(item.title)}</td>
    <td align="right" style="padding:10px 0 10px 12px;border-bottom:1px solid #dce2e6;white-space:nowrap">${price(item.price_cents)}</td>
   </tr>`).join('');
 const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
  <body style="margin:0;padding:24px 12px;background:#f1f5f8;color:#14253a;font:16px/1.55 Arial,sans-serif">
   <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #dce2e6;border-radius:14px;overflow:hidden">
    <div style="padding:17px 24px;background:#14253a;color:#fff7e9;font-weight:bold">Edital de Bolso</div>
    <div style="padding:24px">
     <h1 style="margin:0 0 10px;font-size:26px">Obrigado pela compra!</h1>
     <p style="margin:0 0 20px">Seu pagamento foi confirmado. Os materiais abaixo já estão disponíveis na sua biblioteca.</p>
     <h2 style="margin:0;font-size:18px">Seus materiais</h2>
     <table style="width:100%;border-collapse:collapse">${rows}
      <tr><td style="padding:12px 0"><strong>Total pago</strong></td><td align="right"><strong>${price(total)}</strong></td></tr>
     </table>
     <p style="margin:16px 0"><a href="${escapeHtml(accessUrl)}" style="display:inline-block;padding:12px 18px;border-radius:7px;background:#ff784b;color:#14253a;text-decoration:none;font-weight:bold">Abrir minha biblioteca</a></p>
     <p style="margin:0;color:#465a6b;font-size:14px">Use o link acima para entrar e baixar seus PDFs. Se o link expirar, peça outro na página de acompanhamento do pedido.</p>
    </div>
   </div>
  </body></html>`;
 const text=['Obrigado pela compra no Edital de Bolso!','O pagamento foi confirmado. Seus materiais:',
  ...items.map(item=>`${item.title} | ${price(item.price_cents)}`),
  `Total pago: ${price(total)}`,`Abra sua biblioteca: ${accessUrl}`].join('\n');
 return {subject,html,text};
}
