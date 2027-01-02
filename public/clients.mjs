// Loaded only with the administrative panel.
export function paidDownloadSummary({started,total}={}){
 if(!Number.isSafeInteger(total)||total<1||!Number.isSafeInteger(started)||started<0||started>total)return '';
 const percent=started===total?100:Math.min(99,Math.round(100*started/total));
 return `<p><strong>${percent}% · ${started} de ${total} PDFs</strong> com download iniciado<br>
 <span class="sub">Compras aprovadas · Cada arquivo atual conta uma vez.</span></p>`;
}

export function clientsPanel({request,modal,close,toast,getAdmin,reloadAdmin,esc,table,date,cash,btn,placeholder}){
 let clients=[],offset=0,search='',generation=0;
 const api=(action,fields={})=>request('admin/clients',{...fields,action});
 const titles={guest_invite:'Reenviar acesso',register:'Cadastrar cliente',invite:'Enviar link de acesso',grant:'Liberar material',revoke:'Revogar cortesia',block:'Bloquear conta',unblock:'Desbloquear conta',sessions:'Encerrar sessões',delete:'Excluir conta'};
 const status={approved:'Aprovado',pending:'Pendente',refunded:'Estornado',cancelled:'Cancelado',rejected:'Recusado',charged_back:'Chargeback',in_mediation:'Em análise'};
 const field=(label,key,type='text',attrs='')=>`<label class="field wide">${label}<input type="${type}" name="${key}" ${attrs}></label>`;
 const find=id=>clients.find(c=>c.id===id);
 async function load(){
  const target=document.getElementById('client-list');
  if(!target)return;
  const turn=++generation;
  target.innerHTML=placeholder();
  try{
   const data=await api('list',{search,offset});
   if(turn!==generation||!target.isConnected)return;
   clients=data.slice(0,30);
   target.innerHTML=`<div class="row spread"><form class="row" data-form="client-find" method="post">
   <input type="search" name="search" value="${esc(search)}" aria-label="Pesquisar por e-mail" placeholder="Buscar por e-mail" maxlength="254"><button type="submit" class="btn outline small">Buscar</button></form>
   ${btn('Cadastrar cliente','client-register','','primary')}</div>
   <p class="sub">Acesso por link pessoal, sem senha. O cadastro não libera produtos nem envia e-mails automaticamente.</p>`+
   (clients.length?table(['Cliente','Cadastro','Pedidos','Situação','Atendimento'],clients.map(c=>[esc(c.email),date(c.created_at),String(c.purchases),
   c.guest?'Aguardando primeiro acesso':c.deleting?'Exclusão pendente':c.blocked?'Bloqueado':'Ativo',c.guest?btn('Reenviar acesso','client-guest_invite',c.id)+btn('Cadastrar','client-register',c.id):btn(c.deleting?'Concluir exclusão':'Gerenciar',c.deleting?'client-delete':'client-view',c.id)])):'<p>Nenhum cliente encontrado.</p>')+
   '<div class="row">'+(offset?btn('Anterior','client-prev'):'')+(data.length>30?btn('Próxima','client-next'):'')+'</div>';
  }catch(err){if(target.isConnected)target.innerHTML='<p class="notice">'+esc(err.message)+'</p>'+btn('Tentar novamente','client-retry')}
 }
 async function view(c){
  const h=await api('history',{id:c.id});
  if(!document.getElementById('client-list')||!getAdmin())return;
  const actions=c.blocked?['unblock']:['invite','grant','sessions','block'];
  const grants=h.grants.map(g=>[esc(g.name),!g.active?'Revogada':!g.expires_at?'Sem prazo':Date.parse(g.expires_at)<Date.now()?'Expirada':date(g.expires_at),
   g.active?btn('Revogar','client-revoke',c.id+'|'+g.product_id):'']);
  modal(`<h2>Gerenciar cliente</h2><p>${esc(c.email)} · ${c.blocked?'Bloqueado':'Ativo'}</p>
  <div class="row" style="flex-wrap:wrap">${actions.map(a=>btn(titles[a],'client-'+a,c.id,a==='invite'?'primary':'outline')).join('')}</div>
  <h3>Cortesias</h3>${grants.length?table(['Material','Validade','Ação'],grants):'<p>Sem cortesias.</p>'}
  <h3>Pedidos recentes</h3>${h.orders.length?table(['Data','Materiais','Pagamento','Valor'],h.orders.map(o=>[date(o.created_at),esc(o.items),esc(status[o.payment_status]||o.payment_status),cash(o.total_cents)])):'<p>Sem compras.</p>'}
  <h3>Downloads recentes</h3>${paidDownloadSummary(h.paid_downloads??undefined)}${h.downloads.length?table(['Data','Arquivo'],h.downloads.map(d=>[date(d.created_at),esc(d.name)])):'<p>Nenhum download registrado.</p>'}
  <p class="sub">O histórico mostra até 200 registros de cada tipo neste ambiente.</p>${btn('Excluir conta','client-delete',c.id)}`);
 }
 async function act(a,value=''){
  const [id,pid]=value.split('|'),c=find(id);
  if(['prev','next','retry'].includes(a)){offset=Math.max(0,offset+(a==='prev'?-30:a==='next'?30:0));await load();return true}
  if(a==='view'){await view(c);return true}
  if(!titles[a]||(!c&&a!=='register'))throw Error('Atualize a lista de clientes.');
  const products=getAdmin().products.filter(p=>!p.deleted_at);
  const details={
   guest_invite:'Enviar um novo link pessoal ao e-mail da compra?',
   register:field('E-mail do cliente','email','email','required maxlength="254" value="'+esc(c?.email||'')+'"')+'<p class="sub wide">Depois do cadastro, use Enviar link de acesso para convidar o cliente.</p>',
   invite:'Envia um novo link pessoal para a biblioteca. O link anterior pode perder a validade.',
   grant:`<label class="field wide">Material<select name="product" required><option value="">Selecione</option>${products.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')}</select></label>`+
    field('Validade opcional · horário deste dispositivo','expires','datetime-local')+'<p class="sub wide">Em branco, a cortesia fica sem prazo. Nenhum pagamento será registrado.</p>',
   revoke:'Revogar a cortesia de '+esc(getAdmin().products.find(p=>p.id===pid)?.name||'este material')+'? Outras compras válidas continuam ativas.<input type="hidden" name="product" value="'+esc(pid)+'">',
   block:'Bloqueia o acesso à biblioteca e encerra as sessões em todos os dispositivos. Os pedidos são mantidos.',
   unblock:'O cliente poderá solicitar um novo link. Sessões antigas continuarão inválidas.',
   sessions:'Encerra as sessões atuais em todos os dispositivos. O cliente poderá entrar por um novo link.',
   delete:'<p class="notice wide">A exclusão é irreversível. O acesso e as cortesias serão cancelados. O e-mail ficará identificado como “Usuário excluído” nos pedidos e registros administrativos. O histórico financeiro será preservado. Para suspender temporariamente, prefira bloquear.</p>'+
    field('Repita o e-mail do cliente','confirm','email','required autocomplete="off"')+field('Digite EXCLUIR','ack','text','required pattern="EXCLUIR" autocomplete="off"')
  };
  modal(`<h2>${titles[a]}</h2><p>${esc(c?.email||'')}</p><form method="post" data-form="client-${a}" data-id="${esc(id)}">
  <div class="form-grid">${details[a]}<label class="field wide">Motivo<textarea name="reason" minlength="8" maxlength="1000" required></textarea></label>
  <button class="btn dark wide" type="submit">${titles[a]}</button></div><p class="error-message" role="alert"></p></form>`);
  return true;
 }
 async function submit(a,d,id){
  if(a==='find'){search=d.search.trim();offset=0;await load();return true}
  if(a==='delete'&&d.confirm.trim().toLowerCase()!==find(id)?.email.toLowerCase())throw Error('O e-mail não confere.');
  if(d.expires)d.expires=new Date(d.expires).toISOString();
  await api(a,{...d,id:id||undefined});
  close();
  if(a==='register'){search=d.email;offset=0}
  await reloadAdmin();
  toast(a.endsWith('invite')?'Envio solicitado.':a==='register'?'Cliente cadastrado. Abra Gerenciar para enviar o link.':'Alteração registrada.');
  return true;
 }
 return {act,submit,load};
}
