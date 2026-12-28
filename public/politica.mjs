try {
 const response=await fetch('/api/health',{cache:'no-store'});
 if(response.ok){
  const {seller}=await response.json();
  for(const field of document.querySelectorAll('[data-seller-field]')){
   const value=seller?.[field.dataset.sellerField];
   if(typeof value!=='string'||!value.trim())continue;
   field.querySelector('span').textContent=value.trim();
   field.hidden=false;
  }
  const email=seller?.email;
  if(typeof email==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
   for(const link of document.querySelectorAll('[data-policy-email]')){
    link.href='mailto:'+email;
    link.textContent=email;
   }
  }
 }
}catch{
 // O endereço de atendimento publicado na página continua disponível sem a consulta.
}
