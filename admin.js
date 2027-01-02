const URL_DB='https://iuljgalvatzmjhbjmxsc.supabase.co';
const KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml1bGpnYWx2YXR6bWpoYmpteHNjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg2ODE2NTgsImV4cCI6MjExNDI1NzY1OH0.L484_b2_2JmF1RdFpQlPgw5oz_kpfZQTeaoaeAGOWg0'; // chave pública (anon)
const $=id=>document.getElementById(id);
let token=sessionStorage.getItem('t');
const fmt=d=>new Date(d).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});

async function api(caminho,method='GET',body){
  const r=await fetch(URL_DB+caminho,{method,headers:{apikey:KEY,Authorization:'Bearer '+(token||KEY),'Content-Type':'application/json',Prefer:'return=representation'},body:body&&JSON.stringify(body)});
  const t=await r.text(), j=t?JSON.parse(t):null;
  if(r.status===401&&token){ sair(); throw new Error('Sessão expirada. Entre de novo.'); }
  if(!r.ok) throw new Error(j?.message||j?.error_description||j?.msg||'Não foi possível concluir.');
  return j;
}
// textContent em tudo: os dados vêm de um formulário público
function el(tag,texto,pai){ const e=document.createElement(tag); e.textContent=texto; pai?.append(e); return e; }
function botao(texto,pai,fn){ const b=el('button',texto,pai); b.onclick=()=>rodar(fn); }
async function rodar(fn){ $('msg').textContent=''; try{ await fn(); }catch(e){ avisar(e.message); } }
function avisar(t){ $('msg').textContent=t; setTimeout(()=>$('msg').textContent='',5000); }

const TELAS={geral:'Visão geral',reservas:'Reservas',clientes:'Clientes e leads',manual:'Locação manual',config:'Configurações'};
let tela='geral', leads=[], reservas=[], total=0;

async function carregar(){
  if(!await api('/rest/v1/rpc/is_admin','POST',{})){ sair(); throw new Error('Este usuário não é administrador.'); }
  const [l,cfg]=await Promise.all([api('/rest/v1/leads?select=*,reservas(*)&order=criado_em.desc&limit=1000'),api('/rest/v1/config?select=total_consoles')]);
  leads=l; total=cfg[0].total_consoles;
  reservas=l.flatMap(x=>x.reservas.map(r=>({...r,lead:x}))).sort((a,b)=>a.inicio.localeCompare(b.inicio));
  $('login').hidden=true; $('app').hidden=false; desenhar();
}
const situacao=r=>r.status==='pendente'&&Date.now()-Date.parse(r.criado_em)>48*36e5?'vencido':r.status;
const NOMES={pendente:'Pendente',vencido:'Prazo vencido',confirmada:'Confirmada',entregue:'Entregue',devolvida:'Devolvida',cancelada:'Cancelada'};
const fone=n=>n.replace(/^(\d{2})(\d{5})(\d{4})$/,'($1) $2-$3');

