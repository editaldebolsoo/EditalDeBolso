import {clientsPanel} from './clients.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function historyName(row,fallback){
 const record=row.deleted_customer;
 if(!record)return isDeletedAddress(fallback)?'Usuário excluído · E-mail histórico indisponível':esc(fallback||'—');
 return esc(record.email)+'<small class="sub" style="display:block">Usuário excluído · '+esc(date(record.deleted_at))+'</small>';
}
const cash=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(n||0)/100);
const date=v=>v?new Date(v).toLocaleString('pt-BR'):'—';
const btn=(t,a,id='',style='outline')=>'<button type="button" class="btn '+style+' small" data-act="'+esc(a)+'" data-id="'+esc(id)+'">'+esc(t)+'</button>';
const placeholder=()=>'<div class="v93-placeholder" role="status" aria-label="Carregando"><i></i><b></b><b></b></div>';
const panel=(title,html)=>'<section class="panel v9-panel"><h3>'+esc(title)+'</h3>'+html+'</section>';
const table=(heads,rows)=>'<div class="table-scroll" tabindex="0" role="region" aria-label="Tabela com rolagem horizontal"><table class="data-table"><thead><tr>'+heads.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(rows.length?'':'<p class="sub">Nenhum registro encontrado.</p>')+'</div>';
const stage=v=>({pre:'Pré-edital',post:'Pós-edital'}[v]||'Não definido');
const nav=[['overview','Visão geral','dashboard'],['products','Materiais','book'],['exams','Concursos','exam'],['orders','Pedidos','bag'],['clients','Clientes','users'],['grants','Liberações','key'],['marketing','Marketing','megaphone'],['analytics','Analytics','chart'],['finance','Financeiro','wallet'],['coupons','Cupons','bag'],['commercial','Resultados','chart'],['radar','Radar','exam'],['security','Segurança','shield'],['audit','Auditoria','history'],['settings','Configurações','settings']];
const paths={dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',book:'M4 4h6l2 2 2-2h6v16h-6l-2 2-2-2H4z M12 6v16',exam:'m2 9 10-5 10 5-10 5z M6 11v6l6 3 6-3v-6 M22 9v7',bag:'M4 8h16l1 13H3z M8 8V6a4 4 0 0 1 8 0v2',users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-4 M16 3a4 4 0 0 1 0 8',key:'M14 6a5 5 0 1 1-3 8l-7 7H1v-3l7-7a5 5 0 0 1 6-5z',megaphone:'m3 10 15-6v16L3 14z M6 15l2 6h4l-2-5 M21 9v6',chart:'M3 3v18h18 M7 16l4-5 4 3 6-9',wallet:'M3 5h17v15H3z M20 9h-6a3 3 0 0 0 0 6h6 M15 12h.01',shield:'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M8 12l3 3 5-6',history:'M3 12a9 9 0 1 1 3 7 M3 4v8h8 M12 7v5l4 2',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M10 2h4l1 3 3 1 3-1 2 4-2 2v3l2 2-2 4-3-1-3 1-1 3h-4l-1-3-3-1-3 1-2-4 2-2v-3L1 9l2-4 3 1 3-1z',refresh:'M20 7v5h-5 M4 17v-5h5 M5 7a8 8 0 0 1 14-1l1 6 M4 12l1 6a8 8 0 0 0 14-1',bell:'M18 8a6 6 0 0 0-12 0c0 7-3 8-3 10h18c0-2-3-3-3-10 M10 22h4',arrow:'M5 12h14m-6-6 6 6-6 6',logout:'M10 3H3v18h7 M8 12h13m-5-5 5 5-5 5'};
const icon=n=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paths[n]||paths.dashboard)+'"/></svg>';
export function shell(tab,html,cfg,mail){
 const navItems=(from,to)=>nav.slice(from,to).map(([v,t,i])=>'<button type="button" data-act="tab" data-id="'+v+'" '+(tab===v?'aria-current="page" class="selected"':'')+'>'+icon(i)+'<span>'+t+'</span></button>').join('');
 return '<div class="v9-shell"><div class="v92-mobile-nav"><button type="button" class="v92-menu-toggle" data-mobile-menu aria-controls="v92-admin-sidebar" aria-expanded="false"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M3 12h18M3 18h18"/></svg><span>Menu</span></button><strong>edital de bolso<span>.</span></strong><button type="button" class="v92-mobile-exit" data-act="logout" aria-label="Encerrar sessão">'+icon('logout')+'</button></div><aside class="v9-sidebar" id="v92-admin-sidebar"><a class="v9-brand" href="/admin"><span class="v91-mark"><svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true"><path d="M6 4h20l8 8v24H6z" fill="#fff7e9"/><path d="M26 4v8h8" fill="#ff784b"/><path d="m12 18 5 5 9-10" fill="none" stroke="#14253a" stroke-width="3" stroke-linecap="round"/><path d="M3 26h34v10H3z" fill="#ff784b"/></svg></span><div>edital de bolso<span>.</span><small>ADMINISTRAÇÃO</small></div></a><nav aria-label="Administração"><p class="v9-side-label">OPERAÇÃO</p>'+navItems(0,6)+'<p class="v9-side-label">CRESCIMENTO</p>'+navItems(6,12)+'<p class="v9-side-label">SISTEMA</p>'+navItems(12,15)+'</nav><div class="v9-side-bottom"><a href="/" class="v91-store">Ver loja '+icon('arrow')+'</a><div class="v91-account"><span class="v91-avatar">EB</span><div><b>Administração</b><small>'+esc(mail)+'</small></div></div><button class="v91-signout" data-act="logout">'+icon('logout')+' Encerrar sessão</button></div></aside><div class="v9-work"><div class="v9-top"><span>Painel <span class="v91-separator">/</span> '+esc(nav.find(x=>x[0]===tab)?.[1]||'Visão geral')+'</span><div class="row"><span class="v9-env"><span class="v91-dot"></span>'+(cfg.mode==='test'?'Homologação':'Produção')+'</span><button class="v91-iconbtn" data-act="tab" data-id="security" aria-label="Segurança e atividade">'+icon('shield')+'</button><button class="v91-iconbtn" data-act="refresh-admin" aria-label="Atualizar dados">'+icon('refresh')+'</button></div></div><div class="v91-content"><div class="v9-head"><div><p class="section-kicker">GESTÃO EDITORIAL</p><h1>'+esc(nav.find(x=>x[0]===tab)?.[1]||'Visão geral')+'</h1><p class="sub">'+(tab==='overview'?'Acompanhe os resultados e a operação da sua loja.':'Gerencie sua operação com segurança.')+'</p></div><div class="row">'+btn('+ Novo material','new-material','','primary')+'</div></div>'+html+'</div></div></div>'
}
export function adminMFA(status, enrollment){
 const logout=btn('Sair','logout');
 const factors=status.factors||[];
 if(!enrollment&&!factors.length){
  if(!status.setup_configured){
   return '<p class="notice">Para cadastrar o primeiro autenticador, configure EDB_ADMIN_SETUP_CODE nas variáveis da Vercel e faça um redeploy.</p>'+btn('Tentar novamente','retry-admin')+logout;
  }
  return `<p class="notice">Configure a autenticação em duas etapas para acessar o painel.</p>
   <form data-form="admin-mfa-enroll">
    <label class="field">Código de instalação<input name="setup_code" type="password" autocomplete="off" minlength="24" required></label>
    <button class="btn primary" type="submit">Configurar autenticador</button>
    <p class="error-message" role="alert"></p>
   </form>`+logout;
 }
 const factor=enrollment
  ?`<p>Adicione a chave abaixo ao seu app autenticador como um código baseado em tempo.</p><p class="mono">${esc(enrollment.secret)}</p><input type="hidden" name="factor_id" value="${esc(enrollment.factor_id)}">`
  :`<label class="field">Autenticador<select name="factor_id" required>${factors.map(f=>`<option value="${esc(f.id)}">${esc(f.name||'Edital de Bolso')}</option>`).join('')}</select></label>`;
 return `<form data-form="admin-mfa-verify">
   ${factor}
   <label class="field">Código de 6 dígitos<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
   <button class="btn primary" type="submit">Confirmar acesso</button>
   <p class="error-message" role="alert"></p>
  </form>`+logout;
}

