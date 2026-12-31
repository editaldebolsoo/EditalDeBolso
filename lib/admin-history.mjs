// Attach display-only labels to records already selected by the admin endpoints.
// Never update customers, guest emails, permissions or payment state here.
export async function withAdminHistory(rpc,actor,data){
 const {orders=[],audit=[],downloads=[],grants=[],events=[]}=data;
 const unique=values=>[...new Set(values.filter(Boolean))];
 const p_customers=unique([...audit,...downloads,...grants].map(row=>row.customer_id).concat(events.map(e=>e.actor)));
 const p_orders=unique(orders.map(row=>row.id).concat(audit.map(row=>row.order_id)));
 if(!p_customers.length&&!p_orders.length)return data;
 let labels;
 try{
  labels=await rpc('edb_admin_history_names',{p_actor:actor,p_customers,p_orders});
 }catch{
  // A failed lookup must never prevent support from reviewing orders.
  console.warn('Histórico de contas excluídas indisponível.');
  return data;
 }
 if(!labels?.customers||!labels.orders)return data;
 const byCustomer=id=>labels.customers[id];
 const byOrder=id=>labels.orders[id];
 const attach=(row,history)=>history?{...row,deleted_customer:history}:row;
 return {...data,
  events:events.map(row=>attach(row,byCustomer(row.actor))),
  orders:orders.map(row=>attach(row,byOrder(row.id))),
  audit:audit.map(row=>attach(row,byCustomer(row.customer_id)||byOrder(row.order_id))),
  downloads:downloads.map(row=>attach(row,byCustomer(row.customer_id))),
  grants:grants.map(row=>attach(row,byCustomer(row.customer_id)))};
}
