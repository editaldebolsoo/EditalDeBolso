const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cash=n=>Number(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const pct=(a,b)=>b?(100*a/b).toFixed(1).replace('.',',')+'%':'—';
const card=(title,html)=>'<section class="panel"><h3>'+title+'</h3>'+html+'</section>';
const metrics=entries=>'<div class="edb-kpis">'+entries.map(([l,v])=>'<div><small>'+l+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div>';
const rows=(headers,items)=>items.length?'<div class="table-scroll" tabindex="0"><table class="data-table record-table"><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+items.map(row=>'<tr>'+row.map((v,i)=>'<td data-label="'+headers[i]+'">'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p class="sub">Ainda não há registros.</p>';
const button=(op,id,label)=>'<button type="button" class="btn outline small" data-commercial="'+op+'" data-key="'+esc(id)+'">'+label+'</button>';
function coupons(data,products){
 return card('Gerar cupom',`<form id="edb-generate">
 <div class="form-grid">
 <label class="field">Tipo de desconto<select name="kind"><option value="percent">Percentual (%)</option><option value="fixed">Valor fixo (R$)</option></select></label>
 <label class="field">Desconto<input required type="number" name="amount" min="1" step="1" max="99" placeholder="Ex. 10"></label>
 <label class="field">Limite de compras<input required name="limit" type="number" min="1" max="100000" step="1" placeholder="Ex. 50"></label>
 <label class="field">Aplicar em<select name="product"><option value="">Pedido inteiro</option>${products.filter(p=>p.active).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')}</select></label></div>
 <p class="sub">Um uso por pedido. O saldo é reservado no início do pagamento. Cancelamento ou rejeição sem aprovação devolve a vaga. Estorno não devolve a vaga. Total mínimo de R$ 1,00.</p>
 <button type="submit" class="btn primary">Gerar código aleatório</button></form>`)+
 card('Cupons recentes',rows(['Código','Desconto','Compras','Reservas','Disponíveis','Ações'],data.coupons.map(c=>[
 '<strong>'+esc(c.code)+'</strong><br>'+esc(c.product_id?products.find(p=>p.id===c.product_id)?.name||'Material específico':'Pedido inteiro'),
 c.kind==='fixed'?cash(c.amount):esc(c.amount)+'%',c.used+' / '+c.max_uses,c.reserved,c.active?Math.max(0,c.max_uses-c.used-c.reserved):'Pausado',
 button('copy',c.code,'Copiar')+' '+button(c.active?'pause':'activate',c.code,c.active?'Pausar':'Reativar')]))+'<p class="sub">Pausar impede novas reservas. Pagamentos já iniciados continuam válidos.</p>');
}
function report(d,admin){
 const s=d.stats;
 const byId=id=>esc(admin.products.find(p=>p.id===id)?.name||'Material arquivado');
 const byDay=d.days.map(x=>[esc(x.day.split('-').reverse().join('/')),x.orders,x.paid,cash(x.revenue)]);
 return card('Resultado dos últimos 30 dias',metrics([['Pedidos',s.orders],['Aprovados',s.paid],['Pedidos que converteram',pct(s.paid,s.orders)],['Pendentes',s.pending],['Estornos',s.refunded],['Taxa de estorno',pct(s.refunded,s.paid+s.refunded)],['Vendas aprovadas',cash(s.revenue)],['Ticket médio',s.paid?cash(s.revenue/s.paid):'—'],['Anúncios',cash(s.ads)],['Taxas lançadas',cash(s.fees)],['Resultado parcial',cash(s.revenue-s.expenses)],['Investimento por comprador',s.ads&&s.buyers?cash(s.ads/s.buyers):'—'],['Custo por pedido aprovado',s.ads&&s.paid?cash(s.ads/s.paid):'—'],['Receita / anúncios',s.ads?(s.revenue/s.ads).toFixed(2)+'×':'—']])+
 '<p class="sub">Por data de criação do pedido. Exclui testes marcados abaixo. Resultado parcial desconta só despesas registradas em Financeiro. A razão inclui vendas orgânicas. Sem atribuição completa, não equivale ao ROAS de cada anúncio.</p>')+
 card('Funil consentido',rows(['Evento','Sessões distintas'],(d.funnel||[]).map(x=>[esc(({ViewContent:'Visualização',InitiateCheckout:'Início de pagamento',Purchase:'Compra',AddToCart:'Adição ao carrinho',Lead:'Amostra'})[x.event_name]||x.event_name),x.sessions]))+'<p class="sub">Somente sessões com autorização de análise. Os totais podem diferir de Pedidos.</p>')+
 card('Atenção operacional',metrics([['Contas com 30+ downloads em 1 h',d.alerts?.downloads],['Falhas de segurança em 1 h',d.alerts?.security],['Erros de webhook em 24 h',d.alerts?.webhooks],['Conversões com falha',d.alerts?.queue],['Pendentes há mais de 1 h',s.overdue],['Links sem envio após 10 min',s.missing_mail],['Estornos com acesso manual',s.access_review],['Atendimento',admin.support?.stale||admin.support?.late||admin.support?.unavailable?'Revisar':'Sem alerta']])+'<p class="sub">Use Pedidos para conciliar pagamentos.</p>')+
 (d.reminders?card('Lembrete único · últimas 48 h',metrics([['Registrados',d.reminders.opted],['Aceitos pela Resend',d.reminders.sent],['Pagos após envio',d.reminders.paid],['Falhas persistentes',d.reminders.failures]])+'<p class="sub">Por data de entrada na fila. Envio automático após 24 h para pedidos em aberto, respeitando a recusa. Pagamento posterior não comprova que o e-mail gerou a venda.</p>'):'')+
 card('Desempenho por material',rows(['Material','Pedidos','Aprovados','Vendas','Após custos diretos'],d.ranking.map(r=>[byId(r.product_id),r.orders,r.paid,cash(r.revenue),cash(r.revenue-r.costs)])))+
 card('Campanhas e variantes',rows(['Campanha','Variante UTM','Pedidos','Aprovados','Vendas'],d.campaigns.map(r=>[esc(r.campaign),esc(r.variant)||'—',r.orders,r.paid,cash(r.revenue)]))+'<p class="sub">Use utm_campaign e utm_content para comparar anúncios. A atribuição depende das preferências do visitante.</p>')+
 card('Evolução diária',rows(['Dia','Pedidos','Aprovados','Vendas'],byDay))+
 card('Compras internas','<p class="sub">Altera apenas o relatório comercial. Não muda o pagamento, o acesso ou o histórico de auditoria.</p>'+rows(['Pedido','Data','Total','Classificação'],admin.orders.map(o=>[esc(o.id),esc(new Date(o.created_at).toLocaleDateString('pt-BR')),cash(o.total_cents),d.internal.includes(o.id)?button('external',o.id,'Interna · desfazer'):button('internal',o.id,'Marcar interna')])));
}
export async function loadCommercial(root,tab,request,admin,toast){
 const api=data=>request('admin/commercial',data);
 async function render(){
  const data=await api({op:'list'});
  if(!root.isConnected)return;
  root.innerHTML=tab==='coupons'?coupons(data,admin.products):report(data,admin);
  const form=root.querySelector('#edb-generate');
  if(form)form.elements.kind.onchange=()=>{
   const a=form.elements.amount,p=form.elements.kind.value==='percent';
   a.value='';a.step=a.min=p?'1':'0.01';a.max=p?'99':'10000';a.placeholder=p?'Ex. 10':'Ex. 5,00';
  };
 }
 let busy=false;
 async function save(body){
  if(busy)return;busy=true;
  const controls=root.querySelectorAll('button');controls.forEach(b=>b.disabled=true);
  try{
   const result=await api(body);
   toast(body.op==='create'?'Cupom gerado · '+result.code:'Alteração registrada');
   try{await render()}catch{root.textContent='Alteração salva. Reabra a aba para atualizar.'}
  }catch(e){toast(e.message)}finally{busy=false;controls.forEach(b=>b.disabled=false)}
 }
 root.onsubmit=e=>{
  e.preventDefault();const f=new FormData(e.target),kind=f.get('kind');
  void save({op:'create',kind,amount:Math.round(Number(f.get('amount'))*(kind==='fixed'?100:1)),limit:Number(f.get('limit')),product:f.get('product')||null});
 };
 root.onclick=async e=>{
  const b=e.target.closest('[data-commercial]');if(!b)return;
  const op=b.dataset.commercial,id=b.dataset.key;
  if(op==='copy'){try{await navigator.clipboard.writeText(id);toast('Cupom copiado')}catch{toast('Copie o código exibido na tabela.')}return}
  if(['internal','external'].includes(op)){if(confirm('Mudar a classificação comercial deste pedido?'))void save({op,order:id});return}
  void save({op,code:id});
 };
 try{await render()}catch(e){root.textContent=e.message}
}

export async function radar(root,request,toast){
 const api=data=>request('admin/radar',data);
 const number=(key,title,max=100000000)=>'<label class="field">'+title+'<input name="'+key+'" type="number" min="0" max="'+max+'" step="1"></label>';
 function draw(list){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Maceio'}).format(new Date());
  const entries=list.map(({id,data:d})=>{
   const days=Math.round((Date.parse(d.date)-Date.parse(today))/86400000);
   const score=days<0||d.interest==null||d.competition==null?null:10*(d.interest+5-d.competition);
   return {id,d,days,score};
  }).sort((a,b)=>(b.score??-1)-(a.score??-1)||a.days-b.days);
  root.innerHTML=card('Cadastrar oportunidade',`<p class="sub">Use o edital oficial e preencha apenas dados conhecidos. As notas de interesse e concorrência são estimativas da equipe.</p>
  <form id="edb-radar"><div class="form-grid">
  <label class="field">Concurso e cargo<input name="title" required maxlength="100"></label>
  <label class="field">Data da prova<input name="date" required type="date"></label>
  <label class="field">Escolaridade<input name="level" required maxlength="70"></label>
  <label class="field">Edital oficial<input name="source" placeholder="https://" type="url" maxlength="500"></label>
  ${number('places','Vagas')}${number('candidates','Inscritos')}${number('salary','Salário em reais')}
  ${number('interest','Interesse estimado (0 a 5)',5)}${number('competition','Concorrência de materiais (0 a 5)',5)}
  </div><button class="btn primary" type="submit">Cadastrar no radar</button></form>`)+
  card('Prioridade editorial',rows(['Concurso','Prova','Vagas e inscritos','Remuneração','Prioridade','Ação'],entries.map(({d,id,score,days})=>[
   '<strong>'+esc(d.title)+'</strong><br>'+esc(d.level)+(d.source?'<br><a target="_blank" rel="noopener noreferrer" href="'+esc(d.source)+'">Edital</a>':''),
   esc(d.date.split('-').reverse().join('/'))+'<br>'+(days<0?'Encerrada':days===0?'Hoje':days+' dias'),
   (d.places??'—')+' / '+(d.candidates??'—'),d.salary!=null?cash(d.salary*100):'—',score==null?'—':score+'/100',button('archive',id,'Arquivar')
  ]))+'<p class="sub">Índice editorial = 10 × (interesse + 5 − concorrência). A nota ajuda a ordenar as hipóteses da equipe e não prevê faturamento.</p>');
 }
 let busy=false;
 async function save(data){
  if(busy)return;busy=true;
  try{draw(await api(data));toast('Radar atualizado')}catch(e){toast(e.message)}finally{busy=false}
 }
 root.onsubmit=e=>{
  e.preventDefault();
  const data=Object.fromEntries(new FormData(e.target));
  for(const k of ['places','candidates','salary','interest','competition'])data[k]=data[k]===''?null:Number(data[k]);
  void save({...data,op:'add'});
 };
 root.onclick=e=>{const b=e.target.closest('[data-commercial="archive"]');if(b&&confirm('Arquivar esta oportunidade?'))void save({op:'archive',id:b.dataset.key})};
 draw(await api({op:'list'}));
}