export function productState(p){return p.deleted_at?'Lixeira':p.archived_at?'Arquivado':p.active?'Publicado':'Rascunho'}
export function productCards(ps,selected='active',search='',publication={}){
 const states=[['active','Materiais ativos'],['Publicado','Publicados'],['Rascunho','Rascunhos'],['Arquivado','Arquivados'],['Lixeira','Lixeira']];
 const matches=(p,k)=>k==='active'?['Publicado','Rascunho'].includes(productState(p)):productState(p)===k;
 return '<section class="v93-catalog"><div class="v93-toolbar"><div><h3>Catálogo de materiais</h3><p class="sub">Organize, publique e gerencie seus arquivos.</p></div>'+btn('+ Novo material','new-material','','primary')+'</div><div class="v93-tabs" role="group" aria-label="Filtrar situação">'+states.map(([k,t])=>'<button type="button" data-v93-state="'+esc(k)+'" aria-pressed="'+(selected===k)+'" class="'+(selected===k?'selected':'')+'">'+esc(t)+' <span>'+ps.filter(p=>matches(p,k)).length+'</span></button>').join('')+'</div><div class="row v93-publish-bulk"><label class="v93-publish-toggle"><input type="checkbox" id="v93-publish-all" disabled> Selecionar todos os rascunhos visíveis</label><button type="button" id="v93-publish-selected" class="btn primary small" data-act="v9-publish-selected" disabled>Publicar selecionados</button></div><div class="v9-filter"><label>Buscar material<input id="v9-product-search" type="search" value="'+esc(search)+'" placeholder="Título, concurso ou cargo"></label></div><p id="v93-empty" class="sub" hidden>Nenhum material nesta seleção.</p><div class="v9-products">'+ps.map(p=>{
 const files=(p.materials||[]).filter(m=>!m.retired_at),status=productState(p),hay=[p.name,p.org,p.exam_role,p.exam_board,status,stage(p.exam_stage)].join(' ').toLowerCase();
 const menu=(text,action,style='outline')=>btn(text,action,p.id,style);
 const working=publication.pending?.has(p.id);
 const selectForPublish=status==='Rascunho'&&files.length&&!working
  ?'<label class="v93-publish-toggle"><input type="checkbox" data-v9-publish-select value="'+esc(p.id)+'" aria-label="Selecionar '+esc(p.name)+' para publicar" '+(publication.selected?.has(p.id)?'checked':'')+'> Selecionar</label>':'';
 const publishAction=working?'<span class="sub" role="status">'+(p.active?'Retirando da vitrine…':'Publicando…')+'</span>'
  :p.active?menu('Retirar da vitrine','publish-product'):files.length?menu('Publicar','publish-product'):menu('Anexar PDF','upload');
 return '<article class="v9-product v93-product" data-v9-search="'+esc(hay)+'" data-v9-state="'+esc(status)+'" '+(!matches(p,selected)||!hay.includes(search.toLowerCase())?'hidden':'')+'><div class="v93-product-main"><div class="v93-file-icon" aria-hidden="true">PDF</div><div class="v93-product-description"><small class="sub">'+esc(p.org)+' · '+stage(p.exam_stage)+'</small><h3>'+esc(p.name)+'</h3><p class="sub">'+esc([p.exam_role,p.exam_board].filter(Boolean).join(' · '))+'</p><div class="v93-meta">'+files.length+' PDF(s) · '+((p.edb_preview_assets||[]).some(a=>a.kind==='cover')?'Com capa':'Sem capa')+' · '+((p.edb_preview_assets||[]).some(a=>a.kind==='sample')?'Com amostra':'Sem amostra')+'</div></div><div class="v93-product-price"><span class="v93-state" data-status="'+esc(status)+'">'+status+'</span><strong>'+cash(p.price_cents)+'</strong></div></div><div class="v93-actions">'+selectForPublish+(p.deleted_at?menu('Recuperar da lixeira','v93-untrash','primary'):p.archived_at?menu('Restaurar rascunho','v9-archive','primary')+menu('Excluir','v93-trash','danger-outline'):menu('Editar','edit','primary')+publishAction+menu('Arquivar','v9-archive'))+'<details class="v93-more"><summary>Mais ações</summary><div class="v93-menu">'+(p.deleted_at?'':menu('Apresentação','v8-landing')+menu('Arquivos','v9-files')+menu('Capa e amostras','v8-assets')+menu('Marketing','v8-campaign')+menu('Prévia da landing','v8-preview')+menu('Duplicar','v9-duplicate')+(p.active?menu('Copiar link da landing','copy-marketing-link')+menu('Copiar link do produto','copy-product-link'):''))+menu('Histórico','v9-history')+'</div></details></div></article>'
 }).join('')+'</div></section>'}
