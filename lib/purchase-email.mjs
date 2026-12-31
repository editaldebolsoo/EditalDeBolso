const supportEmail='contato@editaldebolso.lbthub.com';
const supportText='Este endereço é usado apenas para envios automáticos. Para falar com a equipe, escreva para '+supportEmail+'. Não compartilhe seu link de acesso.';
const escapeHtml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const currency=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const price=cents=>currency.format(cents/100);

export function purchaseEmail({items,total,accessUrl,orderUrl,test}){
 const heading='Compra confirmada';
 const subject=`${test?'[Teste] ':''}${heading} | Edital de Bolso`;
 const intro='Obrigado pela compra. Seus PDFs já estão disponíveis na biblioteca.';
 const accessLabel='Abrir minha biblioteca';
 const logoUrl=new URL('/campanha/edital-de-bolso.png',orderUrl).href;
 const totalPaid=price(total);
 const rows=items.map(item=>`<tr>
  <th scope="row" align="left" valign="top" style="padding:12px;border-top:1px solid #dce2e6;font-weight:normal;overflow-wrap:anywhere">${escapeHtml(item.title)}</th>
  <td align="right" valign="top" style="padding:12px;border-top:1px solid #dce2e6;white-space:nowrap">${price(item.price_cents)}</td>
 </tr>`).join('');
 const content=`<tr><td style="padding:0 24px 24px">
     <h2 id="order-summary" style="margin:0 0 10px;font-size:16px;line-height:22px">Resumo do pedido</h2>
     <table aria-labelledby="order-summary" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font:14px/21px Arial,sans-serif">
      ${rows}
      <tr bgcolor="#f7f8f9">
       <th scope="row" align="left" style="padding:12px;border-top:1px solid #dce2e6">Total pago</th>
       <td align="right" style="padding:12px;border-top:1px solid #dce2e6;white-space:nowrap"><strong>${totalPaid}</strong></td>
      </tr>
     </table>
    </td></tr>`;
 const footer=`O link é de uso único. Se precisar de outro, <a href="${escapeHtml(orderUrl)}" style="color:#14253a;text-decoration:underline">solicite na página do pedido</a>.`;
 const html=emailLayout({heading,intro,accessLabel,logoUrl,accessUrl,content,footer});
 const text=[heading,intro,'',`${accessLabel}: ${accessUrl}`,'','Resumo do pedido',
  ...items.map(item=>`${item.title} | ${price(item.price_cents)}`),`Total pago: ${totalPaid}`,'',
  'O link é de uso único. Se precisar de outro, solicite na página do pedido:',orderUrl,'',
  supportText,'','Bons estudos,','Equipe Edital de Bolso'].join('\n');
 return {reply_to:supportEmail,subject,html,text};
}

export function libraryEmail({accessUrl,siteUrl,test=false}){
 const site=new URL(siteUrl);
 const link=new URL(accessUrl);
 if(link.origin!==site.origin||!['http:','https:'].includes(link.protocol)||link.username||link.password||
    link.pathname!=='/'||link.search!=='?purchase_access=1'||!/^#token_hash=[A-Za-z0-9_-]{32,160}$/.test(link.hash)){
  throw Error('Invalid library link');
 }
 const heading='Acesse sua biblioteca';
 const subject=`${test?'[Teste] ':''}${heading} | Edital de Bolso`;
 const intro='Abra sua biblioteca para consultar seus pedidos e baixar os materiais disponíveis. Você não precisa de senha.';
 const accessLabel='Abrir minha biblioteca';
 const logoUrl=new URL('/campanha/edital-de-bolso.png',site).href;
 const requestUrl=new URL('/?view=library',site).href;
 const guide='Este link é pessoal e de uso único. Não o compartilhe.';
 const warning='Se você não solicitou este acesso, ignore este e-mail.';
 const content=`<tr><td style="padding:0 24px 24px">
   <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f7f8f9">
    <tr><td style="border-left:4px solid #ff784b;padding:16px;font:14px/21px Arial,sans-serif;color:#14253a">
     <strong>Para sua segurança</strong><br>${guide}
    </td></tr>
   </table>
  </td></tr>`;
 const footer=`O link venceu? <a href="${escapeHtml(requestUrl)}" style="color:#14253a;text-decoration:underline">Peça um novo acesso</a> com o e-mail da compra.<br><br>${warning}`;
 const text=[heading,intro,'',accessLabel,link.href,'',guide,warning,'','Solicitar novo acesso',requestUrl,'',supportText,'','Bons estudos,','Equipe Edital de Bolso'].join('\n');
 return {reply_to:supportEmail,subject,text,html:emailLayout({heading,intro,accessUrl:link.href,accessLabel,logoUrl,content,footer})};
}