// um cliente por WhatsApp, mesmo que tenha preenchido o formulário várias vezes
function clientes(){
  const m=new Map();
  for(const l of leads){
    const c=m.get(l.whatsapp)||{...l,reservas:[]};
    c.reservas.push(...l.reservas); m.set(l.whatsapp,c);
  }
  return [...m.values()];
}
function cartao(titulo,etiqueta,classe,linhas,pai){
  const c=el('article','',pai); c.className='card';
  const h=el('header','',c); el('span',titulo,h); el('span',etiqueta,h).className='tag '+classe;
  const d=el('dl','',c);
  for(const [k,v] of linhas){ if(!v) continue; el('dt',k,d); const dd=el('dd',k==='WhatsApp'?'':v,d);
    if(k==='WhatsApp'){ const a=el('a',fone(v),dd); a.href='https://wa.me/55'+v; a.target='_blank'; a.rel='noopener'; } }
  return c;
}
function reserva(r,pai){
  const s=situacao(r);
  const c=cartao(r.lead.nome,NOMES[s],s,[['WhatsApp',r.lead.whatsapp],['Bairro',r.lead.bairro],['Endereço',r.endereco],['Entrega',fmt(r.inicio)],['Devolução',fmt(r.fim)],['Nascimento',r.nascimento?.split('-').reverse().join('/')],['Termo',r.assinatura&&`${r.assinatura}, ${fmt(r.aceito_em)}`]],pai);
  const a=el('div','',c); a.className='acoes';
  const mudar=(texto,status,classe)=>{
    botao(texto,a,async()=>{
      if(['cancelada','devolvida'].includes(status)&&!confirm(`Marcar como ${status}?`)) return;
      await api('/rest/v1/reservas?id=eq.'+r.id,'PATCH',{status}); await carregar(); avisar('Reserva atualizada.');
    }); a.lastChild.className=classe||'';
  };
  if(r.status==='pendente') mudar('Confirmar','confirmada','pri');
  if(r.status==='confirmada') mudar('Marcar entregue','entregue','pri');
  if(['confirmada','entregue'].includes(r.status)) mudar('Dar baixa','devolvida');
  if(r.documento_path) botao('Ver '+r.tipo_documento,a,async()=>{
    const x=await api('/storage/v1/object/sign/documentos/'+r.documento_path,'POST',{expiresIn:60});
    location.href=URL_DB+'/storage/v1'+x.signedURL;
  });
  if(['pendente','confirmada'].includes(r.status)) mudar('Cancelar','cancelada','perigo');
}
function grade(itens,desenho,vazio,pai){
  const g=el('div','',pai); g.className='lista';
  itens.forEach(i=>desenho(i,g)); if(!itens.length) el('p',vazio,g).className='mut';
}
function cliente(c,pai){
  const u=[...c.reservas].sort((a,b)=>b.criado_em.localeCompare(a.criado_em))[0];
  const s=u?situacao(u):'';
  cartao(c.nome,u?NOMES[s]:'Só contato',s,[['WhatsApp',c.whatsapp],['Bairro',c.bairro],['Endereço',u?.endereco||'Não informado'],['Contato em',fmt(c.criado_em)],['Reservas',String(c.reservas.length)]],pai);
}
function desenhar(){
  const todos=clientes(), pend=reservas.filter(r=>situacao(r)==='pendente');
  $('titulo').textContent=TELAS[tela];
  const menu=$('menu'); menu.replaceChildren();
  for(const [k,n] of Object.entries(TELAS)){
    const b=el('button','',menu); el('span',n,b); b.className=k===tela?'on':'';
    const q={reservas:pend.length,clientes:todos.length}[k]; if(q) el('span',q,b).className='tag';
    b.onclick=()=>{ tela=k; $('busca').value=''; $('status').value=''; desenhar(); };
  }
  $('filtros').hidden=!['reservas','clientes'].includes(tela);
  $('status').hidden=tela!=='reservas';
  $('manual').hidden=tela!=='manual'; $('config').hidden=tela!=='config';
  $('total').value=total;
  const p=$('tela'); p.replaceChildren();
  const q=$('busca').value.toLowerCase().trim(), casa=(...v)=>!q||v.join(' ').toLowerCase().includes(q);
  if(tela==='geral'){
    const k=el('div','',p); k.className='kpis';
    const fora=reservas.filter(r=>r.status==='entregue').length;
    const fechadas=reservas.filter(r=>['confirmada','entregue','devolvida'].includes(r.status));
    const conv=todos.length?Math.round(todos.filter(c=>c.reservas.length).length/todos.length*100):0;
    for(const [n,v] of [['Leads',todos.length],['Pedidos pendentes',pend.length],['Consoles na rua',`${fora}/${total}`],['Lead que pediu reserva',conv+'%'],['Faturamento estimado',(fechadas.length*500).toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0})]]){
      const d=el('div','',k); d.className='kpi'; el('span',n,d).className='mut'; el('b',v,d);
    }
    el('h2','Aguardando sua confirmação',p); grade(pend,reserva,'Nenhum pedido pendente.',p);
    el('h2','Próximas entregas e devoluções',p); grade(reservas.filter(r=>['confirmada','entregue'].includes(r.status)),reserva,'Nada agendado.',p);
  }
  if(tela==='reservas'){
    const f=$('status').value;
    grade(reservas.filter(r=>(!f||situacao(r)===f)&&casa(r.lead.nome,r.lead.whatsapp,r.lead.bairro,r.endereco)),reserva,'Nenhuma reserva encontrada.',p);
  }
  if(tela==='clientes') grade(todos.filter(c=>casa(c.nome,c.whatsapp,c.bairro,...c.reservas.map(r=>r.endereco))),cliente,'Nenhum cliente encontrado.',p);
}
for(const [v,n] of [['','Todos os status'],...Object.entries(NOMES)]) el('option',n,$('status')).value=v;
function sair(){ token=null; sessionStorage.removeItem('t'); $('app').hidden=true; $('login').hidden=false; }
$('login').onsubmit=e=>{ e.preventDefault(); rodar(async()=>{
  token=null;
  const s=await api('/auth/v1/token?grant_type=password','POST',{email:$('email').value,password:$('senha').value});
  token=s.access_token; sessionStorage.setItem('t',token); $('senha').value=''; await carregar();
});};
$('sair').onclick=sair;
$('atualizar').onclick=()=>rodar(carregar);
$('busca').oninput=$('status').onchange=desenhar;
$('config').onsubmit=e=>{ e.preventDefault(); rodar(async()=>{ await api('/rest/v1/config?id=eq.1','PATCH',{total_consoles:+$('total').value}); await carregar(); avisar('Salvo.'); });};
$('manual').onsubmit=e=>{ e.preventDefault(); rodar(async()=>{
  await api('/rest/v1/rpc/locacao_manual','POST',{p_nome:$('mnome').value,p_whatsapp:$('mzap').value,p_inicio:$('mdata').value+':00-03:00'});
  $('manual').reset(); await carregar(); avisar('Locação registrada.');
});};
if(token) rodar(carregar);