export function overview(d,cfg){
 const live=d.orders.filter(o=>o.payment_mode==='live'),paid=live.filter(o=>o.payment_status==='approved'),pending=live.filter(o=>o.payment_status==='pending').length,drafts=d.products.filter(p=>!p.active&&!p.archived_at).length;
 const metric=(l,v,i,foot)=>'<div class="metric v91-metric"><div><span>'+esc(l)+'</span><span class="v91-metric-icon">'+icon(i)+'</span></div><strong>'+esc(v)+'</strong><small>'+esc(foot)+'</small></div>';
 const task=(i,t,detail,tab)=>'<button class="v91-task" data-act="tab" data-id="'+tab+'"><span class="v91-task-icon">'+icon(i)+'</span><span><b>'+esc(t)+'</b><small>'+esc(detail)+'</small></span>'+icon('arrow')+'</button>';
 return '<div class="metrics v91-metrics">'+metric('Receita bruta',cash(paid.reduce((s,o)=>s+o.total_cents,0)),'wallet','Pedidos live aprovados')+metric('Pedidos aprovados',paid.length,'bag','Exclui pedidos de teste')+metric('Ticket médio',cash(paid.length?paid.reduce((s,o)=>s+o.total_cents,0)/paid.length:0),'chart','Por pedido aprovado')+metric('Materiais publicados',d.products.filter(p=>p.active).length,'book','Na vitrine da loja')+'</div><p class="v91-basis">Resumo dos últimos 200 pedidos · valores brutos, não saldo líquido.</p><div class="v91-grid"><section class="panel v91-chart-panel"><div class="v91-panel-title"><div><h3>Desempenho comercial</h3><p class="sub">Receita bruta aprovada · últimos 7 dias</p></div>'+btn('Ver analytics','tab','analytics')+'</div><div id="v91-chart" aria-live="polite">'+placeholder()+'</div></section><section class="panel v91-ops"><div class="v91-panel-title"><h3>Central de operações</h3></div>'+task('book','Materiais em preparação',drafts+' rascunho(s)','products')+task('bag','Pagamentos pendentes',pending+' pedido(s) live','orders')+task('shield','Segurança da conta','Revisar sessões e acessos','security')+task('settings','Integrações',cfg.paymentsEnabled?'Checkout habilitado':'Checkout desativado','settings')+'</section></div>'+panel('Materiais recentes',table(['Material','Fase','Status','Ação'],d.products.slice(0,8).map(p=>[esc(p.name),stage(p.exam_stage),'<span class="v9-status">'+(p.active?'Publicado':p.archived_at?'Arquivado':'Rascunho')+'</span>',btn('Editar','edit',p.id)])))}
