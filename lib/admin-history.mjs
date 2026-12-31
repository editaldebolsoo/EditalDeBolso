// Attach display-only labels to records already selected by the admin endpoints.
// Never update customers, guest emails, permissions or payment state here.
export async function withAdminHistory(rpc,actor,data){
 const {customers=[],orders=[],audit=[],downloads=[],grants=[],events=[]}=data;
 const unique=values=>[...new Set(values.filter(Boolean))];
 const p_customers=unique([...audit,...downloads,...grants,...orders].map(row=>row.customer_id).concat(events.map(e=>e.actor),customers.map(c=>c.id)));
 const p_orders=unique(orders.map(row=>row.id).concat(audit.map(row=>row.order_id)));
 if(!p_customers.length&&!p_orders.length)return data;
 const labels={orders:{},customers:{}};
 try{
  for(let i=0;i*1000<p_customers.length||i*500<p_orders.length;i++){
   const batch=await rpc('edb_admin_history_names',{p_actor:actor,
    p_customers:p_customers.slice(i*1000,i*1000+1000),p_orders:p_orders.slice(i*500,i*500+500)});
   if(!batch?.customers||!batch.orders)throw Error('history');
   Object.assign(labels.customers,batch.customers);
   Object.assign(labels.orders,batch.orders);
  }
 }catch{
  // A failed lookup must never prevent support from reviewing orders.
  console.warn('Histórico de contas excluídas indisponível.');
  return data;
 }

 const byCustomer=id=>labels.customers[id];
 const byOrder=id=>labels.orders[id];
 const attach=(row,history)=>history?{...row,deleted_customer:history}:row;
 return {...data,
  customers:customers.map(row=>attach(row,byCustomer(row.id))),
  events:events.map(row=>attach(row,byCustomer(row.actor))),
  orders:orders.map(row=>attach(row,byOrder(row.id)||byCustomer(row.customer_id))),
  audit:audit.map(row=>attach(row,byCustomer(row.customer_id)||byOrder(row.order_id))),
  downloads:downloads.map(row=>attach(row,byCustomer(row.customer_id))),
  grants:grants.map(row=>attach(row,byCustomer(row.customer_id)))};
}
