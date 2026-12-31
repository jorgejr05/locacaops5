const URL_DB='https://iuljgalvatzmjhbjmxsc.supabase.co';
const KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml1bGpnYWx2YXR6bWpoYmpteHNjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg2ODE2NTgsImV4cCI6MjExNDI1NzY1OH0.L484_b2_2JmF1RdFpQlPgw5oz_kpfZQTeaoaeAGOWg0'; // chave pública (anon)
const H={apikey:KEY,Authorization:'Bearer '+KEY};
const HORAS=[9,10,11,12,13,14,15,16,17,18,19], DIA=864e5;
const $=id=>document.getElementById(id);
let lead, agenda;

async function rpc(nome,body={}){
  const r=await fetch(`${URL_DB}/rest/v1/rpc/${nome}`,{method:'POST',headers:{...H,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const j=await r.json();
  if(!r.ok) throw new Error(j.message||'Não foi possível concluir. Tente de novo.');
  return j;
}
// horário de Araçatuba (UTC-3)
const momento=(d,h)=>Date.parse(`${d}T${String(h).padStart(2,'0')}:00:00-03:00`);
const texto=t=>new Date(t).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const emUso=t=>agenda.ocupado.filter(o=>Date.parse(o.inicio)<=t&&Date.parse(o.fim)>t).length;
function livre(s){
  const f=s+7*DIA+3*36e5;
  const pontos=[s,...agenda.ocupado.map(o=>Date.parse(o.inicio)).filter(t=>t>s&&t<f)];
  return s>Date.now()+12*36e5 && pontos.every(t=>emUso(t)<agenda.total);
}
const dataLocal=t=>new Date(t-3*36e5).toISOString().slice(0,10);
function proximo(){
  for(let i=0;i<=90;i++){
    const d=dataLocal(Date.now()+i*DIA);
    for(const h of HORAS) if(livre(momento(d,h))) return {d,h,t:momento(d,h)};
  }
}
function horarios(){
  const d=$('data').value;
  const ops=d?HORAS.filter(h=>livre(momento(d,h))):[];
  $('hora').innerHTML=ops.length?ops.map(h=>`<option value="${h}">${h}:00</option>`).join(''):'<option value="">Sem horário nesta data</option>';
}
async function carregar(){
  agenda=await rpc('disponibilidade');
  const agora=Math.max(0,agenda.total-emUso(Date.now()));
  const p=proximo();
  $('status').textContent=(agora?`${agora} de ${agenda.total} consoles na base agora. `:'Todos os consoles estão locados agora. ')+(p?`Próxima entrega disponível: ${texto(p.t)}.`:'Sem vagas nos próximos 90 dias.');
  $('data').min=p?p.d:dataLocal(Date.now());
  $('data').max=dataLocal(Date.now()+89*DIA);
  if(p&&!$('data').value) $('data').value=p.d;
  horarios();
}
$('data').onchange=horarios;

function envio(form,fn){
  $(form).onsubmit=async e=>{
    e.preventDefault();
    const b=$(form).querySelector('button');
    b.disabled=true; $('msg').textContent='Enviando...';
    try{ await fn(); }catch(err){ $('msg').textContent=err.message; }
    b.disabled=false;
  };
}
envio('f1',async()=>{
  lead=await rpc('salvar_lead',{p_nome:$('nome').value,p_whatsapp:$('zap').value,p_bairro:$('bairro').value});
  await carregar();
  $('f1').hidden=true; $('f2').hidden=false; $('msg').textContent='';
  $('f2').scrollIntoView({behavior:'smooth'});
});
envio('f2',async()=>{
  const arq=$('doc').files[0];
  if(arq.size>5*1024*1024) throw new Error('O arquivo passa de 5 MB.');
  const caminho=`${crypto.randomUUID()}.${arq.name.split('.').pop().toLowerCase()}`;
  const up=await fetch(`${URL_DB}/storage/v1/object/documentos/${caminho}`,{method:'POST',headers:{...H,'Content-Type':arq.type},body:arq});
  if(!up.ok) throw new Error('Não foi possível enviar o documento. Use JPG, PNG, WEBP ou PDF.');
  const s=await rpc('reservar',{p_lead:lead,p_data:$('data').value,p_hora:+$('hora').value,p_nascimento:$('nasc').value,p_endereco:$('end').value,p_tipo:$('tipo').value,p_doc:caminho,p_assinatura:$('ass').value});
  $('f2').hidden=true;
  $('msg').textContent=`Pedido recebido! Entrega solicitada para ${texto(Date.parse(s))}. Vamos confirmar pelo seu WhatsApp.`;
});

// botão fixo no celular: some quando o formulário está na tela
new IntersectionObserver(([e])=>$('fixo').classList.toggle('some',e.isIntersecting)).observe($('form-reserva'));

// máscara do WhatsApp: (18) 99999-9999
$('zap').inputMode='numeric';
$('zap').oninput=e=>{
  let n=e.target.value.replace(/\D/g,'');
  if(n.length>=13&&n.startsWith('55')) n=n.slice(2); // número colado com +55
  n=n.slice(0,11);
  e.target.value=n.length>7?`(${n.slice(0,2)}) ${n.slice(2,7)}-${n.slice(7)}`:n.length>2?`(${n.slice(0,2)}) ${n.slice(2)}`:n?`(${n}`:'';
  e.target.setCustomValidity(!n||/^[1-9]{2}9\d{8}$/.test(n)?'':'Digite o celular com DDD: (18) 99999-9999');
};
