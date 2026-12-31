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
function zap(n,pai){ const a=el('a',`WhatsApp ${n}`,pai); a.href='https://wa.me/55'+n.replace(/\D/g,''); a.target='_blank'; a.rel='noopener'; }
function botao(texto,pai,fn){ const b=el('button',texto,pai); b.onclick=()=>rodar(fn); }
async function rodar(fn){ $('msg').textContent=''; try{ await fn(); }catch(e){ $('msg').textContent=e.message; } }

async function carregar(){
  if(!await api('/rest/v1/rpc/is_admin','POST',{})){ sair(); throw new Error('Este usuário não é administrador.'); }
  const [reservas,leads,cfg]=await Promise.all([
    api('/rest/v1/reservas?select=*,leads(*)&order=inicio.asc'),
    api('/rest/v1/leads?select=*,reservas(id)&order=criado_em.desc&limit=200'),
    api('/rest/v1/config?select=total_consoles')]);
  $('login').hidden=true; $('painel').hidden=false;
  const total=cfg[0].total_consoles; $('total').value=total;
  const fora=reservas.filter(r=>r.status==='entregue').length;
  $('resumo').textContent=`${fora} de ${total} consoles entregues agora. ${reservas.filter(r=>r.status==='pendente').length} pedido(s) pendente(s).`;
  const lista=$('lista'); lista.replaceChildren();
  const f=$('filtro').value;
  if(f==='leads'){
    leads.filter(l=>!l.reservas.length).forEach(l=>{ const c=el('div','',lista); c.className='card'; el('b',l.nome,c); el('p',`${l.bairro}, contato em ${fmt(l.criado_em)}`,c); zap(l.whatsapp,c); });
  } else reservas.filter(r=>f==='todas'||!['devolvida','cancelada'].includes(r.status)).forEach(r=>{
    const c=el('div','',lista); c.className='card';
    const vencido=r.status==='pendente'&&Date.now()-Date.parse(r.criado_em)>48*36e5;
    el('b',`${r.leads.nome} (${vencido?'pendente, prazo vencido':r.status})`,c);
    el('p',`Entrega ${fmt(r.inicio)}, devolução ${fmt(r.fim)}`,c);
    el('p',[r.endereco,r.leads.bairro,r.nascimento&&'nasc. '+r.nascimento.split('-').reverse().join('/')].filter(Boolean).join(' | '),c);
    zap(r.leads.whatsapp,c);
    const a=el('div','',c); a.className='acoes';
    const mudar=status=>async()=>{
      if(['cancelada','devolvida'].includes(status)&&!confirm(`Marcar como ${status}?`)) return;
      await api('/rest/v1/reservas?id=eq.'+r.id,'PATCH',{status}); await carregar();
    };
    if(r.status==='pendente') botao('Confirmar',a,mudar('confirmada'));
    if(r.status==='confirmada') botao('Entregue',a,mudar('entregue'));
    if(['confirmada','entregue'].includes(r.status)) botao('Dar baixa (devolvido)',a,mudar('devolvida'));
    if(['pendente','confirmada'].includes(r.status)) botao('Cancelar',a,mudar('cancelada'));
    if(r.documento_path) botao('Ver '+r.tipo_documento,a,async()=>{
      const s=await api('/storage/v1/object/sign/documentos/'+r.documento_path,'POST',{expiresIn:60});
      location.href=URL_DB+'/storage/v1'+s.signedURL;
    });
    if(r.assinatura) el('p',`Termo assinado por ${r.assinatura} em ${fmt(r.aceito_em)}`,c);
  });
  if(!lista.children.length) el('p','Nada por aqui.',lista);
}
function sair(){ token=null; sessionStorage.removeItem('t'); $('painel').hidden=true; $('login').hidden=false; }
$('login').onsubmit=e=>{ e.preventDefault(); rodar(async()=>{
  token=null;
  const s=await api('/auth/v1/token?grant_type=password','POST',{email:$('email').value,password:$('senha').value});
  token=s.access_token; sessionStorage.setItem('t',token); $('senha').value=''; await carregar();
});};
$('sair').onclick=sair;
$('atualizar').onclick=$('filtro').onchange=()=>rodar(carregar);
$('total').onchange=()=>rodar(async()=>{ await api('/rest/v1/config?id=eq.1','PATCH',{total_consoles:+$('total').value}); await carregar(); });
$('manual').onsubmit=e=>{ e.preventDefault(); rodar(async()=>{
  await api('/rest/v1/rpc/locacao_manual','POST',{p_nome:$('mnome').value,p_whatsapp:$('mzap').value,p_inicio:$('mdata').value+':00-03:00'});
  $('manual').reset(); await carregar(); $('msg').textContent='Locação registrada.';
});};
if(token) rodar(carregar);