export function extra(tab,d){if(tab==='exams'){const groups=new Map();for(const p of d.products){const k=[p.org,p.exam_role,p.exam_board,p.exam_stage].join('|');groups.set(k,[...(groups.get(k)||[]),p])}return panel('Concursos cadastrados nos materiais',table(['Concurso','Cargo','Banca','Fase','Materiais'],[...groups.values()].map(ps=>[esc(ps[0].org),esc(ps[0].exam_role),esc(ps[0].exam_board),stage(ps[0].exam_stage),String(ps.length)])))}
if(tab==='clients')return panel('Clientes','<div id="client-list" aria-live="polite"></div>');
if(tab==='marketing')return panel('Campanhas por material',table(['Material','Concurso','Configuração'],d.products.map(p=>[esc(p.name),esc(p.org),btn('Pixel e UTMs','v8-campaign',p.id)])));
if(['finance','security','settings','coupons','commercial','radar'].includes(tab))return '<div id="v9-extra" aria-live="polite">'+placeholder()+'</div>';
return ''}
export function createAdmin({request,modal,close,toast,getAdmin,reloadAdmin,refreshCatalog,go,upload}){
 const clients=clientsPanel({request,modal,close,toast,getAdmin,reloadAdmin,esc,table,date,cash,btn,placeholder});
 let selected='active',search='';
 const publication={selected:new Set(),pending:new Set()};
 function refreshPublication(){
  const section=document.querySelector('.v93-catalog');
  const panel=getAdmin();
  if(!section||!panel)return;
  section.outerHTML=productCards(panel.products,selected,search,publication);
  filter();
 }
 function selectableDrafts(){return document.querySelectorAll('.v93-product:not([hidden]) [data-v9-publish-select]')}
 function publishControls(){
  const button=document.getElementById('v93-publish-selected');
  if(!button)return;
  const count=publication.selected.size;
  const all=document.getElementById('v93-publish-all');
  if(all){
   const drafts=[...selectableDrafts()];
   const checked=drafts.filter(input=>input.checked).length;
   all.disabled=drafts.length===0;
   all.checked=drafts.length>0&&checked===drafts.length;
   all.indeterminate=checked>0&&checked<drafts.length;
  }
  button.disabled=count===0;
  button.textContent=count?'Publicar selecionados ('+count+')':'Publicar selecionados';
 }
 function selectPublication(input){
  if(input.checked)publication.selected.add(input.value);
  else publication.selected.delete(input.value);
  publishControls();
 }
 function selectAllPublication(checked){
  for(const input of selectableDrafts()){
   input.checked=checked;
   if(checked)publication.selected.add(input.value);
   else publication.selected.delete(input.value);
  }
  publishControls();
 }
 async function changePublication(ids,active){
  for(const id of ids){
   publication.pending.add(id);
   publication.selected.delete(id);
  }
  refreshPublication();
  try{
   const result=await request('admin/product-visibility',{products:ids,active});
   const state=new Map(result.products.map(item=>[item.id,item.active]));
   for(const item of getAdmin()?.products||[])if(state.has(item.id))item.active=state.get(item.id);
   if(result.products.length){
    void refreshCatalog().catch(()=>{});
    const done=active?result.products.length+' material(is) publicado(s).':'Material retirado da vitrine.';
    toast(result.skipped.length?done+' '+result.skipped.length+' indisponível(is).':done);
   }else toast('Nenhum material pôde ser atualizado. Confira a situação e os arquivos na ficha do material.');
  }catch(e){
   toast(e.message);
  }finally{
   for(const id of ids)publication.pending.delete(id);
   refreshPublication();
  }
 }
 const product=id=>{const p=getAdmin()?.products.find(x=>x.id===id);if(!p)throw Error('Material não encontrado.');return p};
 async function load(tab){
 if(tab==='clients')return clients.load();
 const root=document.getElementById('v9-extra');
 if(tab==='overview'){
  const target=document.getElementById('v91-chart');if(!target)return;
  try{const fmt=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Maceio',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);const end=fmt(new Date()),start=fmt(new Date(Date.now()-6*86400000));const data=await request('admin/overview-series?start='+start+'&end='+end);if(target.isConnected)target.innerHTML=chart(data.days||[])}catch(e){if(target.isConnected)target.innerHTML='<p class="notice">'+esc(e.message)+'</p>'+btn('Tentar novamente','v91-reload','overview')}return
 }
 if(!root)return;
 if(tab==='radar'){try{const {radar}=await import('./commercial.mjs');return await radar(root,request,toast)}catch{root.textContent='Não foi possível carregar o radar.';return}}
 if(['commercial','coupons'].includes(tab)){
  try{const {loadCommercial}=await import('./commercial.mjs');return loadCommercial(root,tab,request,getAdmin(),toast)}
  catch{root.textContent='Reabra a aba para carregar o painel.';return}
 }
 const fail=e=>'<div class="notice" role="alert">'+esc(e.message)+'</div>'+btn('Tentar novamente','v91-reload',tab);
 if(tab==='security'){
  root.innerHTML='<div class="panel" id="ops-health">'+placeholder()+'</div><div id="v91-security-account" class="panel">'+placeholder()+'</div><div id="v91-security-events" class="panel">'+placeholder()+'</div><div id="v91-downloads" class="panel">'+placeholder()+'</div>';
  const section=async(id,work)=>{const el=root.querySelector('#'+id);try{const html=await work();if(el.isConnected)el.innerHTML=html}catch(e){if(el.isConnected)el.innerHTML=fail(e)}};
  await Promise.allSettled([
   section('ops-health',async()=>{
    const s=await request('admin/operations');
    const stamp=v=>v?date(v):'Sem registro';
    const issues=s.files.issues+s.payment_errors+s.stalled;
    const stale=!s.backup||Date.now()-Date.parse(s.backup)>26*3600000||!s.files.checked||Date.now()-Date.parse(s.files.checked)>2*3600000;
    return '<h3>Segurança operacional</h3><p class="notice">'+(issues||stale?'Revisar verificações recentes':'Nenhuma falha registrada nas rotinas')+'</p>'+
     '<p>Última conciliação automática concluída · '+stamp(s.last_check)+'<br>Pedidos com falha · '+esc(s.payment_errors)+' · Lotes atrasados na última hora · '+esc(s.stalled)+'</p>'+
     '<p>Último teste de restauração do catálogo e referências de arquivos · '+stamp(s.backup)+'</p>'+
     '<p>Integridade dos arquivos · '+esc(s.files.total)+' cadastrados · '+esc(s.files.issues)+' para revisar<br>Última conferência de versão, tamanho e identificação · '+stamp(s.files.checked)+'</p>'+
     (s.issues.length?table(['Material','Ocorrência'],s.issues.map(f=>[esc(f.name),esc(({changed:'Alteração inesperada',missing:'Ausente',empty:'Vazio',pending:'A verificar'})[f.problem]||f.problem)])):'')+
     '<h3>Alertas de alterações recentes</h3>'+table(['Data','Alteração'],s.events.map(e=>[date(e.stamp),esc(({product_revert:'Versão restaurada',product_price:'Preço alterado',product_visibility:'Publicação alterada',direct_grant_live:'Liberação manual',client_delete:'Exclusão de cliente',store_settings_updated:'Dados da loja alterados',materials_insert:'Novo arquivo',materials_update:'Arquivo alterado',materials_delete:'Arquivo removido',admins_insert:'Administrador adicionado',admins_delete:'Administrador removido',coupons_insert:'Cupom criado',coupons_update:'Cupom alterado'})[e.kind]||actionLabel(e.kind))]))+btn('Atualizar verificações','v91-reload','security');
   }),
   section('v91-security-account',async()=>{const [s,ss]=await Promise.all([request('security/status'),request('security/sessions')]);return '<h3>Proteção da conta</h3><p class="notice">'+(s.required?'2FA obrigatório':'2FA adiado. Mantenha uma senha forte e exclusiva.')+'</p><p class="sub">Sessão de até '+s.absolute_hours+' horas · expira após '+s.idle_minutes+' minutos de inatividade.</p><div class="row v91-settings-actions">'+btn('Encerrar esta sessão','logout','','dark')+btn('Encerrar outras sessões','v9-revoke-all')+btn('Atualizar sessões','v91-reload','security')+'</div><h3>Sessões recentes</h3>'+table(['Dispositivo','Último acesso','Estado','Ação'],ss.sessions.map(x=>[esc(x.device||'Não identificado'),date(x.last_seen),x.revoked?'Revogada':x.expired?'Expirada':x.id===ss.current?'Atual':'Ativa',x.id===ss.current?btn('Sair','logout'):x.revoked||x.expired?'—':btn('Revogar','v9-revoke',x.id)]))}),
   section('v91-security-events',async()=>'<h3>Eventos de segurança</h3>'+table(['Data','Evento','Resultado','Conta'],(await request('admin/security-log')).map(x=>[date(x.created_at),esc(x.event),esc(x.outcome),historyName(x,x.actor)]))),
   section('v91-downloads',async()=>'<h3>Histórico de downloads</h3>'+table(['Data','Cliente','Arquivo','Ambiente'],(await request('admin/download-log')).map(x=>[date(x.created_at),historyName(x,x.customers?.email),esc(x.materials?.name),esc(x.payment_mode)])))
  ]);return
 }
 if(tab==='settings'){
  root.innerHTML='<div id="v91-store-config" class="panel">'+placeholder()+'</div><div id="v91-integrations" class="panel">'+placeholder()+'</div>';
  const info=root.querySelector('#v91-store-config'),integrations=root.querySelector('#v91-integrations');
  await Promise.allSettled([(async()=>{try{const s=await request('admin/store-settings');if(!info.isConnected)return;const field=(label,key,type='text',max=160)=>'<label class="field">'+label+'<input name="'+key+'" type="'+type+'" maxlength="'+max+'" value="'+esc(s[key])+'"></label>';info.innerHTML='<h3>Dados da loja</h3><p class="sub">Informações públicas de identificação, atendimento e política. Não inclua senhas ou tokens.</p><form data-form="v91-store-settings"><div class="form-grid">'+field('Nome comercial','name')+field('CPF/CNPJ comercial','document','text',40)+field('E-mail de atendimento','email','email',254)+field('Endereço comercial','address','text',300)+field('URL da política','policy','url',500)+'<button class="btn primary wide" type="submit">Salvar configurações</button></div><p class="error-message" role="alert"></p></form>'}catch(e){if(info.isConnected)info.innerHTML=fail(e)}})(),(async()=>{try{const s=await request('admin/ops');if(!integrations.isConnected)return;integrations.innerHTML='<h3>Integrações e ambiente</h3><p class="sub">Segredos e ativação de pagamentos/publicidade permanecem no servidor. Nenhum botão simula uma integração ativa.</p>'+table(['Serviço','Estado','Ação'],[['Banco de dados','Conectado',btn('Atualizar','v91-reload','settings')],['Mercado Pago',s.payments?'Habilitado':'Desativado',btn('Ver requisitos','v91-gateway')],['Analytics',s.analytics?'Habilitado':'Desativado',btn('Relatórios','tab','analytics')],['Marketing',s.marketing?'Habilitado':'Desativado',btn('Pixels e UTMs','tab','marketing')],['Pixel',s.browserPixel?'Habilitado':'Desativado',btn('Configurar material','tab','marketing')],['Segurança',s.adminMfaRequired?'2FA obrigatório':'2FA adiado',btn('Gerenciar sessões','tab','security')]])+'<h3>Fila de conversões</h3>'+table(['Estado','Tentativas','Próxima execução'],s.queue.map(x=>[esc(x.state),esc(x.attempts),date(x.next_at)]))}catch(e){if(integrations.isConnected)integrations.innerHTML=fail(e)}})()]);return
 }
 if(tab==='finance'){try{const expenses=await request('admin/expenses');root.innerHTML=panel('Despesas registradas',btn('Nova despesa','v9-expense','','primary')+'<p class="sub">Últimos 50 lançamentos. Não representam o lucro total do negócio.</p>'+table(['Data','Categoria','Material','Valor','Ação'],expenses.map(x=>[esc(x.occurred_on),esc(x.category),esc(x.products?.name||'Geral'),cash(x.amount_cents),x.voided_at?'Estornada':btn('Anular','v9-void',x.id)])))}catch(e){if(root.isConnected)root.innerHTML=fail(e)}}
 }
 async function act(a,id){
 if(a?.startsWith('client-'))return clients.act(a.slice(7),id);
 if(a==='publish-product'){
  const item=product(id);
  if(publication.pending.has(id))return true;
  const active=!item.active;
  if(confirm(active?'Publicar este material na vitrine?':'Retirar este material da vitrine?'))void changePublication([id],active);
  return true;
 }
 if(a==='v9-publish-selected'){
  const ids=[...publication.selected].filter(item=>!publication.pending.has(item));
  if(ids.length&&confirm('Publicar '+ids.length+' material(is) na vitrine?'))void changePublication(ids,true);
  return true;
 }
 if(a==='v9-preview-pdf'){
  const [productId,materialId]=id.split('|');
  const data=await request('admin/material-preview?product='+encodeURIComponent(productId)+'&material='+encodeURIComponent(materialId));
  const url=new URL(data.url);
  if(url.protocol!=='https:'||url.username||url.password||!url.hostname.endsWith('.supabase.co')||!url.pathname.startsWith('/storage/v1/object/sign/materials/'))throw Error('URL de prévia inválida.');
  const title=esc(data.name),href=esc(url.href);
  modal('<h2>Prévia do PDF</h2><p class="sub">'+title+'</p><div class="v93-pdf-preview"><iframe class="v93-pdf-frame" src="'+href+'" title="'+title+'" referrerpolicy="no-referrer"></iframe><p><a href="'+href+'" target="_blank" rel="noopener noreferrer">Abrir PDF em outra aba</a></p></div>');
  return true;
 }
 if(a==='v91-reload'){await load(id);return true}
 if(a==='v91-gateway'){modal('<h2>Mercado Pago</h2><p>Configure as credenciais privadas, webhook assinado e identificação comercial no ambiente Vercel. Homologue PIX/cartão em teste antes de ativar vendas reais.</p><p class="notice">O painel não lê nem exibe tokens.</p><a class="btn outline" href="https://vercel.com/adsondiass-projects/edital-de-bolso/settings/environment-variables" target="_blank" rel="noopener noreferrer">Abrir configuração segura</a>');return true}
 if(a==='v9-files'){const p=product(id);modal('<h2>Arquivos privados</h2><p class="sub">A substituição preserva versões anteriores e o acesso ao produto.</p>'+btn('Anexar PDF','upload',id,'primary')+table(['Arquivo','Versão','Estado','Ação'],p.materials.map(m=>[esc(m.name),esc(m.version_no),m.retired_at?'Anterior':'Ativo',btn('Visualizar PDF','v9-preview-pdf',id+'|'+m.id)+(m.retired_at?'':' '+btn('Substituir','v9-replace',id+'|'+m.id))])));return true}
 if(a==='v9-replace'){const [p,m]=id.split('|');upload(p,m);return true}
 if(['v9-duplicate','v9-archive','v93-trash','v93-untrash'].includes(a)){
  const p=product(id),action=a==='v9-duplicate'?'duplicate':a==='v93-trash'?'trash':a==='v93-untrash'?'untrash':p.archived_at?'restore':'archive';
  const content={duplicate:['Duplicar material','Cria um rascunho sem copiar PDFs ou configurações de pixel.','Duplicar'],archive:['Arquivar material','Retira o material da vitrine e preserva os acessos já concedidos.','Arquivar'],restore:['Restaurar material','O material volta aos rascunhos. Não será publicado automaticamente.','Restaurar'],trash:['Excluir material','Move para a lixeira, sem apagar arquivos ou auditoria. Materiais com pedidos ou liberações não podem ser excluídos.','Excluir'],untrash:['Recuperar material','Recupera o material para a seção Arquivados.','Recuperar']}[action];
  modal('<h2>'+content[0]+'</h2><p class="sub">'+esc(p.name)+'</p><p class="v93-confirm-copy">'+content[1]+'</p><form data-form="v93-catalog-action" data-id="'+esc(p.id)+'"><input type="hidden" name="action" value="'+action+'">'+(action==='trash'?'<label class="field">Digite EXCLUIR para confirmar<input name="confirmation" required autocomplete="off" pattern="EXCLUIR"></label>':'<input type="hidden" name="confirmation" value="CONFIRMAR">')+'<div class="row v93-confirm-actions">'+btn('Cancelar','close')+'<button type="submit" class="btn '+(action==='trash'?'danger-solid':'primary')+'">'+content[2]+'</button></div><div class="error-message" role="alert"></div></form>');return true
 }
 if(a==='v9-history'||a==='v9-revert'){
  const [pid,version,expected]=id.split('|');
  const h=await request('admin/product-history?product='+encodeURIComponent(pid));
  if(a==='v9-history'){
   modal('<h2>Histórico do material</h2>'+table(['Data','Ação','Título','Preço','Versão'],h.map((x,i)=>[date(x.created_at),esc(x.action),esc(x.new_data?.name||'—'),cash(x.new_data?.price_cents||0),i===0?'Atual':x.new_data?btn('Revisar','v9-revert',pid+'|'+x.id+'|'+h[0].id):'—'])));return true;
  }
  const old=h.find(x=>x.id===version);
  if(!old?.new_data||h[0]?.id!==expected)throw Error('O histórico mudou. Atualize antes de continuar.');
  const fields={name:'Título',price_cents:'Preço',org:'Órgão',description:'Descrição',kind:'Tipo',exam_role:'Cargo',exam_board:'Banca',exam_stage:'Etapa',question_count:'Questões',includes_text:'Conteúdo'};
  const format=(k,v)=>k==='price_cents'?cash(v):esc(v??'—');
  const changes=Object.keys(fields).filter(k=>old.new_data[k]!==h[0].new_data[k]).map(k=>[fields[k],format(k,h[0].new_data[k]),format(k,old.new_data[k])]);
  if(!changes.length){toast('Os dados comerciais dessa versão já estão em uso.');return true}
  modal('<h2>Reverter dados do material</h2><p>Versão de '+date(old.created_at)+'. A alteração vale para novas compras. Pedidos, PDFs, acesso e publicação permanecem como estão.</p>'+table(['Campo','Atual','Após reverter'],changes)+'<form data-form="v9-revert" data-id="'+esc(id)+'"><label class="field">Digite REVERTER para aplicar<input name="confirmation" required pattern="REVERTER" autocomplete="off"></label><button class="btn primary" type="submit">Reverter dados</button>'+btn('Cancelar','close')+'<p class="error-message" role="alert"></p></form>');return true;
 }
 if(a==='v9-revoke'||a==='v9-revoke-all'){if(confirm('Encerrar a sessão selecionada?')){const r=await request('security/revoke',a==='v9-revoke-all'?{all:true}:{session:id});await load('security');toast(r.revoked?r.revoked+' sessão(ões) revogada(s).':'Nenhuma outra sessão ativa para revogar.')}return true}
 if(a==='v9-void'){if(confirm('Anular esta despesa?')){await request('admin/expense-void',{id});await load('finance')}return true}
 if(a==='v9-expense'){modal('<h2>Registrar despesa</h2><form data-form="v9-expense"><div class="form-grid"><label class="field">Data<input name="date" type="date" required></label><label class="field">Categoria<select name="category"><option value="ads">Anúncios</option><option value="gateway">Gateway</option><option value="editorial">Editorial</option><option value="tax">Tributos</option><option value="other">Outros</option></select></label><label class="field">Material<select name="product"><option value="">Geral</option>'+getAdmin().products.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select></label><label class="field">Valor em R$<input name="amount" type="number" min="0.01" max="1000000" step=".01" required></label><label class="field wide">Observação<input name="note" maxlength="300"></label><button type="submit" class="btn primary wide">Salvar</button></div><p class="error-message" role="alert"></p></form>');return true}
 return false}
 async function submit(kind,d,id){
 if(kind==='v9-revert'){
  const [product,version,expected]=id.split('|');
  await request('admin/revert-product',{product,version,expected,confirmation:d.confirmation});
  close();const results=await Promise.allSettled([reloadAdmin(),refreshCatalog()]);
  toast(results.some(r=>r.status==='rejected')?'Versão salva. Recarregue o painel.':'Versão restaurada e registrada no histórico.');return true
 }
 if(kind?.startsWith('client-'))return clients.submit(kind.slice(7),d,id);
 if(kind==='v93-catalog-action'){const a=d.action;if(a==='duplicate'){await request('admin/duplicate-product',{product:id,confirmation:d.confirmation});selected='Rascunho'}else{const r=await request('admin/catalog-action',{product:id,action:a,confirmation:d.confirmation});if(!r.ok)throw Error(r.error||'Falha na operação.');selected=({archive:'Arquivado',restore:'Rascunho',trash:'Lixeira',untrash:'Arquivado'})[a]||'active'}search='';close();const results=await Promise.allSettled([reloadAdmin(),refreshCatalog()]);try{if(results.some(r=>r.status==='rejected'))throw Error('Atualização pendente')}catch{toast('Alteração salva. Atualize a vitrine para conferir.');return true}toast(({archive:'Material arquivado.',restore:'Material restaurado como rascunho.',trash:'Material movido para a lixeira.',untrash:'Material recuperado.',duplicate:'Rascunho duplicado.'})[a]);return true}if(kind==='v91-store-settings'){await request('admin/store-settings',d);await load('settings');toast('Configurações salvas.');return true}if(kind!=='v9-expense')return false;await request('admin/expense',{date:d.date,category:d.category,product:d.product||null,amount_cents:Math.round(Number(d.amount)*100),note:d.note});close();await load('finance');toast('Despesa registrada.');return true}
 function filter(state){if(state)selected=state;search=(document.getElementById('v9-product-search')?.value||'').toLowerCase();let visible=0;for(const el of document.querySelectorAll('[data-v9-search]')){el.hidden=!el.dataset.v9Search.includes(search)||(selected==='active'?!['Publicado','Rascunho'].includes(el.dataset.v9State):el.dataset.v9State!==selected);if(!el.hidden)visible++;else{
 const checkbox=el.querySelector('[data-v9-publish-select]');
 if(checkbox){checkbox.checked=false;publication.selected.delete(checkbox.value)}
 }}for(const b of document.querySelectorAll('[data-v93-state]')){b.classList.toggle('selected',b.dataset.v93State===selected);b.setAttribute('aria-pressed',String(b.dataset.v93State===selected))}const empty=document.getElementById('v93-empty');if(empty)empty.hidden=visible>0;publishControls()}

 return {load,act,submit,filter,selectPublication,selectAllPublication,cards:ps=>productCards(ps,selected,search,publication)}
}

export function chart(days){const vals=days.map(x=>Math.max(0,Number(x.approved_cents)||0)),max=Math.max(100,...vals);return '<div class="v91-chart-value"><strong>'+cash(vals.reduce((a,b)=>a+b,0))+'</strong><small>'+vals.reduce((a,b)=>a+(b>0?1:0),0)+' dia(s) com receita</small></div><div class="v91-bars" role="img" aria-label="Receita por dia: '+esc(days.map(x=>x.day+': '+cash(x.approved_cents)).join('; '))+'">'+days.map((x,i)=>'<div class="v91-barcol"><div class="v91-bartrack"><span style="height:'+Math.max(2,vals[i]/max*100)+'%" title="'+esc(cash(vals[i]))+'"></span></div><small>'+esc(String(x.day).slice(8,10)+'/'+String(x.day).slice(5,7))+'</small></div>').join('')+'</div><p class="sub">'+(vals.some(Boolean)?'Dados reais por data de aprovação.':'Nenhuma receita live aprovada no período.')+'</p>'}

export const isDeletedAddress=value=>/@deleted[.]invalid$/i.test(value||'');
export function actionLabel(action){
 if(action==='order_origin_view')return 'Consulta do IP do pedido';
 return action==='client_finish'?'Exclusão concluída':action==='client_delete'?'Exclusão solicitada':action;
}
export function deletionPanel(d){
 const items=d.audit.filter(a=>a.action==='client_finish'||a.action==='client_delete');
 if(!items.length)return '';
 return '<section class="panel"><h3>Exclusões recentes</h3>'+items.map(a=>{
  const client=d.customers.find(c=>c.id===a.customer_id);
  const actor=d.customers.find(c=>c.id===a.actor);
  return '<div style="overflow-wrap:anywhere;margin:1em 0"><strong>'+esc(actionLabel(a.action))+'</strong> · '+esc(date(a.created_at))+
   '<br>'+esc(a.deleted_customer?.email||client?.deleted_customer?.email||'E-mail histórico indisponível')+
   '<br><small>Cliente · '+esc(a.customer_id)+'<br>Responsável · '+historyName(actor||{},actor?.email||a.actor)+'</small></div>';
 }).join('')+'</section>';
}