function emailLayout({heading,intro,accessUrl,accessLabel,logoUrl,content,footer}){
 return `<!doctype html>
<html lang="pt-BR">
<head>
 <meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1">
 <title>${escapeHtml(heading)} | Edital de Bolso</title>
</head>
<body style="margin:0;padding:0;background-color:#f7f8f9">
 <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(intro)}</div>
 <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f7f8f9">
  <tr><td align="center" style="padding:24px 12px">
   <!--[if mso]><table role="presentation" width="560" align="center" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
   <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="max-width:560px;border:1px solid #dce2e6;border-top:4px solid #ff784b;color:#14253a;font-family:Arial,sans-serif">
    <tr><td bgcolor="#14253a" style="padding:14px 24px">
     <img src="${escapeHtml(logoUrl)}" alt="Edital de Bolso" width="160" height="44" style="display:block;border:0;color:#fff7e9;font:700 18px/24px Arial,sans-serif">
    </td></tr>
    <tr><td style="padding:24px 24px 28px">
     <h1 style="margin:0 0 8px;font-size:28px;line-height:34px">${escapeHtml(heading)}</h1>
     <p style="margin:0 0 20px;color:#465a6b;font-size:16px;line-height:24px">${escapeHtml(intro)}</p>
     <table role="presentation" cellspacing="0" cellpadding="0">
      <tr><td bgcolor="#ff784b" style="border-radius:6px;mso-padding-alt:12px 20px">
       <a href="${escapeHtml(accessUrl)}" style="display:inline-block;padding:12px 20px;border-radius:6px;background-color:#ff784b;color:#14253a;font:700 16px/22px Arial,sans-serif;text-decoration:none;mso-padding-alt:0">${accessLabel}</a>
      </td></tr>
     </table>
    </td></tr>
    ${content}
    <tr><td style="padding:18px 24px 22px;border-top:1px solid #dce2e6;color:#465a6b;font-size:14px;line-height:21px">
     <p style="margin:0 0 14px">${footer}</p>
     <p style="margin:0 0 14px;overflow-wrap:anywhere">Este endereço é usado apenas para envios automáticos. Para falar com a equipe, escreva para <a href="mailto:${supportEmail}" style="color:#14253a;text-decoration:underline">${supportEmail}</a>. Não compartilhe seu link de acesso.</p>
     <p style="margin:0">Bons estudos,<br>Equipe Edital de Bolso</p>
    </td></tr>
   </table>
   <!--[if mso]></td></tr></table><![endif]-->
  </td></tr>
 </table>
</body>
</html>`;
}

export function reminderEmail({items,total,link,test=false}){
 if(!Array.isArray(items)||!items.length||!Number.isSafeInteger(total)||total<=0||
    items.some(i=>typeof i.title!=='string'||!i.title.trim()||!Number.isSafeInteger(i.price_cents)||i.price_cents<1)||
    items.reduce((sum,i)=>sum+i.price_cents,0)!==total)throw Error('Itens do pedido divergentes');
 const single=items.length===1;
 const title=single?items[0].title:'';
 const heading='Ficou alguma dúvida sobre '+(!single?'os materiais':/\bapostilas\b/i.test(title)?'as apostilas':/\bsimulado\b/i.test(title)?'o simulado':/\bflashcards\b/i.test(title)?'os flashcards':/revisão relâmpago/i.test(title)?'a revisão':'o material')+'?';
 const intro=single&&heading.endsWith('as apostilas?')?'Quer saber quais assuntos as apostilas cobrem ou como baixar os PDFs? É só responder a este e-mail. A gente te ajuda.':'Quer saber mais sobre o conteúdo ou como acessar '+(single?'o material':'os materiais')+'? É só responder a este e-mail. A gente te ajuda.';
 const subject=(test?'[TESTE] ':'')+heading+' | Edital de Bolso';
 const label='Continuar no Mercado Pago';
 const footer='Se já pagou, está tudo certo. Pode ignorar este e-mail.';
 const once='Este é o único lembrete sobre este pedido.';
 const rows=items.map(i=>'<tr><td style="padding:10px 0;font-size:17px;line-height:23px;font-weight:bold;overflow-wrap:anywhere">'+escapeHtml(i.title)+'</td>'+(single?'':'<td align="right" valign="top" style="padding:10px 0 10px 8px;white-space:nowrap">'+price(i.price_cents)+'</td>')+'</tr>').join('');
 const text=[heading,intro,'','Seu pedido',...items.map(i=>i.title+(single?'':' — '+price(i.price_cents))),'Total do pedido: '+price(total),'',label+': '+link,'',footer,once].join('\n');
 const html=`<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><style>@media(prefers-color-scheme:dark){.bg{background:#10151c!important}.card{background:#192330!important;color:#f9fbff!important}.box{background:#243344!important;color:#f9fbff!important}.muted{color:#c4d2e1!important}}</style></head>
 <body class="bg" style="margin:0;background:#edf2f6"><div style="display:none;max-height:0;overflow:hidden">Confira seu pedido ou responda a este e-mail para falar com a equipe.</div>
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:16px 10px">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" class="card" style="max-width:510px;border-radius:16px;color:#14253a;font:16px/24px Arial,sans-serif">
 <tr><td bgcolor="#14253a" style="border-top:4px solid #ff7948;padding:16px 22px;border-radius:12px 12px 0 0"><img alt="Edital de Bolso" src="https://editaldebolso.lbthub.com/campanha/edital-de-bolso.png" width="168" style="display:block;color:white;border:0"></td></tr>
 <tr><td style="padding:24px 20px 20px"><h1 style="margin:0 0 12px;font:700 26px/31px Arial,sans-serif">${heading}</h1><p class="muted" style="margin:0 0 18px;color:#465a6b">${intro}</p>
 <table role="presentation" class="box" bgcolor="#f1f5f8" width="100%" cellspacing="0" cellpadding="0" style="border-radius:10px;color:#14253a;font:15px/21px Arial,sans-serif"><tr><td style="padding:15px">
 <strong class="muted" style="font-size:11px;letter-spacing:1.5px;color:#576d82">SEU PEDIDO</strong>
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font:inherit;color:inherit">${rows}</table>
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #ccd6df;color:inherit;font:inherit"><tr><td style="padding-top:12px">Total do pedido</td><td align="right" style="padding-top:12px;font-size:20px;white-space:nowrap"><strong>${price(total)}</strong></td></tr></table>
 </td></tr></table>
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="height:14px"></td></tr><tr><td align="center" bgcolor="#ff8050" style="border-radius:9px;mso-padding-alt:14px 8px"><a href="${escapeHtml(link)}" style="display:block;padding:14px 8px;color:#14253a;font:700 16px/22px Arial,sans-serif;text-decoration:none">${label}</a></td></tr></table>
 </td></tr><tr><td class="muted" style="padding:17px 20px;border-top:1px solid #c8d4df;font:14px/21px Arial,sans-serif;color:#526476">${footer}<br><br>${once}</td></tr></table></td></tr></table></body></html>`;
 return {subject,html,text,reply_to:supportEmail};
}
