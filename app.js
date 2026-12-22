'use strict';
/* Treino e Dieta do Hiu - PWA standalone, dados locais (localStorage). */

/* ---------- Contas locais, login e gestão (v17) ----------
   Honestidade de arquitetura: as contas vivem NESTE aparelho/navegador
   (localStorage), sem servidor de contas. A senha nunca é guardada em texto
   puro: só salt + hash PBKDF2-SHA256. Para um amigo testar no celular DELE,
   o admin cadastra o amigo já com idade, altura, peso e foco, e gera um
   LINK de convite clicável (contém login, nome, perfil, metas, salt e hash
   da senha inicial — nunca a senha) para mandar por WhatsApp; o amigo abre
   o link e só entra com login e senha inicial e já cai no plano pronto
   (a troca da senha inicial é pedida, mas pode ser adiada; pode editar o perfil depois). Códigos TREINO1. antigos
   continuam aceitos na tela de login. Os dados de
   cada usuário ficam isolados numa chave própria do localStorage e NÃO
   sincronizam entre aparelhos: sincronização de verdade exige backend com
   banco de dados (fase monetização). */
const AUTH_KEY = 'treino-hiu-auth-v1';
const LEGACY_STORE_KEY = 'treino-dieta-hiu-v1';
const userStoreKey = id => 'treino-dieta-hiu-user-' + id;
const GOAL_LABELS = { perder:'Perder gordura', ganhar:'Ganhar massa muscular', recomposicao:'Recomposição (perder gordura e ganhar massa)', manter:'Manter peso e condicionamento' };
const LEVEL_LABELS = { iniciante:'Iniciante', intermediario:'Intermediário', avancado:'Avançado' };

function loadAuth(){
  try{ const a = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
    if(a && Array.isArray(a.users)) return a; }catch(e){}
  return { users:[], sessionUserId:null };
}
let auth = loadAuth();
let passwordPromptDeferred=false; // adiar a troca da senha inicial nesta sessão não prende o usuário
function saveAuth(){ try{ localStorage.setItem(AUTH_KEY, JSON.stringify(auth)); }catch(e){} }
function currentUser(){ return auth.users.find(u => u.id === auth.sessionUserId && u.active !== false) || null; }
function normalizeUsername(s){ return String(s||'').trim().toLowerCase().replace(/[^a-z0-9._-]/g,''); }
function newId(){ return 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2,8); }
function bytesToB64(bytes){ let s=''; bytes.forEach(b=>{ s+=String.fromCharCode(b); }); return btoa(s); }
function b64ToBytes(b64){ const s=atob(b64); const out=new Uint8Array(s.length); for(let i=0;i<s.length;i++) out[i]=s.charCodeAt(i); return out; }
async function hashPassword(password, saltB64){
  const salt = saltB64 ? b64ToBytes(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name:'PBKDF2', hash:'SHA-256', salt, iterations:120000 }, key, 256);
  return { salt: bytesToB64(salt), hash: bytesToB64(new Uint8Array(bits)) };
}
async function verifyPassword(user, password){
  if(!user || !user.salt || !user.hash) return false;
  const { hash } = await hashPassword(password, user.salt);
  return hash === user.hash;
}
function computeGoals(p){
  const bmr = 10*p.weightKg + 6.25*p.heightCm - 5*p.age + (p.sex === 'f' ? -161 : 5);
  const factor = p.frequency <= 2 ? 1.375 : p.frequency === 3 ? 1.46 : p.frequency === 4 ? 1.55 : 1.64;
  let kcal = bmr * factor;
  if(p.goal === 'perder') kcal -= Math.min(500, kcal * 0.20);
  else if(p.goal === 'ganhar') kcal += Math.min(300, kcal * 0.10);
  else if(p.goal === 'recomposicao') kcal -= Math.min(250, kcal * 0.10);
  kcal = Math.max(1200, Math.round(kcal / 10) * 10);
  const proteinPerKg = p.goal === 'manter' ? 1.6 : p.goal === 'ganhar' ? 1.8 : 2.0;
  return {
    kcal,
    protein: Math.round(p.weightKg * proteinPerKg),
    waterMl: Math.round(p.weightKg * 35 / 100) * 100,
    steps: p.goal === 'perder' || p.goal === 'recomposicao' ? 9000 : 8000
  };
}
function hiuryProfile(){
  return { age:29, heightCm:182, weightKg:93, sex:'m', goal:'recomposicao', level:'intermediario', frequency:4, injury:'Sem lesão; só academia (Gaviões).' };
}
function userGoals(){
  const u = currentUser();
  if(u && u.goals) return u.goals;
  if(u && u.profile) return computeGoals(u.profile);
  return { kcal:2550, protein:185, waterMl:3300, steps:9000 };
}
function firstName(){ const u = currentUser(); return u ? String(u.displayName || u.username).split(' ')[0] : 'Hiu'; }
function isHiury(){ const u = currentUser(); return !!u && u.role === 'admin'; }
function inviteCodeFor(user){
  const payload = { v:2, username:user.username, displayName:user.displayName, salt:user.salt, hash:user.hash,
    profile:user.profile||null, goals:user.goals||null };
  return 'TREINO2.' + btoa(unescape(encodeURIComponent(JSON.stringify(payload)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function parseInvite(code){
  const m = String(code||'').match(/TREINO[12]\.[A-Za-z0-9_-]+/);
  if(!m) throw new Error('Convite inválido. Confira se o link foi copiado inteiro.');
  const clean = m[0];
  const b64 = clean.slice(8).replace(/-/g,'+').replace(/_/g,'/');
  const payload = JSON.parse(decodeURIComponent(escape(atob(b64))));
  if(!payload.username || !payload.salt || !payload.hash) throw new Error('Convite incompleto.');
  return payload;
}
function inviteLinkFor(user){
  const base = location.origin + location.pathname.replace(/index\.html$/,'');
  return base + '#convite=' + inviteCodeFor(user);
}
function inviteMessageFor(user, password){
  return 'Oi, ' + String(user.displayName).split(' ')[0] + '! Te cadastrei no app de treino. Abre este link:\n' +
    inviteLinkFor(user) + '\nLogin: ' + user.username +
    (password ? '\nSenha inicial: ' + password : '\nSenha inicial: a que eu te passar') +
    '\nÉ só entrar com login e senha — teu plano já está pronto. O app vai pedir para você trocar a senha inicial, mas dá para fazer depois.';
}
function sanitizeProfile(p){
  if(!p || typeof p!=='object') return null;
  const profile = {
    age:Number(p.age), heightCm:Number(p.heightCm),
    weightKg:Number(p.weightKg),
    sex:p.sex==='f' ? 'f' : 'm',
    goal:['perder','ganhar','recomposicao','manter'].includes(p.goal) ? p.goal : 'recomposicao',
    level:['iniciante','intermediario','avancado'].includes(p.level) ? p.level : 'iniciante',
    frequency:Math.min(6,Math.max(2,Number(p.frequency)||4)),
    injury:String(p.injury||'').slice(0,200)
  };
  if(!(profile.age>=12&&profile.age<=100)||!(profile.heightCm>=120&&profile.heightCm<=230)||!(profile.weightKg>=35&&profile.weightKg<=300)) return null;
  return profile;
}
function importInvite(payload){
  const username=normalizeUsername(payload.username);
  if(!username) throw new Error('Convite incompleto.');
  const profile=sanitizeProfile(payload.profile);
  const goals=profile ? computeGoals(profile) : null;
  const existing=auth.users.find(u=>u.username===username);
  if(existing){
    // Já existe neste aparelho: atualiza nome/perfil/metas definidos pelo Hiury,
    // mas preserva a senha atual (o amigo pode já ter trocado) e os registros.
    if(payload.displayName) existing.displayName=String(payload.displayName).slice(0,60);
    if(profile){ existing.profile=profile; existing.goals=goals; }
    saveAuth();
    return { user:existing, created:false };
  }
  const user={ id:newId(), displayName:String(payload.displayName||username).slice(0,60), username,
    role:'user', active:true, salt:payload.salt, hash:payload.hash, profile, goals,
    mustChangePassword:true, createdAt:new Date().toISOString() };
  auth.users.push(user); saveAuth();
  return { user, created:true };
}

let GOALS = { kcal: 2550, protein: 185, waterMl: 3300, steps: 9000 };

const DAYS = [
  { id:'seg', label:'1º da fila', title:'Upper A · Força', focus:'Peito, costas, ombros e braços com cargas mais altas', exercises:[
    { id:'supino-reto', name:'Supino reto com barra', sets:4, reps:'6–8', rest:120, pattern:'press', cue:'Pés firmes, escápulas presas no banco; barra desce no meio do peito.', steps:['Deite com olhos sob a barra e pegada um pouco mais larga que os ombros.','Retire a barra e desça controlando até tocar levemente o peito.','Empurre para cima e levemente para trás, sem tirar o quadril do banco.'], alt:'Supino com halteres ou máquina articulada.' },
    { id:'remada-baixa', name:'Remada baixa na polia (triângulo)', sets:4, reps:'8', rest:120, pattern:'row', cue:'Peito aberto; puxe para o umbigo apertando as escápulas, sem jogar o tronco.', steps:['Sente com joelhos levemente flexionados e pegue o triângulo.','Puxe os cotovelos para trás até encostar no abdômen.','Volte devagar até alongar as costas, sem arredondar.'], alt:'Remada máquina ou remada curvada com barra.' },
    { id:'desenvolvimento-halteres', name:'Desenvolvimento com halteres', sets:3, reps:'8–10', rest:90, pattern:'overhead', cue:'Não arqueie a lombar; suba até quase estender os cotovelos.', steps:['Sente com encosto e halteres na altura das orelhas.','Empurre para cima até os halteres quase se tocarem.','Desça controlando até a linha das orelhas.'], alt:'Desenvolvimento na máquina.' },
    { id:'puxada-frontal', name:'Puxada frontal na polia alta', sets:3, reps:'8–10', rest:90, pattern:'pulldown', cue:'Puxe com as costas: cotovelos para baixo e para trás.', steps:['Pegada aberta, peito para cima e leve inclinação para trás.','Puxe a barra até a parte alta do peito.','Suba devagar até alongar as costas, sem soltar os ombros.'], alt:'Barra fixa assistida ou puxada neutra.' },
    { id:'rosca-direta', name:'Rosca direta', sets:2, reps:'10–12', rest:60, pattern:'curl', cue:'Cotovelos colados no corpo; sem balançar o tronco.', steps:['Segure a barra com palmas para cima.','Flexione os cotovelos subindo a barra até o peito.','Desça em 2–3 segundos até quase estender.'], alt:'Rosca com halteres ou no cabo.' },
    { id:'triceps-corda', name:'Tríceps na corda', sets:2, reps:'10–12', rest:60, pattern:'triceps', cue:'Abra a corda no final e trave 1 segundo.', steps:['Cotovelos junto ao corpo e tronco levemente inclinado.','Estenda os braços empurrando a corda para baixo e para fora.','Volte devagar até o antebraço passar um pouco da paralela.'], alt:'Tríceps na barra reta ou máquina.' }
  ]},
  { id:'ter', label:'2º da fila', title:'Lower A · Quadríceps', focus:'Pernas com foco em quadríceps e panturrilha', exercises:[
    { id:'agachamento-livre', name:'Agachamento livre com barra', sets:4, reps:'6–8', rest:150, pattern:'squat', cue:'Joelhos acompanham a ponta dos pés; peito aberto o tempo todo.', steps:['Pés na largura dos ombros, pontas levemente para fora.','Desça empurrando o quadril para trás e os joelhos para fora.','Suba empurrando o chão, sem deixar os joelhos caírem para dentro.'], alt:'Agachamento no smith ou hack machine.' },
    { id:'leg-press', name:'Leg press 45°', sets:3, reps:'10', rest:120, pattern:'legpress', cue:'Não trave os joelhos e não tire o quadril do banco.', steps:['Pés no meio da plataforma, largura dos ombros.','Desça até cerca de 90° de joelho, controlando.','Empurre sem estender totalmente os joelhos.'], alt:'Agachamento goblet ou cadeira extensora.' },
    { id:'cadeira-extensora', name:'Cadeira extensora', sets:3, reps:'12', rest:75, pattern:'kneeext', cue:'Segure 1 segundo no topo apertando o quadríceps.', steps:['Ajuste o encosto e o rolo logo acima do tornozelo.','Estenda os joelhos até quase travar.','Desça devagar sem deixar o peso bater.'], alt:'Afundo ou leg press com pés baixos.' },
    { id:'agachamento-bulgaro', name:'Agachamento búlgaro com halteres', sets:2, reps:'10 por perna', rest:90, pattern:'lunge', cue:'Tronco levemente inclinado; joelho da frente acompanha a ponta do pé.', steps:['Apoie o peito do pé de trás no banco e segure os halteres ao lado do corpo.','Desça até a coxa da frente ficar perto da paralela.','Empurre com a perna da frente para subir, sem impulsionar com a de trás.'], alt:'Afundo com halteres ou leg press unilateral.' },
    { id:'panturrilha-pe', name:'Panturrilha em pé', sets:4, reps:'12–15', rest:60, pattern:'calf', cue:'Amplitude total: alongue embaixo e aperte em cima.', steps:['Pontas dos pés no degrau, calcanhares livres.','Desça devagar até alongar bem.','Suba o máximo que conseguir e segure 1 segundo.'], alt:'Panturrilha no leg press.' },
    { id:'prancha', name:'Prancha abdominal', sets:3, reps:'40s', rest:60, pattern:'plank', cue:'Corpo em linha reta; aperte glúteos e abdômen.', steps:['Antebraços no chão, cotovelos sob os ombros.','Estenda as pernas e alinhe cabeça, costas e calcanhares.','Respire curto sem deixar o quadril cair.'], alt:'Prancha com joelhos apoiados.' }
  ]},
  { id:'qui', label:'3º da fila', title:'Upper B · Hipertrofia', focus:'Volume para peito, costas, ombros e braços', exercises:[
    { id:'supino-inclinado', name:'Supino inclinado com halteres', sets:3, reps:'10', rest:90, pattern:'press', cue:'Banco a 30–45°; halteres descem ao lado do peito alto.', steps:['Sente no banco inclinado com halteres sobre as coxas.','Suba os halteres e empurre até quase estender.','Desça controlando até sentir alongar o peito.'], alt:'Supino inclinado na máquina ou smith.' },
    { id:'remada-unilateral-maquina', name:'Remada unilateral na máquina', sets:3, reps:'12 por lado', rest:90, pattern:'row', cue:'Aperte a escápula no final, sem girar o tronco.', steps:['Ajuste o banco e apoie o peito, pegada neutra.','Puxe o cotovelo para trás até passar do tronco.','Volte devagar até alongar as costas e troque de lado.'], alt:'Remada baixa no cabo ou unilateral com halter.' },
    { id:'crucifixo-maquina', name:'Crucifixo na máquina (peck deck)', sets:3, reps:'12–15', rest:75, pattern:'fly', cue:'Cotovelos levemente flexionados; pense em abraçar, não em empurrar.', steps:['Ajuste o banco com as mãos na altura do peito.','Feche os braços à frente apertando o peito.','Abra devagar até alongar sem forçar o ombro.'], alt:'Crucifixo no cabo ou com halteres.' },
    { id:'elevacao-lateral', name:'Elevação lateral', sets:3, reps:'15', rest:60, pattern:'lateral', cue:'Suba até a linha dos ombros, cotovelos levemente flexionados.', steps:['Halteres ao lado do corpo, tronco firme.','Eleve os braços para os lados guiando pelos cotovelos.','Desça em 2–3 segundos sem balançar.'], alt:'Elevação lateral no cabo ou máquina.' },
    { id:'rosca-martelo', name:'Rosca martelo', sets:3, reps:'12', rest:60, pattern:'curl', cue:'Pegada neutra o tempo todo, sem girar o punho.', steps:['Segure os halteres com palmas voltadas uma para a outra.','Flexione os cotovelos subindo os halteres.','Desça controlando até quase estender.'], alt:'Rosca na corda no cabo.' },
    { id:'triceps-testa', name:'Tríceps testa', sets:3, reps:'12', rest:60, pattern:'triceps', cue:'Cotovelos apontando para cima e parados; só o antebraço mexe.', steps:['Deite segurando a barra/halteres acima do peito.','Flexione os cotovelos descendo até perto da testa.','Estenda de volta sem abrir os cotovelos.'], alt:'Tríceps na corda ou francês sentado.' },
    { id:'face-pull', name:'Face pull no cabo', sets:2, reps:'15', rest:60, pattern:'row', cue:'Puxe para o rosto com cotovelos altos; ótimo para postura.', steps:['Corda na altura do rosto, pegada por cima.','Puxe separando as mãos em direção às orelhas.','Volte devagar mantendo os ombros longe das orelhas.'], alt:'Crucifixo inverso na máquina.' }
  ]},
  { id:'sex', label:'4º da fila', title:'Lower B · Glúteos/posterior', focus:'Posterior, glúteos, panturrilha e cardio', exercises:[
    { id:'terra-romeno', name:'Terra romeno com barra', sets:4, reps:'8', rest:150, pattern:'hinge', cue:'Quadril vai para trás; barra colada nas pernas o tempo todo.', steps:['Segure a barra na largura dos ombros, joelhos levemente flexionados.','Empurre o quadril para trás descendo a barra rente às coxas.','Quando alongar o posterior, empurre o quadril para frente para subir.'], alt:'Terra romeno com halteres ou stiff na máquina.' },
    { id:'hip-thrust', name:'Hip thrust com barra (elevação pélvica)', sets:3, reps:'10', rest:120, pattern:'hipthrust', cue:'Queixo recolhido e aperto de glúteo por 1 segundo no topo.', steps:['Costas apoiadas no banco, barra sobre o quadril com proteção.','Empurre pelos calcanhares até o tronco alinhar com as coxas.','Desça controlando sem relaxar totalmente embaixo.'], alt:'Elevação pélvica na máquina ou ponte de glúteo.' },
    { id:'mesa-flexora', name:'Mesa flexora', sets:3, reps:'12', rest:75, pattern:'legcurl', cue:'Quadril colado no banco; sem levantar o bumbum.', steps:['Ajuste o rolo logo acima dos calcanhares.','Flexione os joelhos trazendo o rolo em direção ao glúteo.','Volte devagar até quase estender.'], alt:'Cadeira flexora ou flexora em pé.' },
    { id:'cadeira-abdutora', name:'Cadeira abdutora', sets:2, reps:'15', rest:60, pattern:'abduction', cue:'Tronco levemente inclinado à frente aumenta o trabalho do glúteo.', steps:['Sente com as costas apoiadas e pés nos suportes.','Abra as pernas empurrando os joelhos para fora.','Volte devagar sem deixar o peso bater.'], alt:'Abdução no cabo ou com mini-band.' },
    { id:'panturrilha-sentado', name:'Panturrilha sentado', sets:3, reps:'15', rest:60, pattern:'calf', cue:'Pausa embaixo alongando e em cima apertando.', steps:['Joelhos sob a almofada, pontas dos pés no apoio.','Desça os calcanhares até alongar.','Suba o máximo e segure 1 segundo.'], alt:'Panturrilha em pé ou no leg press.' }
  ]}
];

/* Aquecimento específico do dia (sempre o primeiro bloco) + cardio final fixo. */
const WARMUPS = {
  seg:{title:'Aquecimento · membros superiores (peito, costas e ombros)', items:[
    'Geral leve: 3–5 min de esteira ou bike em ritmo leve (dá pra conversar), sem inclinação alta.',
    'Mobilidade de ombro: círculos de braço 10x para cada lado + rotação externa com elástico/cabo leve 2×12.',
    'Ativação das costas: face pull leve ou remada no cabo bem leve 2×12, apertando as escápulas.',
    'Série de aquecimento do supino reto: 1×12 só com a barra, 1×8 com ~50% da carga de trabalho e 1×4 com ~70%, descansando 60s entre elas.']},
  ter:{title:'Aquecimento · membros inferiores (quadríceps)', items:[
    'Geral leve: 3–5 min de esteira ou bike em ritmo leve (dá pra conversar).',
    'Mobilidade: agachamento só com peso do corpo 2×10 descendo até onde for confortável + mobilidade de tornozelo encostando o joelho na parede 8x por lado.',
    'Ativação: cadeira extensora bem leve 1×15 ou ponte de glúteo 2×12.',
    'Série de aquecimento do agachamento livre: 1×10 só com a barra, 1×6 com ~50% da carga de trabalho e 1×3 com ~70%, descansando 60–90s entre elas.']},
  qui:{title:'Aquecimento · membros superiores (volume)', items:[
    'Geral leve: 3–5 min de esteira ou bike em ritmo leve (dá pra conversar), sem inclinação alta.',
    'Mobilidade de ombro: círculos de braço 10x para cada lado + rotação externa com elástico/cabo leve 2×12.',
    'Ativação: crucifixo na máquina bem leve 1×15 + elevação lateral com halteres leves 1×12.',
    'Série de aquecimento do supino inclinado: 1×12 com halteres bem leves, 1×8 com ~50% da carga de trabalho e 1×4 com ~70%, descansando 60s entre elas.']},
  sex:{title:'Aquecimento · glúteos e posterior', items:[
    'Geral leve: 3–5 min de esteira ou bike em ritmo leve (dá pra conversar).',
    'Mobilidade de quadril: 90/90 sentado 6x por lado + agachamento com peso do corpo 1×10.',
    'Ativação de glúteo: ponte de glúteo 2×12 apertando 1s no topo + abdução com mini-band ou cadeira abdutora leve 1×15.',
    'Série de aquecimento do terra romeno: 1×10 só com a barra, 1×6 com ~50% da carga de trabalho e 1×3 com ~70%, descansando 60–90s entre elas.']}
};
const CARDIO = { id:'esteira-inclinada', name:'Cardio final · Esteira 15–20 min (regra: todo treino)' };

const MEALS_BASE = [
  { id:'cafe', name:'Café da manhã', desc:'Ex.: 3 ovos mexidos + 2 fatias de pão integral ou tapioca + fruta + café.', kcal:600, protein:38 },
  { id:'almoco', name:'Almoço na empresa', desc:'Frango (porção generosa) + feijão macassar + arroz moderado + salada/legumes se tiver. Evite repetir só o arroz.', kcal:800, protein:62 },
  { id:'lanche', name:'Lanche da tarde / pós-treino', desc:'Ex.: iogurte grego ou whey + banana/aveia, ou sanduíche de frango/atum.', kcal:500, protein:42 },
  { id:'jantar', name:'Jantar', desc:'Ex.: frango, peixe ou ovos + arroz/batata em porção moderada + legumes.', kcal:650, protein:43 },
  { id:'ceia', name:'Ceia (opcional)', desc:'Ex.: leite, iogurte ou queijo cottage. Use como troca de parte do lanche/jantar, ou só se ainda faltar proteína no dia.', kcal:150, protein:12 }
];

function userMeals(){
  const g=userGoals();
  const baseKcal=MEALS_BASE.reduce((a,m)=>a+m.kcal,0), baseProtein=MEALS_BASE.reduce((a,m)=>a+m.protein,0);
  return MEALS_BASE.map(m=>{
    let desc=m.desc, name=m.name;
    if(!isHiury() && m.id==='almoco'){ name='Almoço'; desc='Proteína generosa (frango, carne, peixe ou ovos) + feijão + arroz moderado + salada/legumes se tiver.'; }
    return Object.assign({},m,{name:name,desc:desc,
      kcal:Math.round(m.kcal/baseKcal*g.kcal/10)*10,
      protein:Math.max(5,Math.round(m.protein/baseProtein*g.protein))});
  });
}

/* ---------- Estado local ---------- */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function ensureQueue(st){
  if(!st.queue || typeof st.queue!=='object') st.queue={nextIndex:0,history:[],postponements:[]};
  if(!Number.isInteger(st.queue.nextIndex) || st.queue.nextIndex<0 || st.queue.nextIndex>=DAYS.length) st.queue.nextIndex=0;
  if(!Array.isArray(st.queue.history)) st.queue.history=[];
  if(!Array.isArray(st.queue.postponements)) st.queue.postponements=[];
  return st;
}
function defaultState(){
  const u=currentUser();
  const kg=u && u.profile ? u.profile.weightKg : null;
  return ensureQueue({sets:{},days:{},weights:kg?[{date:todayISO(),kg:kg,waist:null}]:[]});
}
function loadState(){
  const u=currentUser();
  if(!u) return ensureQueue({sets:{},days:{},weights:[]});
  try{ const raw=localStorage.getItem(userStoreKey(u.id)); if(raw) return ensureQueue(Object.assign({sets:{},days:{},weights:[]},JSON.parse(raw))); }catch(e){}
  return defaultState();
}
let state=loadState();
function saveState(){ const u=currentUser(); if(!u) return; try{ localStorage.setItem(userStoreKey(u.id),JSON.stringify(state)); }catch(e){} }
function dayState(date){ if(!state.days[date]) state.days[date]={meals:{},waterMl:0,steps:0}; const d=state.days[date]; if(!d.meals)d.meals={}; if(!d.warmup)d.warmup={}; if(d.cardioDone===undefined)d.cardioDone=false; if(d.cardioMin===undefined)d.cardioMin=''; return d; }

/* ---------- Demonstracoes animadas proprias (SVG) ---------- */
function demoSVG(pattern,name){
  const bar='<rect class="weight" x="118" y="34" width="164" height="10" rx="5"/><rect class="weight" x="104" y="22" width="14" height="34" rx="4"/><rect class="weight" x="282" y="22" width="14" height="34" rx="4"/>';
  const dumbbells='<circle class="weight" cx="118" cy="48" r="17"/><circle class="weight" cx="282" cy="48" r="17"/>';
  const scenes={
    press:'<line class="machine" x1="90" y1="168" x2="310" y2="168"/><g class="move">'+bar+'<line class="fig" x1="150" y1="160" x2="150" y2="52"/><line class="fig" x1="250" y1="160" x2="250" y2="52"/></g><circle class="head" cx="200" cy="150" r="15"/><line class="fig" x1="200" y1="162" x2="200" y2="196"/>',
    row:'<circle class="head" cx="150" cy="72" r="16"/><line class="fig" x1="162" y1="84" x2="225" y2="118"/><line class="fig" x1="225" y1="118" x2="215" y2="196"/><line class="fig" x1="225" y1="118" x2="262" y2="196"/><g class="move"><line class="fig" x1="178" y1="98" x2="190" y2="152"/>'+bar.replace('118','112').replace('282','276')+'</g>',
    overhead:'<circle class="head" cx="200" cy="88" r="16"/><line class="fig" x1="200" y1="104" x2="200" y2="158"/><line class="fig" x1="200" y1="158" x2="172" y2="205"/><line class="fig" x1="200" y1="158" x2="228" y2="205"/><g class="move"><line class="fig" x1="200" y1="112" x2="140" y2="62"/><line class="fig" x1="200" y1="112" x2="260" y2="62"/>'+dumbbells+'</g>',
    pulldown:'<line class="machine" x1="110" y1="24" x2="290" y2="24"/><g class="move">'+bar+'</g><circle class="head" cx="200" cy="108" r="16"/><line class="fig" x1="200" y1="124" x2="200" y2="168"/><line class="fig" x1="200" y1="168" x2="160" y2="198"/><line class="fig" x1="200" y1="168" x2="240" y2="198"/><line class="fig" x1="200" y1="132" x2="140" y2="72"/><line class="fig" x1="200" y1="132" x2="260" y2="72"/>',
    curl:'<circle class="head" cx="200" cy="62" r="16"/><line class="fig" x1="200" y1="78" x2="200" y2="140"/><line class="fig" x1="200" y1="140" x2="174" y2="205"/><line class="fig" x1="200" y1="140" x2="226" y2="205"/><g class="move"><line class="fig" x1="200" y1="90" x2="150" y2="128"/><line class="fig" x1="200" y1="90" x2="250" y2="128"/><circle class="weight" cx="145" cy="140" r="15"/><circle class="weight" cx="255" cy="140" r="15"/></g>',
    triceps:'<line class="machine" x1="300" y1="20" x2="300" y2="150"/><circle class="head" cx="185" cy="66" r="16"/><line class="fig" x1="190" y1="82" x2="200" y2="142"/><line class="fig" x1="200" y1="142" x2="174" y2="205"/><line class="fig" x1="200" y1="142" x2="228" y2="205"/><g class="move"><line class="fig" x1="194" y1="94" x2="252" y2="128"/><line class="machine" x1="252" y1="128" x2="300" y2="70"/></g>',
    squat:'<g class="move-slow"><circle class="head" cx="200" cy="48" r="16"/>'+bar+'<line class="fig" x1="200" y1="64" x2="200" y2="122"/><line class="fig" x1="200" y1="122" x2="158" y2="158"/><line class="fig" x1="158" y1="158" x2="158" y2="205"/><line class="fig" x1="200" y1="122" x2="242" y2="158"/><line class="fig" x1="242" y1="158" x2="242" y2="205"/></g>',
    legpress:'<line class="machine" x1="96" y1="190" x2="300" y2="70"/><g class="move"><rect class="weight" x="238" y="52" width="70" height="16" rx="6" transform="rotate(-30 273 60)"/><line class="fig" x1="150" y1="168" x2="215" y2="128"/><line class="fig" x1="215" y1="128" x2="262" y2="92"/></g><circle class="head" cx="128" cy="150" r="15"/>',
    kneeext:'<line class="machine" x1="120" y1="150" x2="210" y2="150"/><circle class="head" cx="150" cy="76" r="16"/><line class="fig" x1="150" y1="92" x2="152" y2="148"/><line class="fig" x1="152" y1="148" x2="222" y2="148"/><g class="move"><line class="fig" x1="222" y1="148" x2="292" y2="128"/><circle class="weight" cx="298" cy="126" r="13"/></g>',
    lunge:'<g class="move-slow"><circle class="head" cx="200" cy="52" r="16"/><line class="fig" x1="200" y1="68" x2="200" y2="124"/><line class="fig" x1="200" y1="124" x2="150" y2="160"/><line class="fig" x1="150" y1="160" x2="150" y2="205"/><line class="fig" x1="200" y1="124" x2="262" y2="168"/><line class="fig" x1="262" y1="168" x2="292" y2="205"/><circle class="weight" cx="158" cy="132" r="13"/><circle class="weight" cx="242" cy="132" r="13"/></g>',
    calf:'<line class="machine" x1="120" y1="198" x2="280" y2="198"/><g class="bob"><circle class="head" cx="200" cy="52" r="16"/><line class="fig" x1="200" y1="68" x2="200" y2="132"/><line class="fig" x1="200" y1="132" x2="178" y2="190"/><line class="fig" x1="200" y1="132" x2="222" y2="190"/></g>',
    plank:'<circle class="head" cx="105" cy="118" r="15"/><line class="fig" x1="118" y1="128" x2="292" y2="168"/><line class="fig" x1="132" y1="132" x2="132" y2="190"/><line class="fig" x1="292" y1="168" x2="318" y2="198"/><g class="bob"><line class="fig" x1="170" y1="140" x2="230" y2="152"/></g>',
    fly:'<circle class="head" cx="200" cy="74" r="16"/><line class="fig" x1="200" y1="90" x2="200" y2="152"/><line class="fig" x1="200" y1="152" x2="168" y2="198"/><line class="fig" x1="200" y1="152" x2="232" y2="198"/><g class="move"><line class="fig" x1="200" y1="102" x2="118" y2="92"/><line class="fig" x1="200" y1="102" x2="282" y2="92"/><circle class="weight" cx="112" cy="92" r="13"/><circle class="weight" cx="288" cy="92" r="13"/></g>',
    lateral:'<circle class="head" cx="200" cy="62" r="16"/><line class="fig" x1="200" y1="78" x2="200" y2="142"/><line class="fig" x1="200" y1="142" x2="174" y2="205"/><line class="fig" x1="200" y1="142" x2="226" y2="205"/><g class="move"><line class="fig" x1="200" y1="92" x2="112" y2="104"/><line class="fig" x1="200" y1="92" x2="288" y2="104"/><circle class="weight" cx="104" cy="106" r="13"/><circle class="weight" cx="296" cy="106" r="13"/></g>',
    hinge:'<circle class="head" cx="138" cy="66" r="16"/><line class="fig" x1="150" y1="78" x2="222" y2="112"/><line class="fig" x1="222" y1="112" x2="214" y2="205"/><line class="fig" x1="222" y1="112" x2="254" y2="205"/><g class="move-slow"><line class="fig" x1="168" y1="90" x2="176" y2="150"/>'+bar.replace('y="34"','y="150"').replace('y="22"','y="138"').replace('y="22"','y="138"')+'</g>',
    hipthrust:'<line class="machine" x1="82" y1="150" x2="170" y2="150"/><circle class="head" cx="112" cy="104" r="15"/><g class="move"><line class="fig" x1="124" y1="116" x2="218" y2="140"/><rect class="weight" x="196" y="122" width="58" height="13" rx="6"/></g><line class="fig" x1="218" y1="140" x2="262" y2="168"/><line class="fig" x1="262" y1="168" x2="262" y2="205"/>',
    legcurl:'<line class="machine" x1="90" y1="150" x2="250" y2="150"/><circle class="head" cx="105" cy="128" r="15"/><line class="fig" x1="120" y1="138" x2="220" y2="148"/><g class="move"><line class="fig" x1="220" y1="148" x2="292" y2="104"/><circle class="weight" cx="298" cy="100" r="13"/></g>',
    abduction:'<circle class="head" cx="200" cy="66" r="16"/><line class="fig" x1="200" y1="82" x2="200" y2="138"/><g class="move"><line class="fig" x1="200" y1="138" x2="128" y2="172"/><line class="fig" x1="200" y1="138" x2="272" y2="172"/></g><line class="fig" x1="128" y1="172" x2="128" y2="205"/><line class="fig" x1="272" y1="172" x2="272" y2="205"/>',
    walk:'<line class="machine" x1="70" y1="196" x2="330" y2="150"/><g class="bob"><circle class="head" cx="200" cy="56" r="16"/><line class="fig" x1="200" y1="72" x2="206" y2="128"/><line class="fig" x1="206" y1="128" x2="168" y2="172"/><line class="fig" x1="206" y1="128" x2="248" y2="162"/><line class="fig" x1="202" y1="86" x2="160" y2="118"/><line class="fig" x1="202" y1="86" x2="246" y2="108"/></g>'
  };
  const body=scenes[pattern]||scenes.press;
  return '<figure class="demo"><svg viewBox="0 0 400 225" role="img" aria-label="Demonstracao animada: '+name+'"><line class="floor" x1="55" y1="208" x2="345" y2="208"/>'+body+'</svg><figcaption>Demonstração animada do movimento · siga o passo a passo abaixo</figcaption></figure>';
}


/* ---------- Videos reais incorporados (offline) ---------- */
/* Arquivo de video por exercicio: nome versionado quando a midia e trocada, para furar o cache-first do SW. */
const VIDEO_FILE = id => id === 'esteira-inclinada' ? 'esteira-real-v9' : id;
const VIDEO_CREDIT = id =>
  id === 'cadeira-extensora'
    ? 'Vídeo incorporado no app. Fonte: Wikimedia Commons, domínio público.'
    : id === 'esteira-inclinada'
      ? 'Vídeo real incorporado no app (toca aqui dentro, em loop). Fonte: Mixkit, “People running on treadmills at the gym”, licença gratuita Mixkit Stock Video.'
      : ['prancha','crucifixo-maquina','terra-romeno'].includes(id)
        ? 'Vídeo incorporado no app, gerado para esta ficha.'
      : 'Vídeo incorporado no app (toca aqui dentro, em loop). Fonte: biblioteca livre wger.de, autor Goulart, licença CC-BY-SA 4.0.';
function exerciseVideo(ex){
  return '<figure class="demo"><video class="exercise-video" data-video="'+ex.id+'" muted loop playsinline controls preload="none" aria-label="Vídeo de execução: '+ex.name+'"></video>'+
    '<figcaption>'+VIDEO_CREDIT(ex.id)+'</figcaption></figure>';
}
const videoBlobCache={};
async function loadVideoBlob(id){
  if(videoBlobCache[id]) return videoBlobCache[id];
  const res=await fetch('videos/'+VIDEO_FILE(id)+'.mp4.b64');
  const b64=(await res.text()).trim();
  const bin=atob(b64); const bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
  const url=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));
  videoBlobCache[id]=url; return url;
}
function wireVideos(){
  document.querySelectorAll('details.exercise').forEach(d=>{
    const v=d.querySelector('video.exercise-video'); if(!v) return;
    const sync=async()=>{
      if(d.open){ if(!v.src){ try{ v.src=await loadVideoBlob(v.dataset.video); }catch(e){} } v.play().catch(()=>{}); }
      else if(!v.paused) v.pause();
    };
    d.addEventListener('toggle',sync); sync();
  });
}

/* ---------- Treino ---------- */
let selectedDay=DAYS[state.queue.nextIndex].id;
let queueNotice='';
const $=s=>document.querySelector(s);

function exSets(ex){
  const u=currentUser(); const level=u && u.profile ? u.profile.level : 'intermediario';
  if(level==='iniciante') return Math.max(2, ex.sets-1);
  if(level==='avancado') return ex.sets+1;
  return ex.sets;
}
function previousLoad(exId){
  const keys=Object.keys(state.sets).filter(k=>k.includes('|'+exId+'|')).sort().reverse();
  for(const k of keys){ const v=state.sets[k]; if(v && v.load) return v.load; }
  return null;
}

/* ---------- Fila de treinos (sem dia fixo, vale os 7 dias) ---------- */
function nextDay(){ return DAYS[state.queue.nextIndex]; }
function queueOrder(){ return DAYS.map((_,i)=>DAYS[(state.queue.nextIndex+i)%DAYS.length]); }
function isoOf(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function markDone(){
  const day=nextDay(); const now=new Date();
  state.queue.history.push({dayId:day.id,title:day.title,date:todayISO(),completedAt:now.toISOString()});
  state.queue.nextIndex=(state.queue.nextIndex+1)%DAYS.length;
  selectedDay=nextDay().id;
  queueNotice='Feito: '+day.title+'. Próximo: '+nextDay().title+'.';
  saveState(); renderWorkout(); window.scrollTo({top:0,behavior:'smooth'});
  if(navigator.vibrate) navigator.vibrate([80,40,80]);
}
function postpone(){
  const day=nextDay(); const date=todayISO();
  if(!state.queue.postponements.some(p=>p.dayId===day.id && p.date===date)){
    state.queue.postponements.push({dayId:day.id,title:day.title,date:date,at:new Date().toISOString()});
  }
  selectedDay=day.id;
  queueNotice='Sem problema: '+day.title+' continua sendo o próximo treino.';
  saveState(); renderWorkout(); window.scrollTo({top:0,behavior:'smooth'});
}
function undoDone(){
  const last=state.queue.history.pop(); if(!last) return;
  const idx=DAYS.findIndex(d=>d.id===last.dayId);
  if(idx>=0) state.queue.nextIndex=idx;
  selectedDay=nextDay().id;
  queueNotice='↩️ Desfeito: '+last.title+' voltou a ser o próximo treino da fila.';
  saveState(); renderWorkout(); window.scrollTo({top:0,behavior:'smooth'});
}
function makeNext(dayId){
  const idx=DAYS.findIndex(d=>d.id===dayId); if(idx<0) return;
  state.queue.nextIndex=idx; selectedDay=dayId;
  queueNotice='🔀 Próximo treino trocado manualmente para: '+nextDay().title+'. A fila segue a partir dele.';
  saveState(); renderWorkout();
}
/* ---------- Feriados: Brasil + Pernambuco + Recife (offline, calculado) ----------
   Fontes: Leis federais 662/1949, 6.802/1980, 9.093/1995 e 14.759/2023;
   Lei Estadual PE 16.241/2017 art.49 (Data Magna, 6/3);
   Lei Municipal do Recife 9.777/1967 (Sao Joao 24/6, N. Sra. do Carmo 16/7,
   N. Sra. da Conceicao 8/12; Sexta-feira Santa tambem municipal, ja e nacional).
   Carnaval, Quarta de Cinzas e Corpus Christi: ponto facultativo federal,
   NAO feriado nacional nem municipal no Recife. Datas moveis pelo calculo
   da Pascoa (computus), valido para qualquer ano. */
function easterSunday(year){
  const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,
    f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,
    i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),
    month=Math.floor((h+l-7*m+114)/31),day=((h+l-7*m+114)%31)+1;
  return new Date(year,month-1,day);
}
function addDays(d,n){ const x=new Date(d.getFullYear(),d.getMonth(),d.getDate()); x.setDate(x.getDate()+n); return x; }
function holidaysOfYear(year){
  const easter=easterSunday(year);
  const list=[];
  const add=(date,name,scope)=>list.push({date:isoOf(date),name:name,scope:scope});
  const fixed=(m,d,name,scope)=>add(new Date(year,m-1,d),name,scope);
  fixed(1,1,'Confraternização Universal','Nacional');
  add(addDays(easter,-48),'Carnaval (segunda-feira)','Ponto facultativo');
  add(addDays(easter,-47),'Carnaval (terça-feira)','Ponto facultativo');
  add(addDays(easter,-46),'Quarta-feira de Cinzas (até 14h)','Ponto facultativo');
  fixed(3,6,'Data Magna de Pernambuco','PE');
  add(addDays(easter,-2),'Sexta-feira Santa (Paixão de Cristo)','Nacional');
  fixed(4,21,'Tiradentes','Nacional');
  fixed(5,1,'Dia do Trabalho','Nacional');
  add(addDays(easter,60),'Corpus Christi','Ponto facultativo');
  fixed(6,24,'São João','Recife');
  fixed(7,16,'Nossa Senhora do Carmo (padroeira do Recife)','Recife');
  fixed(9,7,'Independência do Brasil','Nacional');
  fixed(10,12,'Nossa Senhora Aparecida','Nacional');
  fixed(11,2,'Finados','Nacional');
  fixed(11,15,'Proclamação da República','Nacional');
  fixed(11,20,'Dia Nacional de Zumbi e da Consciência Negra','Nacional');
  fixed(12,8,'Nossa Senhora da Conceição','Recife');
  fixed(12,25,'Natal','Nacional');
  return list.sort((x,y)=>x.date.localeCompare(y.date));
}
const holidayCache={};
function holidaysOn(iso){
  const year=Number(iso.slice(0,4));
  if(!holidayCache[year]) holidayCache[year]=holidaysOfYear(year);
  return holidayCache[year].filter(h=>h.date===iso);
}
function holidayBadge(h){
  const cls=h.scope==='Ponto facultativo'?'hol-fac':h.scope==='Recife'?'hol-rec':h.scope==='PE'?'hol-pe':'hol-nac';
  return '<div class="hol '+cls+'">🎉 '+h.name+' <span>· '+h.scope+'</span></div>';
}
let calCursor=null; // {year, month0}
function calendarHtml(){
  const now=new Date();
  if(!calCursor) calCursor={year:now.getFullYear(),month:now.getMonth()};
  const {year,month}=calCursor;
  const monthName=new Date(year,month,1).toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
  const firstDow=(new Date(year,month,1).getDay()+6)%7;
  const daysInMonth=new Date(year,month+1,0).getDate();
  const heads=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(d=>'<div class="cal-head">'+d+'</div>').join('');
  let cells='';
  for(let i=0;i<firstDow;i++) cells+='<div class="cal-day empty-cell"></div>';
  for(let d=1;d<=daysInMonth;d++){
    const iso=isoOf(new Date(year,month,d));
    const hols=holidaysOn(iso);
    const done=state.queue.history.filter(h=>h.date===iso);
    const post=state.queue.postponements.filter(p=>p.date===iso);
    cells+='<div class="cal-day'+(iso===todayISO()?' today':'')+(hols.length?' holiday':'')+'"><strong>'+d+'</strong>'+
      hols.map(holidayBadge).join('')+
      done.map(h=>'<div class="done">✅ '+h.title+'</div>').join('')+
      post.map(p=>'<div class="post">⏭️ '+p.title+'</div>').join('')+'</div>';
  }
  const monthHols=holidaysOfYear(year).filter(h=>Number(h.date.slice(5,7))===month+1);
  const listHtml=monthHols.length?monthHols.map(h=>'<div class="hol-line"><strong>'+h.date.slice(8,10)+'/'+h.date.slice(5,7)+'</strong> '+h.name+' <span class="muted">· '+h.scope+'</span></div>').join(''):'<p class="muted">Nenhum feriado neste mês.</p>';
  return '<details class="panel-fold"><summary><span>Calendário</span><small>feriados BR · PE · Recife</small></summary><div class="fold-body">'+
    ''+
    '<div class="cal-nav"><button type="button" class="btn-ghost" data-cal-prev>‹ Mês anterior</button><strong class="cal-title">'+monthName+'</strong><button type="button" class="btn-ghost" data-cal-next>Próximo mês ›</button></div>'+
    '<div class="cal-grid">'+heads+cells+'</div>'+
    '<h3 class="fold-h">Feriados do mês</h3>'+listHtml+'</div></details>';
}
function wireCalendar(){
  const prev=document.querySelector('[data-cal-prev]'), next=document.querySelector('[data-cal-next]');
  if(prev) prev.addEventListener('click',()=>{ window._calOpen=true; calCursor.month--; if(calCursor.month<0){calCursor.month=11;calCursor.year--;} renderWorkout(); });
  if(next) next.addEventListener('click',()=>{ window._calOpen=true; calCursor.month++; if(calCursor.month>11){calCursor.month=0;calCursor.year++;} renderWorkout(); });
}
function weekHtml(){
  const now=new Date(); const monday=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const dow=(now.getDay()+6)%7; monday.setDate(monday.getDate()-dow);
  const names=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
  const cells=names.map((name,i)=>{
    const d=new Date(monday.getFullYear(),monday.getMonth(),monday.getDate()+i);
    const iso=isoOf(d);
    const done=state.queue.history.filter(h=>h.date===iso);
    const post=state.queue.postponements.filter(p=>p.date===iso);
    const hols=holidaysOn(iso);
    let inner=hols.map(holidayBadge).join('');
    if(done.length) inner+=done.map(h=>'<div class="done">✅ '+h.title+'</div>').join('');
    if(post.length) inner+=post.map(p=>'<div class="post">⏭️ adiado: '+p.title+'</div>').join('');
    if(!inner) inner='<div class="empty">—</div>';
    return '<div class="week-day'+(iso===todayISO()?' today':'')+(hols.length?' holiday':'')+'"><strong>'+name+' '+String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+(iso===todayISO()?' · hoje':'')+'</strong>'+inner+'</div>';
  }).join('');
  const order=queueOrder().map((d,i)=>'<span class="'+(i===0?'next':'')+'">'+(i===0?'▶ próximo: ':'depois: ')+d.title+'</span>').join('');
  return '<details class="panel-fold"><summary><span>Sua semana</span><small>seg a dom · feriados</small></summary><div class="fold-body">'+
    ''+
    '<div class="week-grid">'+cells+'</div>'+
    '<h3 style="margin:16px 0 0">Ordem projetada da fila</h3><div class="queue-order">'+order+'</div>'+
    '</div></details>';
}
function queueActionsHtml(){
  const day=nextDay(); const last=state.queue.history[state.queue.history.length-1];
  const viewingOther=selectedDay!==day.id;
  return '<div class="queue-actions">'+
    ''+
    (queueNotice?'<p class="cue" style="margin:0">'+queueNotice+'</p>':'')+
    (viewingOther?'<p class="cue" style="margin:0">Você está só <strong>vendo</strong> outro treino da fila. O próximo continua sendo <strong>'+day.title+'</strong>.</p>':'')+
    '<div class="row"><button type="button" class="btn-done" data-queue-done>Concluir treino</button>'+
    '<button type="button" class="btn-postpone" data-queue-postpone>Não foi hoje</button></div>'+
    '<div class="row">'+(last?'<button type="button" class="btn-ghost" data-queue-undo>↩️ Desfazer última conclusão ('+last.title+')</button>':'')+
    (viewingOther?'<button type="button" class="btn-ghost" data-queue-make-next="'+selectedDay+'">🔀 Fazer o treino que estou vendo ser o próximo</button>':'')+'</div></div>';
}
function wireQueue(){
  document.querySelectorAll('[data-queue-done]').forEach(b=>b.addEventListener('click',markDone));
  document.querySelectorAll('[data-queue-postpone]').forEach(b=>b.addEventListener('click',postpone));
  document.querySelectorAll('[data-queue-undo]').forEach(b=>b.addEventListener('click',undoDone));
  document.querySelectorAll('[data-queue-make-next]').forEach(b=>b.addEventListener('click',()=>makeNext(b.dataset.queueMakeNext)));
}
function renderDays(){
  $('#dayPicker').innerHTML=queueOrder().map((d,i)=>'<button type="button" data-day="'+d.id+'" class="'+(d.id===selectedDay?'active':'')+'">'+(i===0?'▶ Próximo':'Depois '+(i+1))+'<small>'+d.title+'</small></button>').join('');
  document.querySelectorAll('[data-day]').forEach(b=>b.addEventListener('click',()=>{selectedDay=b.dataset.day;renderWorkout();}));
}
function renderWorkout(){
  renderDays();
  const day=DAYS.find(d=>d.id===selectedDay);
  const isNext=nextDay().id===selectedDay;
  $('#todayTitle').textContent=day.title;
  $('#todayHint').textContent=day.focus+' · aquecimento no início, esteira 15–20 min no fim.';
  const _now=new Date(),_mon=new Date(_now.getFullYear(),_now.getMonth(),_now.getDate()-((_now.getDay()+6)%7));
  const _done=state.queue.history.filter(h=>h.date>=isoOf(_mon)).length;
  const _ring=$('#weekRing'); if(_ring){_ring.style.setProperty('--p',Math.min(100,_done/4*100)); $('#weekRingValue').textContent=Math.min(_done,4)+'/4';}
  const date=todayISO();
  const ds=dayState(date); const warm=WARMUPS[day.id];
  const warmKey=i=>day.id+':'+i;
  const warmupHtml='<details class="exercise" open><summary><div><h3>🔥 '+warm.title+'</h3><div class="meta">5–8 min · sempre antes de tudo</div></div><span class="badge">Comece aqui</span></summary>'+
    '<div class="exercise-body">'+exerciseVideo({id:'esteira-inclinada',name:'Aquecimento geral leve na esteira'})+
    '<p class="cue"><strong>Regra:</strong> nenhum treino começa direto na carga. Faça na ordem e marque cada item.</p>'+
    warm.items.map((item,i)=>'<label class="meal"><input type="checkbox" data-warmup="'+i+'" '+(ds.warmup[warmKey(i)]?'checked':'')+'><span><p>'+item+'</p></span></label>').join('')+
    '</div></details>';
  const cardioHtml='<details class="exercise"><summary><div><h3>🏃 '+CARDIO.name+'</h3><div class="meta">Sempre no final · 15–20 min</div></div><span class="badge">Fechar o treino</span></summary>'+
    '<div class="exercise-body">'+exerciseVideo(CARDIO)+
    '<ol class="steps"><li>Primeiros 2 min: plano ou inclinação baixa, velocidade confortável (ex.: 4,5–5,5 km/h).</li><li>Depois suba a inclinação para 8–12% e ajuste a velocidade para esforço moderado: dá pra falar frases curtas, sem se segurar no painel.</li><li>Complete 15–20 min no total. Nos treinos de perna (Lower A/B), se a perna estiver muito pesada, baixe a inclinação para 5–8% — mas não pule o cardio.</li><li>Último 1 min: reduza inclinação e velocidade para desacelerar.</li></ol>'+
    '<p class="cue"><strong>Regra do Hiu:</strong> cardio na esteira no final de TODO treino, 15–20 min. É parte do treino, não opcional.</p>'+
    '<label class="meal"><input type="checkbox" data-cardio-done '+(ds.cardioDone?'checked':'')+'><span><h3>Cardio feito</h3><p>Marque ao terminar e registre os minutos.</p></span></label>'+
    '<div class="set-row"><strong>Min</strong><label>Minutos feitos<input type="number" min="0" max="120" inputmode="numeric" data-cardio-min value="'+(ds.cardioMin||'')+'" placeholder="15–20"></label><span></span><span></span></div>'+
    '</div></details>';
  $('#workout').innerHTML=queueActionsHtml()+weekHtml()+calendarHtml()+warmupHtml+day.exercises.map((ex,idx)=>{
    const prev=previousLoad(ex.id);
    const rows=Array.from({length:exSets(ex)},(_,i)=>{
      const key=date+'|'+ex.id+'|'+i; const v=state.sets[key]||{};
      return '<div class="set-row"><strong>Série '+(i+1)+'</strong>'+
        '<label>Carga (kg)<input type="number" step="0.5" min="0" inputmode="decimal" data-set="'+key+'" data-field="load" value="'+(v.load||'')+'" placeholder="'+(prev||'0')+'"></label>'+
        '<label>Reps<input type="text" inputmode="numeric" data-set="'+key+'" data-field="reps" value="'+(v.reps||'')+'" placeholder="'+ex.reps+'"></label>'+
        '<input type="checkbox" aria-label="Série feita" data-set="'+key+'" data-field="done" '+(v.done?'checked':'')+'></div>';
    }).join('');
    return '<details class="exercise"><summary><div><h3>'+(idx+1)+'. '+ex.name+'</h3><div class="meta">'+exSets(ex)+' séries × '+ex.reps+(ex.rest?' · descanso '+ex.rest+'s':'')+'</div></div><span class="badge">Ver execução</span></summary>'+
      '<div class="exercise-body">'+exerciseVideo(ex)+
      '<ol class="steps">'+ex.steps.map(s=>'<li>'+s+'</li>').join('')+'</ol>'+
      '<p class="cue"><strong>Dica:</strong> '+ex.cue+'</p><p class="muted"><strong>Se estiver ocupado:</strong> '+ex.alt+'</p>'+
      (prev?'<p class="prev">Última carga registrada: <strong>'+prev+' kg</strong>. Tente igualar ou passar.</p>':'')+
      '<div class="sets">'+rows+'</div>'+
      (ex.rest?'<div class="quick"><button type="button" data-start-rest="'+ex.rest+'">Iniciar descanso de '+ex.rest+'s</button></div>':'')+
      '</div></details>';
  }).join('')+cardioHtml+queueActionsHtml();
  document.querySelectorAll('[data-warmup]').forEach(c=>c.addEventListener('change',()=>{ dayState(date).warmup[day.id+':'+c.dataset.warmup]=c.checked; saveState(); }));
  const cardioDoneEl=document.querySelector('[data-cardio-done]'); if(cardioDoneEl) cardioDoneEl.addEventListener('change',()=>{ dayState(date).cardioDone=cardioDoneEl.checked; saveState(); });
  const cardioMinEl=document.querySelector('[data-cardio-min]'); if(cardioMinEl) cardioMinEl.addEventListener('change',()=>{ dayState(date).cardioMin=cardioMinEl.value; saveState(); });
  document.querySelectorAll('[data-set]').forEach(inp=>{
    inp.addEventListener('change',()=>{
      const key=inp.dataset.set, field=inp.dataset.field;
      if(!state.sets[key]) state.sets[key]={};
      state.sets[key][field]=field==='done'?inp.checked:inp.value;
      saveState();
      if(field==='done' && inp.checked && navigator.vibrate) navigator.vibrate(30);
    });
  });
  document.querySelectorAll('[data-start-rest]').forEach(b=>b.addEventListener('click',()=>startTimer(Number(b.dataset.startRest))));
  wireQueue();
  wireCalendar();
  wireVideos();
}

/* ---------- Timer de descanso ---------- */
let timerId=null, timerEnd=0;
function fmt(s){ return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0'); }
function startTimer(seconds){
  stopTimer(); timerEnd=Date.now()+seconds*1000;
  $('#timerLabel').textContent='Descansando';
  const tick=()=>{ const left=Math.max(0,Math.round((timerEnd-Date.now())/1000)); $('#timerValue').textContent=fmt(left);
    if(left<=0){ stopTimer(); $('#timerLabel').textContent='Bora! Próxima série'; if(navigator.vibrate) navigator.vibrate([120,60,120]); } };
  tick(); timerId=setInterval(tick,250);
}
function stopTimer(){ if(timerId) clearInterval(timerId); timerId=null; }
document.querySelectorAll('[data-rest]').forEach(b=>b.addEventListener('click',()=>startTimer(Number(b.dataset.rest))));
$('#timerStop').addEventListener('click',()=>{stopTimer();$('#timerValue').textContent='00:00';$('#timerLabel').textContent='Descanso';});

/* ---------- Dieta ---------- */
function renderDiet(){
  GOALS=userGoals();
  const meals=userMeals();
  const ds=dayState(todayISO());
  const eaten=meals.filter(m=>ds.meals[m.id]);
  const kcal=eaten.reduce((a,m)=>a+m.kcal,0), protein=eaten.reduce((a,m)=>a+m.protein,0);
  const bars=[
    ['Calorias',kcal,GOALS.kcal,' kcal'],['Proteína',protein,GOALS.protein,' g'],
    ['Água',ds.waterMl,GOALS.waterMl,' ml'],['Passos',ds.steps||0,GOALS.steps,'']
  ];
  $('#goalBars').innerHTML=bars.map(([label,val,goal,unit])=>{
    const pct=Math.min(100,Math.round(val/goal*100));
    return '<div class="goal"><div class="goal-head"><span>'+label+'</span><strong>'+val.toLocaleString('pt-BR')+' / '+goal.toLocaleString('pt-BR')+unit+'</strong></div><div class="bar"><i style="width:'+pct+'%"></i></div></div>';
  }).join('');
  $('#stepsInput').value=ds.steps||'';
  renderDietTexts();
  $('#meals').innerHTML=meals.map(m=>'<label class="meal"><input type="checkbox" data-meal="'+m.id+'" '+(ds.meals[m.id]?'checked':'')+'><span><h3>'+m.name+'</h3><p>'+m.desc+'</p></span><span class="vals">'+m.kcal+' kcal<small>'+m.protein+' g proteína</small></span></label>').join('');
  document.querySelectorAll('[data-meal]').forEach(c=>c.addEventListener('change',()=>{ dayState(todayISO()).meals[c.dataset.meal]=c.checked; saveState(); renderDiet(); }));
}
function renderDietTexts(){
  const g=userGoals();
  const intro=$('#mealIntro'); if(intro) intro.textContent=isHiury()
    ? 'Monte o dia em volta do almoço da empresa: frango + feijão macassar + arroz. Marque ao comer; os valores são estimativas para bater a meta, não prescrição médica.'
    : 'Checklist gerado para a sua meta de '+g.kcal.toLocaleString('pt-BR')+' kcal e '+g.protein+' g de proteína. Marque ao comer; os valores são estimativas, não prescrição médica.';
  const rules=$('#dietRules'); if(rules) rules.innerHTML=
    '<li>Proteína em toda refeição; priorize frango, ovos, atum, iogurte grego, whey se couber no orçamento.</li>'+
    (isHiury()?'<li>No almoço da empresa: encha metade do prato com frango/feijão macassar, arroz em porção moderada e salada/legumes quando tiver.</li>':'<li>No almoço: metade do prato de proteína e legumes/salada, arroz ou batata em porção moderada.</li>')+
    '<li>Água ao longo do dia até '+(g.waterMl/1000).toLocaleString('pt-BR')+' L; deixe uma garrafa visível.</li>'+
    '<li>'+g.steps.toLocaleString('pt-BR')+' passos/dia: caminhe depois do almoço e no fim do dia, sem depender só da esteira.</li>'+
    '<li>Durma 7–9 h. Sem sono, fome sobe e a carga não progride.</li>';
}
$('#waterBtn').addEventListener('click',()=>{ const ds=dayState(todayISO()); ds.waterMl=Math.min(GOALS.waterMl,ds.waterMl+250); saveState(); renderDiet(); });
$('#stepsInput').addEventListener('change',e=>{ dayState(todayISO()).steps=Number(e.target.value)||0; saveState(); renderDiet(); });

/* ---------- Evolucao ---------- */
function renderWeights(){
  const list=[...state.weights].sort((a,b)=>a.date.localeCompare(b.date));
  $('#weightDate').value=todayISO();
  if(list.length<2){ $('#weightChart').textContent='Registre o peso em dias diferentes para ver a curva aqui.'+(list.length?' Peso inicial: '+String(list[0].kg).replace('.',',')+' kg.':''); }
  else{
    const vals=list.map(w=>w.kg), min=Math.min(...vals)-1, max=Math.max(...vals)+1;
    const pts=list.map((w,i)=>{ const x=20+i*(360/Math.max(1,list.length-1)); const y=120-((w.kg-min)/(max-min))*95; return x.toFixed(1)+','+y.toFixed(1); }).join(' ');
    $('#weightChart').innerHTML='<svg viewBox="0 0 400 145" role="img" aria-label="Curva de peso"><polyline points="'+pts+'" fill="none" stroke="#22c55e" stroke-width="3" stroke-linecap="round"/>'+list.map((w,i)=>{const p=pts.split(' ')[i].split(',');return '<circle cx="'+p[0]+'" cy="'+p[1]+'" r="4" fill="#38bdf8"/>';}).join('')+'<text x="20" y="142" fill="#a8b6cc" font-size="11">'+list[0].kg+' kg</text><text x="330" y="142" fill="#a8b6cc" font-size="11">'+list[list.length-1].kg+' kg</text></svg>';
  }
  $('#weightList').innerHTML=[...list].reverse().map(w=>'<div class="weight-item"><span>'+w.date.split('-').reverse().join('/')+'</span><strong>'+String(w.kg).replace('.',',')+' kg'+(w.waist?' · cintura '+String(w.waist).replace('.',',')+' cm':'')+'</strong><button type="button" data-del-weight="'+w.date+'">Apagar</button></div>').join('');
  document.querySelectorAll('[data-del-weight]').forEach(b=>b.addEventListener('click',()=>{ state.weights=state.weights.filter(w=>w.date!==b.dataset.delWeight); saveState(); renderWeights(); }));
}
$('#weightForm').addEventListener('submit',e=>{
  e.preventDefault();
  const date=$('#weightDate').value, kg=parseFloat(String($('#weightValue').value).replace(',','.'));
  const waist=parseFloat(String($('#waistValue').value).replace(',','.'))||null;
  if(!date||!kg) return;
  state.weights=state.weights.filter(w=>w.date!==date); state.weights.push({date,kg,waist});
  saveState(); e.target.reset(); renderWeights();
});
$('#exportBtn').addEventListener('click',()=>{
  const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='treino-backup-'+(currentUser()?currentUser().username:'usuario')+'.json'; a.click(); URL.revokeObjectURL(a.href);
});
$('#importInput').addEventListener('change',async e=>{
  const file=e.target.files[0]; if(!file) return;
  try{ const data=JSON.parse(await file.text()); state=ensureQueue(Object.assign({sets:{},days:{},weights:[]},data)); selectedDay=DAYS[state.queue.nextIndex].id; saveState(); renderAll(); alert('Backup importado.'); }
  catch(err){ alert('Arquivo inválido.'); }
});
$('#resetBtn').addEventListener('click',()=>{ if(confirm('Apagar todos os registros deste aparelho?')){ const u=currentUser(); if(u) localStorage.removeItem(userStoreKey(u.id)); state=loadState(); renderAll(); } });

/* ---------- Navegacao e instalacao PWA ---------- */
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.id==='tab-'+b.dataset.tab));
  window.scrollTo({top:0,behavior:'smooth'});
}));
let deferredInstall=null;
window.addEventListener('beforeinstallprompt',e=>{
  e.preventDefault(); deferredInstall=e; $('#installBtn').hidden=false;
  $('#installStatus').textContent='Pronto para instalar: toque em “Instalar app”.';
});
$('#installBtn').addEventListener('click',async()=>{
  if(!deferredInstall) return;
  deferredInstall.prompt(); const choice=await deferredInstall.userChoice;
  $('#installStatus').textContent=choice.outcome==='accepted'?'Instalando… abra pelo ícone novo na tela inicial.':'Instalação cancelada. Você pode instalar depois pelos três pontinhos do Chrome.';
  deferredInstall=null; $('#installBtn').hidden=true;
});
window.addEventListener('appinstalled',()=>{ $('#installStatus').textContent='App instalado. Abra pelo ícone “Treino Hiu” na tela inicial.'; $('#installBtn').hidden=true; });
if(window.matchMedia('(display-mode: standalone)').matches){ $('#installStatus').textContent='Você já está usando o app instalado, em tela cheia.'; }


/* ---------- Coach IA embutido (Nutricionista + Personal) ----------
   O chat vive dentro do app. Para responder de verdade ele chama um
   backend (Cloudflare Worker em backend/) que guarda a chave da IA no
   servidor — chave NUNCA vai neste arquivo, porque o site e publico.
   Depois do deploy do backend, cole a URL do Worker abaixo. */
const COACH_API_URL = 'https://treino-hiu-coach.liphhh.workers.dev/';
function coachQuick(){
  const g=userGoals();
  return {
    nutri: ['Analisar foto do meu prato 📷','O que comer antes do treino?','Como bater '+g.protein+' g de proteína?','Posso trocar o arroz do almoço?'],
    personal: ['📷 Foto do equipamento','Aparelho ocupado, troco por qual?','Quando aumento a carga?','Senti o ombro no supino, e agora?','Vale treinar hoje cansado?']
  };
}
function coachGreeting(){
  const g=userGoals(), nome=firstName();
  return {
    nutri: 'Oi, '+nome+'! Sou sua Nutricionista IA. Pergunte sobre refeições ou mande a foto do prato que eu estimo calorias e macros item a item e encaixo nas suas metas ('+g.kcal.toLocaleString('pt-BR')+' kcal · '+g.protein+' g de proteína).',
    personal: 'Bora, '+nome+'! Sou seu Personal IA. Pergunte sobre técnica, carga e troca de exercício — ou toque em “📷 Foto do equipamento”, mande a foto da máquina e eu explico como executar, com vídeo da sua ficha quando o exercício corresponder.'
  };
}
let pendingPhoto = null; // {base64, mimeType, previewUrl, thumb}
const EQUIPMENT_PROMPT = 'Estou na academia e tirei foto deste equipamento. Identifique a máquina e o exercício provável (diga sua incerteza), os músculos trabalhados, como ajustar o aparelho para mim, a posição inicial, a execução passo a passo, a respiração, uma carga inicial sugerida para testar, os erros comuns e os cuidados de segurança. Se corresponder a um exercício da minha ficha, diga qual é.';
const MEAL_PROMPT = 'Analise esta foto da minha refeição item a item: liste cada alimento que aparece no prato (e ao lado dele), com porção estimada em gramas ou unidade caseira, calorias e proteína/carboidrato/gordura de cada item. Depois some o total em faixa, diga a incerteza e como encaixa nas minhas metas do dia.';
/* Vídeo no chat: o Personal IA encerra a resposta com [[VIDEO:id-do-exercicio]]
   quando o exercício identificado corresponde a um da ficha. O app valida o id
   contra a biblioteca offline abaixo, remove o marcador do texto e renderiza o
   player embutido na conversa. Id desconhecido = nenhum vídeo (nunca inventa). */
const CHAT_VIDEO_EXERCISES = {};
DAYS.forEach(d => d.exercises.forEach(ex => { CHAT_VIDEO_EXERCISES[ex.id] = ex; }));
CHAT_VIDEO_EXERCISES['esteira-inclinada'] = { id:'esteira-inclinada', name:'Esteira inclinada (cardio final)' };
function parseVideoMarker(content){
  let videoId = null;
  const clean = String(content || '').replace(/\[\[VIDEO:([a-z0-9-]+)\]\]/gi, (match, id) => {
    if(CHAT_VIDEO_EXERCISES[id]) videoId = id;
    return '';
  }).replace(/\n{3,}/g, '\n\n').trim();
  return { clean, videoId };
}
let chatBusy = false;

function ensureCoach(){
  if(!state.coach || typeof state.coach !== 'object') state.coach = { mode:'nutri', messages:[] };
  if(!['nutri','personal'].includes(state.coach.mode)) state.coach.mode = 'nutri';
  if(!Array.isArray(state.coach.messages)) state.coach.messages = [];
  state.coach.messages.forEach((m,i) => { if(!m.id) m.id = 'm' + i + '-' + (m.at || 'sem-data'); });
  return state.coach;
}
function chatEl(id){ return document.getElementById(id); }
function scrollChat(){ const box = chatEl('chatMessages'); if(box) box.scrollTop = box.scrollHeight; }
function renderChat(){
  const coach = ensureCoach();
  document.querySelectorAll('[data-coach-mode]').forEach(b =>
    b.classList.toggle('active', b.dataset.coachMode === coach.mode));
  const equipCard = chatEl('equipmentCard');
  if(equipCard) equipCard.hidden = coach.mode !== 'personal';
  const photoBtn = chatEl('chatPhotoBtn');
  if(photoBtn) photoBtn.setAttribute('aria-label', coach.mode === 'personal' ? 'Enviar foto do equipamento' : 'Anexar foto da refeição');
  const box = chatEl('chatMessages'); if(!box) return;
  box.innerHTML = '';
  const msgs = coach.messages.filter(m => m.mode === coach.mode);
  if(!msgs.length){
    const g = document.createElement('div');
    g.className = 'chat-msg assistant'; g.textContent = coachGreeting()[coach.mode];
    box.appendChild(g);
  }
  msgs.forEach(m => {
    const el = document.createElement('div');
    el.className = 'chat-msg ' + (m.role === 'user' ? 'user' : 'assistant');
    if(m.thumb){
      const img = document.createElement('img');
      img.src = m.thumb; img.alt = m.mode === 'personal' ? 'Foto do equipamento enviada' : 'Foto da refeição enviada'; img.className = 'chat-thumb';
      el.appendChild(img);
    }
    const parsed = parseVideoMarker(m.content);
    const span = document.createElement('span'); span.textContent = parsed.clean;
    el.appendChild(span);
    const videoId = m.videoId && CHAT_VIDEO_EXERCISES[m.videoId] ? m.videoId : parsed.videoId;
    if(videoId){
      const ex = CHAT_VIDEO_EXERCISES[videoId];
      const fig = document.createElement('figure'); fig.className = 'chat-video-wrap';
      const video = document.createElement('video');
      video.className = 'chat-video'; video.controls = true; video.muted = true;
      video.loop = true; video.playsInline = true; video.preload = 'metadata';
      video.setAttribute('aria-label', 'Vídeo de execução: ' + ex.name);
      if(typeof loadVideoBlob === 'function'){
        loadVideoBlob(videoId).then(url => { video.src = url; }).catch(() => {});
      }else{
        video.src = 'videos/' + VIDEO_FILE(videoId) + '.mp4';
      }
      const cap = document.createElement('figcaption');
      cap.textContent = '▶ Vídeo de execução: ' + ex.name + ' (biblioteca do app, offline)';
      fig.appendChild(video); fig.appendChild(cap); el.appendChild(fig);
    }
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'chat-msg-delete';
    del.textContent = '🗑️'; del.title = 'Apagar esta mensagem';
    del.setAttribute('aria-label', 'Apagar esta mensagem');
    del.addEventListener('click', () => {
      if(!confirm('Apagar esta mensagem?')) return;
      const c = ensureCoach();
      c.messages = c.messages.filter(x => x.id !== m.id);
      saveState(); renderChat();
    });
    el.appendChild(del);
    box.appendChild(el);
  });
  const quick = chatEl('chatQuick');
  if(quick){
    quick.innerHTML = '';
    coachQuick()[coach.mode].forEach(q => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = q;
      b.addEventListener('click', () => {
        if(q.includes('📷')){ chatEl('chatPhotoInput').click(); return; }
        chatEl('chatInput').value = q; sendChat();
      });
      quick.appendChild(b);
    });
  }
  const status = chatEl('chatStatus');
  if(status) status.textContent = COACH_API_URL
    ? 'Chat conectado ao servidor da IA.'
    : 'Falta conectar o servidor da IA (um passo) para eu responder aqui dentro.';
  scrollChat();
}
function pushChat(role, content, thumb, videoId){
  const coach = ensureCoach();
  coach.messages.push({ id: 'm' + Date.now() + '-' + Math.random().toString(36).slice(2,8), role, content, mode: coach.mode, thumb: thumb || null, videoId: videoId || null, at: new Date().toISOString() });
  if(coach.messages.length > 80) coach.messages = coach.messages.slice(-80);
  saveState(); renderChat();
}
function showTyping(){
  const box = chatEl('chatMessages'); if(!box) return null;
  const el = document.createElement('div');
  el.className = 'chat-msg assistant typing'; el.id = 'chatTyping';
  el.innerHTML = '<i></i><i></i><i></i>';
  box.appendChild(el); scrollChat();
  return el;
}
async function compressPhoto(file){
  const bitmap = await createImageBitmap(file).catch(() => null);
  let w, h, draw;
  if(bitmap){ w = bitmap.width; h = bitmap.height; draw = ctx => ctx.drawImage(bitmap, 0, 0, w, h); }
  else{
    const url = URL.createObjectURL(file);
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    w = img.naturalWidth; h = img.naturalHeight;
    draw = ctx => { ctx.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url); };
  }
  const scale = Math.min(1, 1024 / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  ctx.save(); ctx.scale(scale, scale); draw(ctx); ctx.restore();
  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  const thumbCanvas = document.createElement('canvas');
  const tScale = Math.min(1, 320 / Math.max(canvas.width, canvas.height));
  thumbCanvas.width = Math.round(canvas.width * tScale);
  thumbCanvas.height = Math.round(canvas.height * tScale);
  thumbCanvas.getContext('2d').drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
  return {
    base64: dataUrl.split(',')[1],
    mimeType: 'image/jpeg',
    previewUrl: dataUrl,
    thumb: thumbCanvas.toDataURL('image/jpeg', 0.7)
  };
}
async function attachPhoto(file, promptText){
  if(!file) return;
  try{
    pendingPhoto = await compressPhoto(file);
    chatEl('chatAttachImg').src = pendingPhoto.previewUrl;
    chatEl('chatAttachPreview').hidden = false;
    if(promptText) chatEl('chatInput').value = promptText;
    chatEl('chatInput').focus();
  }catch(e){
    pushChat('assistant', 'Não consegui ler essa foto. Tente outra imagem, por favor.');
  }
}
function coachProfilePayload(){
  const u=currentUser(); if(!u || !u.profile) return undefined;
  const p=u.profile, g=userGoals();
  return { name:u.displayName, age:p.age, heightCm:p.heightCm, weightKg:p.weightKg, sex:p.sex,
    goal:GOAL_LABELS[p.goal]||p.goal, level:LEVEL_LABELS[p.level]||p.level, frequency:p.frequency,
    injury:p.injury||'', goals:g, isAdmin:u.role==='admin' };
}
async function sendChat(){
  if(chatBusy) return;
  const input = chatEl('chatInput');
  const text = input.value.trim();
  if(!text && !pendingPhoto) return;
  const coach = ensureCoach();
  const photo = pendingPhoto;
  const content = text || (coach.mode === 'personal' ? EQUIPMENT_PROMPT : MEAL_PROMPT);
  input.value = ''; pendingPhoto = null;
  chatEl('chatAttachPreview').hidden = true;
  pushChat('user', content, photo ? photo.thumb : null);
  chatBusy = true;
  chatEl('chatSendBtn').disabled = true;
  const typing = showTyping();
  try{
    if(!COACH_API_URL){
      await new Promise(r => setTimeout(r, 700));
      if(typing) typing.remove();
      pushChat('assistant', 'Sua pergunta ficou salva aqui no chat, '+firstName()+'. Falta só conectar o servidor da IA (um passo: publicar o backend e colar a URL dele no app) para eu responder direto aqui dentro, sem WhatsApp. Assim que conectar, é só reenviar.');
      return;
    }
    const history = coach.messages
      .filter(m => m.mode === coach.mode)
      .slice(-20)
      .map(m => ({ role: m.role, content: m.content }));
    const res = await fetch(COACH_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: coach.mode,
        profile: coachProfilePayload(),
        messages: history,
        imageBase64: photo ? photo.base64 : undefined,
        imageMimeType: photo ? photo.mimeType : undefined
      })
    });
    const data = await res.json().catch(() => ({}));
    if(typing) typing.remove();
    if(!res.ok || !data.reply){
      pushChat('assistant', 'Ops, o servidor da IA não respondeu agora (' + res.status + '). Sua pergunta ficou salva — tente de novo em instantes.');
      return;
    }
    const parsed = parseVideoMarker(data.reply);
    pushChat('assistant', parsed.clean, null, parsed.videoId);
  }catch(e){
    if(typing) typing.remove();
    pushChat('assistant', 'Sem conexão com o servidor da IA agora. Confira a internet e tente de novo — sua pergunta ficou salva aqui.');
  }finally{
    chatBusy = false;
    const btn = chatEl('chatSendBtn'); if(btn) btn.disabled = false;
  }
}
function wireCoach(){
  ensureCoach();
  document.querySelectorAll('[data-coach-mode]').forEach(b =>
    b.addEventListener('click', () => { ensureCoach().mode = b.dataset.coachMode; saveState(); renderChat(); }));
  const form = chatEl('chatForm');
  if(form) form.addEventListener('submit', e => { e.preventDefault(); sendChat(); });
  const input = chatEl('chatInput');
  if(input) input.addEventListener('keydown', e => {
    if(e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); sendChat(); }
  });
  const photoBtn = chatEl('chatPhotoBtn'), photoInput = chatEl('chatPhotoInput');
  if(photoBtn && photoInput){
    photoBtn.addEventListener('click', () => photoInput.click());
    photoInput.addEventListener('change', () => {
      attachPhoto(photoInput.files[0],
        ensureCoach().mode === 'personal' ? EQUIPMENT_PROMPT : MEAL_PROMPT);
      photoInput.value = '';
    });
  }
  const remove = chatEl('chatAttachRemove');
  if(remove) remove.addEventListener('click', () => {
    pendingPhoto = null; chatEl('chatAttachPreview').hidden = true;
  });
  const clear = chatEl('chatClear');
  if(clear) clear.addEventListener('click', () => {
    if(confirm('Limpar o histórico do chat neste aparelho?')){
      ensureCoach().messages = []; saveState(); renderChat();
    }
  });
  // Botao da aba Dieta: leva ao chat ja com a foto anexada
  const mealBtn = chatEl('mealPhotoBtn'), mealInput = chatEl('mealPhotoInput');
  if(mealBtn && mealInput){
    mealBtn.addEventListener('click', () => mealInput.click());
    mealInput.addEventListener('change', async () => {
      const file = mealInput.files[0]; mealInput.value = '';
      if(!file) return;
      ensureCoach().mode = 'nutri'; saveState();
      const navBtn = document.querySelector('[data-tab="coach"]');
      if(navBtn) navBtn.click();
      renderChat();
      await attachPhoto(file, MEAL_PROMPT);
    });
  }
  // Card do Personal: foto do equipamento na academia
  const equipBtn = chatEl('equipmentPhotoBtn'), equipInput = chatEl('equipmentPhotoInput');
  if(equipBtn && equipInput){
    equipBtn.addEventListener('click', () => equipInput.click());
    equipInput.addEventListener('change', async () => {
      const file = equipInput.files[0]; equipInput.value = '';
      if(!file) return;
      ensureCoach().mode = 'personal'; saveState(); renderChat();
      await attachPhoto(file, EQUIPMENT_PROMPT);
    });
  }
  renderChat();
}
wireCoach();
wireAuth();
enterApp();
handleInviteFromUrl();



/* ---------- Login, onboarding e gestão de usuários (v17) ---------- */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function authMsg(text, ok){
  const el=$('#authMsg'); if(!el) return;
  el.textContent=text||''; el.className='auth-msg'+(ok?' ok':'');
}
function showAuth(view){
  const overlay=$('#authOverlay'); if(!overlay) return;
  overlay.hidden=false; document.body.classList.add('locked');
  ['setup','login','change','onboarding'].forEach(v=>{
    const el=$('#auth-'+v); if(el) el.hidden = v!==view;
  });
  authMsg('');
  if(view==='change'){
    const u=currentUser();
    const title=$('#changeTitle'), hint=$('#changeHint');
    if(title) title.textContent=u&&u.mustChangePassword?'Troque sua senha inicial':'Trocar senha';
    if(hint) hint.textContent=u&&u.mustChangePassword
      ? 'Por segurança, defina uma senha sua. Não é obrigatório agora: você pode continuar sem trocar e fazer isso depois em Perfil → Trocar senha.'
      : 'Defina uma nova senha para a sua conta neste aparelho.';
  }
}
function hideAuth(){
  const overlay=$('#authOverlay'); if(overlay) overlay.hidden=true;
  document.body.classList.remove('locked');
}
function enterApp(){
  const u=currentUser();
  if(!u){ showAuth(auth.users.length?'login':'setup'); return; }
  if(u.mustChangePassword && !passwordPromptDeferred){ showAuth('change'); return; }
  if(!u.profile){ showAuth('onboarding'); prefillOnboarding(); return; }
  GOALS=userGoals();
  state=loadState();
  selectedDay=DAYS[state.queue.nextIndex].id;
  hideAuth();
  const sub=$('#brandSub'); if(sub) sub.textContent=firstName()+' · Upper/Lower';
  renderAll();
}
function logout(){
  passwordPromptDeferred=false;
  auth.sessionUserId=null; saveAuth();
  state=ensureQueue({sets:{},days:{},weights:[]});
  showAuth('login');
}
async function createUser({displayName, username, password, role, profile, goals, mustChangePassword}){
  username=normalizeUsername(username);
  if(!displayName || !username) throw new Error('Informe nome e login.');
  if(auth.users.some(u=>u.username===username)) throw new Error('Já existe um usuário com esse login neste aparelho.');
  if(!password || password.length<6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
  const {salt,hash}=await hashPassword(password);
  const user={ id:newId(), displayName:String(displayName).trim(), username, role:role||'user',
    active:true, salt, hash, profile:profile||null, goals:goals||null,
    mustChangePassword:!!mustChangePassword, createdAt:new Date().toISOString() };
  auth.users.push(user); saveAuth();
  return user;
}
function prefillOnboarding(){
  const u=currentUser(); if(!u) return;
  const p=u.profile||{};
  const set=(id,v)=>{ const el=$(id); if(el && v!==undefined && v!==null) el.value=v; };
  set('#obName',u.displayName); set('#obAge',p.age); set('#obHeight',p.heightCm);
  set('#obWeight',p.weightKg); set('#obSex',p.sex||'m'); set('#obGoal',p.goal||'recomposicao');
  set('#obLevel',p.level||'iniciante'); set('#obFreq',p.frequency||4); set('#obInjury',p.injury||'');
}
function handleInviteFromUrl(){
  const m = (location.hash||'').match(/convite=(TREINO[12]\.[A-Za-z0-9_-]+)/) ||
            (location.search||'').match(/convite=(TREINO[12]\.[A-Za-z0-9_-]+)/);
  if(!m) return;
  try{
    const { user } = importInvite(parseInvite(m[1]));
    try{ history.replaceState(null,'',location.pathname); }catch(e){}
    if(currentUser()){
      renderAll();
      alert('Convite de '+user.displayName+' reconhecido neste aparelho. O plano dele já está cadastrado; para testar como ele, saia da sua conta e entre com o login @'+user.username+'.');
      return;
    }
    showAuth('login');
    const lu=$('#loginUsername'); if(lu) lu.value=user.username;
    authMsg('Oi, '+String(user.displayName).split(' ')[0]+'! Seu plano já está pronto. É só entrar com seu login e a senha inicial que o Hiury te passou.',true);
    const lp=$('#loginPassword'); if(lp) lp.focus();
  }catch(err){
    showAuth(auth.users.length?'login':'setup');
    authMsg(err.message||'Convite inválido.');
  }
}
function readAdminProfile(){
  const goalEl=document.querySelector('input[name="adminGoal"]:checked');
  return sanitizeProfile({
    age:Number($('#adminAge').value), heightCm:Number($('#adminHeight').value),
    weightKg:parseFloat(String($('#adminWeight').value).replace(',','.')),
    sex:$('#adminSex').value, goal:goalEl?goalEl.value:'recomposicao',
    level:$('#adminLevel').value, frequency:Number($('#adminFreq').value),
    injury:$('#adminInjury').value.trim()
  });
}
function goalsPreviewText(profile){
  const g=computeGoals(profile);
  return 'Metas que ele vai receber: ~'+g.kcal.toLocaleString('pt-BR')+' kcal/dia · '+g.protein+' g de proteína · '+
    (g.waterMl/1000).toLocaleString('pt-BR')+' L de água · '+g.steps.toLocaleString('pt-BR')+' passos · ficha Upper/Lower '+
    profile.frequency+'x/semana ('+(LEVEL_LABELS[profile.level]||profile.level).toLowerCase()+').';
}
function updateAdminPreview(){
  const box=$('#adminGoalPreview'); if(!box) return;
  const profile=readAdminProfile();
  box.textContent=profile ? goalsPreviewText(profile)
    : 'Preencha idade, altura e peso para ver as metas que serão geradas para ele.';
}
function renderProfile(){
  const u=currentUser(); const box=$('#profileDynamic'); if(!box) return;
  if(!u){ box.innerHTML=''; const a=$('#adminCard'); if(a) a.hidden=true; return; }
  const p=u.profile, g=userGoals();
  box.innerHTML='<h2>Perfil e metas</h2><ul class="rules">'+
    '<li><strong>'+esc(u.displayName)+'</strong> (@'+esc(u.username)+')'+(u.role==='admin'?' · administrador':' · usuário de teste')+'</li>'+
    (p?'<li>'+p.age+' anos, '+(p.heightCm/100).toLocaleString('pt-BR',{minimumFractionDigits:2})+' m, '+String(p.weightKg).replace('.',',')+' kg · '+esc(GOAL_LABELS[p.goal]||p.goal)+' · '+esc(LEVEL_LABELS[p.level]||p.level)+' · '+p.frequency+'x/semana.</li>'+
       (p.injury?'<li>Observação: '+esc(p.injury)+'</li>':''):'<li>Perfil ainda não preenchido.</li>')+
    '<li>Metas: ~'+g.kcal.toLocaleString('pt-BR')+' kcal/dia, '+g.protein+' g de proteína, '+(g.waterMl/1000).toLocaleString('pt-BR')+' L de água, '+g.steps.toLocaleString('pt-BR')+' passos.</li>'+
    '<li>Ficha Upper/Lower em fila (Upper A → Lower A → Upper B → Lower B), aquecimento no início e esteira 15–20 min no fim'+(p&&p.level==='iniciante'?' · séries reduzidas por ser iniciante':'')+(p&&p.level==='avancado'?' · séries extras por ser avançado':'')+'.</li>'+
    '<li>Se em 2–3 semanas a média de peso/cintura não andar na direção do objetivo, ajuste ~150 kcal e reavalie.</li></ul>'+
    (u.mustChangePassword?'<p class="muted" style="font-size:.85rem">🔐 Você ainda está com a senha inicial. Quando quiser, toque em “Trocar senha inicial agora” — não é obrigatório para usar o app.</p>':'')+
    '<div class="quick"><button type="button" id="editProfileBtn">Editar perfil e metas</button>'+
    '<button type="button" id="changePassBtn">'+(u.mustChangePassword?'Trocar senha inicial agora':'Trocar senha')+'</button>'+
    '<button type="button" id="logoutBtn" class="danger">Sair</button></div>'+
    '<p class="muted" style="font-size:.85rem">Conta e dados ficam neste aparelho/navegador. Outro celular = outra cópia (sem sincronização nesta fase de teste).</p>';
  const ep=$('#editProfileBtn'); if(ep) ep.addEventListener('click',()=>{ showAuth('onboarding'); prefillOnboarding(); });
  const cp=$('#changePassBtn'); if(cp) cp.addEventListener('click',()=>showAuth('change'));
  const lo=$('#logoutBtn'); if(lo) lo.addEventListener('click',()=>{ if(confirm('Sair da conta neste aparelho?')) logout(); });
  renderAdmin();
}
function renderAdmin(){
  const card=$('#adminCard'); if(!card) return;
  const me=currentUser();
  if(!me || me.role!=='admin'){ card.hidden=true; return; }
  card.hidden=false;
  const list=$('#adminUserList'); if(!list) return;
  list.innerHTML=auth.users.map(u=>{
    const isMe=u.id===me.id;
    return '<div class="admin-user"><div class="admin-user-head"><strong>'+esc(u.displayName)+'</strong>'+
      '<span>@'+esc(u.username)+' · '+(u.role==='admin'?'admin':'teste')+' · '+(u.active===false?'desativado':'ativo')+
      (u.profile?' · '+u.profile.age+' anos · '+(u.profile.heightCm/100).toLocaleString('pt-BR',{minimumFractionDigits:2})+' m · '+String(u.profile.weightKg).replace('.',',')+' kg · '+esc(GOAL_LABELS[u.profile.goal]||u.profile.goal):' · sem perfil (edite abaixo)')+'</span></div>'+
      '<details><summary>Editar dados / senha / link de convite</summary>'+
      '<label>Nome<input type="text" data-admin-name="'+u.id+'" value="'+esc(u.displayName)+'"></label>'+
      (u.role!=='admin' ?
      '<div class="auth-grid">'+
      '<label>Idade<input type="number" min="12" max="100" inputmode="numeric" data-admin-age="'+u.id+'" value="'+(u.profile?u.profile.age:'')+'"></label>'+
      '<label>Altura (cm)<input type="number" min="120" max="230" inputmode="numeric" data-admin-height="'+u.id+'" value="'+(u.profile?u.profile.heightCm:'')+'"></label>'+
      '<label>Peso (kg)<input type="number" min="35" max="300" step="0.1" inputmode="decimal" data-admin-weight="'+u.id+'" value="'+(u.profile?u.profile.weightKg:'')+'"></label>'+
      '<label>Sexo<select data-admin-sex="'+u.id+'"><option value="m"'+(u.profile&&u.profile.sex==='f'?'':' selected')+'>Masculino</option><option value="f"'+(u.profile&&u.profile.sex==='f'?' selected':'')+'>Feminino</option></select></label>'+
      '</div>'+
      '<label>Foco / meta<select data-admin-goal="'+u.id+'">'+
        Object.keys(GOAL_LABELS).map(k=>'<option value="'+k+'"'+(u.profile&&u.profile.goal===k?' selected':'')+'>'+esc(GOAL_LABELS[k])+'</option>').join('')+
      '</select></label>'+
      '<div class="auth-grid">'+
      '<label>Nível<select data-admin-level="'+u.id+'">'+
        Object.keys(LEVEL_LABELS).map(k=>'<option value="'+k+'"'+(u.profile&&u.profile.level===k?' selected':'')+'>'+esc(LEVEL_LABELS[k])+'</option>').join('')+
      '</select></label>'+
      '<label>Treinos/semana<select data-admin-freq="'+u.id+'">'+
        [2,3,4,5,6].map(n=>'<option'+(u.profile&&u.profile.frequency===n?' selected':'')+'>'+n+'</option>').join('')+
      '</select></label></div>'+
      '<label>Lesão ou limitação (opcional)<input type="text" data-admin-injury="'+u.id+'" value="'+esc(u.profile?u.profile.injury||'':'')+'"></label>' : '')+
      '<label>Nova senha inicial (deixe vazio para manter)<input type="text" data-admin-pass="'+u.id+'" placeholder="mín. 6 caracteres" autocomplete="off"></label>'+
      '<div class="quick"><button type="button" data-admin-save="'+u.id+'">Salvar</button>'+
      (u.role!=='admin'?'<button type="button" data-admin-invite="'+u.id+'">Gerar link de convite</button>':'')+
      (!isMe?'<button type="button" class="danger" data-admin-toggle="'+u.id+'">'+(u.active===false?'Reativar':'Desativar')+'</button>':'')+
      '</div><textarea class="invite-box" data-admin-invite-box="'+u.id+'" rows="5" readonly hidden aria-label="Mensagem com link de convite"></textarea>'+
      '</details></div>';
  }).join('');
  list.querySelectorAll('[data-admin-save]').forEach(b=>b.addEventListener('click',async()=>{
    const u=auth.users.find(x=>x.id===b.dataset.adminSave); if(!u) return;
    const nameEl=list.querySelector('[data-admin-name="'+u.id+'"]');
    const passEl=list.querySelector('[data-admin-pass="'+u.id+'"]');
    if(nameEl && nameEl.value.trim()) u.displayName=nameEl.value.trim();
    if(u.role!=='admin'){
      const val=attr=>{ const el=list.querySelector('[data-admin-'+attr+'="'+u.id+'"]'); return el?el.value:''; };
      const profile=sanitizeProfile({ age:Number(val('age')), heightCm:Number(val('height')),
        weightKg:parseFloat(String(val('weight')).replace(',','.')), sex:val('sex'), goal:val('goal'),
        level:val('level'), frequency:Number(val('freq')), injury:val('injury').trim() });
      if(!profile){ alert('Confira idade (12–100), altura em cm (120–230) e peso em kg (35–300) de '+u.displayName+'.'); return; }
      u.profile=profile; u.goals=computeGoals(profile);
    }
    if(passEl && passEl.value){
      if(passEl.value.length<6){ alert('A senha precisa ter pelo menos 6 caracteres.'); return; }
      const {salt,hash}=await hashPassword(passEl.value);
      u.salt=salt; u.hash=hash; if(u.id!==me.id) u.mustChangePassword=true;
    }
    saveAuth(); renderProfile(); alert('Usuário atualizado.'+(u.profile&&u.role!=='admin'?' '+goalsPreviewText(u.profile)+' Gere um novo link para ele receber os dados atualizados.':''));
  }));
  list.querySelectorAll('[data-admin-invite]').forEach(b=>b.addEventListener('click',async()=>{
    const u=auth.users.find(x=>x.id===b.dataset.adminInvite); if(!u) return;
    if(!u.profile){ alert('Preencha idade, altura, peso e foco de '+u.displayName+' e salve antes de gerar o link.'); return; }
    const box=list.querySelector('[data-admin-invite-box="'+u.id+'"]');
    const message=inviteMessageFor(u);
    if(box){ box.hidden=false; box.value=message; box.select(); }
    try{ await navigator.clipboard.writeText(message); alert('Mensagem com o link de convite copiada. Cole no WhatsApp de '+u.displayName+' e complete a senha inicial.'); }
    catch(e){ alert('Copie a mensagem com o link da caixa abaixo e mande para '+u.displayName+'.'); }
  }));
  list.querySelectorAll('[data-admin-toggle]').forEach(b=>b.addEventListener('click',()=>{
    const u=auth.users.find(x=>x.id===b.dataset.adminToggle); if(!u) return;
    u.active = u.active===false ? true : false;
    if(!u.active && auth.sessionUserId===u.id) auth.sessionUserId=null;
    saveAuth(); renderAdmin();
  }));
}
function wireAuth(){
  const setup=$('#setupForm');
  if(setup) setup.addEventListener('submit',async e=>{
    e.preventDefault();
    try{
      const name=$('#setupName').value.trim()||'Hiury';
      const username=normalizeUsername($('#setupUsername').value)||'hiury';
      const pass=$('#setupPassword').value, pass2=$('#setupPassword2').value;
      if(pass!==pass2) throw new Error('As senhas não conferem.');
      const user=await createUser({displayName:name,username,password:pass,role:'admin',
        profile:hiuryProfile(),goals:{kcal:2550,protein:185,waterMl:3300,steps:9000}});
      // Migração: copia os registros antigos (pré-login) para a conta do Hiury, sem apagar o original.
      try{
        const legacy=localStorage.getItem(LEGACY_STORE_KEY);
        if(legacy && !localStorage.getItem(userStoreKey(user.id))) localStorage.setItem(userStoreKey(user.id),legacy);
      }catch(err){}
      auth.sessionUserId=user.id; saveAuth(); enterApp();
    }catch(err){ authMsg(err.message||'Não deu para criar o acesso.'); }
  });
  const login=$('#loginForm');
  if(login) login.addEventListener('submit',async e=>{
    e.preventDefault();
    const username=normalizeUsername($('#loginUsername').value);
    const user=auth.users.find(u=>u.username===username);
    if(!user){ authMsg('Usuário não encontrado neste aparelho. Se recebeu um convite, abra o link que o Hiury te mandou.'); return; }
    if(user.active===false){ authMsg('Este usuário foi desativado pelo administrador.'); return; }
    if(!(await verifyPassword(user,$('#loginPassword').value))){ authMsg('Senha incorreta.'); return; }
    passwordPromptDeferred=false;
    auth.sessionUserId=user.id; saveAuth(); enterApp();
  });
  const invite=$('#inviteForm');
  if(invite) invite.addEventListener('submit',e=>{
    e.preventDefault();
    try{
      const { user }=importInvite(parseInvite($('#inviteCode').value));
      showAuth('login');
      $('#loginUsername').value=user.username;
      authMsg('Convite aceito, '+String(user.displayName).split(' ')[0]+'! Seu plano já está pronto — entre com a senha inicial que o Hiury te passou.',true);
      $('#loginPassword').focus();
    }catch(err){ authMsg(err.message||'Convite inválido.'); }
  });
  const change=$('#changeForm');
  if(change) change.addEventListener('submit',async e=>{
    e.preventDefault();
    const u=currentUser(); if(!u){ showAuth('login'); return; }
    const pass=$('#changePassword').value, pass2=$('#changePassword2').value;
    if(pass.length<6){ authMsg('A nova senha precisa ter pelo menos 6 caracteres.'); return; }
    if(pass!==pass2){ authMsg('As senhas não conferem.'); return; }
    const {salt,hash}=await hashPassword(pass);
    u.salt=salt; u.hash=hash; u.mustChangePassword=false; passwordPromptDeferred=false; saveAuth(); enterApp();
  });
  const changeLater=$('#changeLaterBtn');
  if(changeLater) changeLater.addEventListener('click',()=>{
    // Adiar não apaga o pedido: mustChangePassword continua true e o Perfil lembra.
    passwordPromptDeferred=true;
    enterApp();
  });
  const changeBackLogin=$('#changeBackLoginBtn');
  if(changeBackLogin) changeBackLogin.addEventListener('click',()=>{
    const u=currentUser();
    logout();
    showAuth('login');
    const lu=$('#loginUsername'); if(lu&&u) lu.value=u.username;
    const lp=$('#loginPassword'); if(lp) lp.focus();
  });
  const ob=$('#onboardingForm');
  if(ob) ob.addEventListener('submit',e=>{
    e.preventDefault();
    const u=currentUser(); if(!u){ showAuth('login'); return; }
    const profile={
      age:Number($('#obAge').value), heightCm:Number($('#obHeight').value),
      weightKg:parseFloat(String($('#obWeight').value).replace(',','.')),
      sex:$('#obSex').value, goal:$('#obGoal').value, level:$('#obLevel').value,
      frequency:Number($('#obFreq').value), injury:$('#obInjury').value.trim().slice(0,200)
    };
    if(!(profile.age>=12&&profile.age<=100)||!(profile.heightCm>=120&&profile.heightCm<=230)||!(profile.weightKg>=35&&profile.weightKg<=300)){
      authMsg('Confira idade (12–100), altura em cm (120–230) e peso em kg (35–300).'); return;
    }
    const name=$('#obName').value.trim(); if(name) u.displayName=name;
    const firstTime=!u.profile;
    u.profile=profile; u.goals=computeGoals(profile); saveAuth();
    if(firstTime){
      state=defaultState();
      if(!state.weights.length) state.weights=[{date:todayISO(),kg:profile.weightKg,waist:null}];
      saveState();
    }
    enterApp();
    alert('Plano criado, '+firstName()+'! Metas: '+u.goals.kcal.toLocaleString('pt-BR')+' kcal · '+u.goals.protein+' g de proteína · '+(u.goals.waterMl/1000).toLocaleString('pt-BR')+' L de água · '+u.goals.steps.toLocaleString('pt-BR')+' passos. Ficha Upper/Lower na aba Treino e dieta na aba Dieta.');
  });
  const create=$('#adminCreateForm');
  if(create){
    create.addEventListener('input',updateAdminPreview);
    create.addEventListener('change',updateAdminPreview);
    updateAdminPreview();
    create.addEventListener('submit',async e=>{
      e.preventDefault();
      const msg=$('#adminMsg');
      try{
        const profile=readAdminProfile();
        if(!profile) throw new Error('Confira idade (12–100), altura em cm (120–230) e peso em kg (35–300) do amigo.');
        const password=$('#adminPassword').value;
        const user=await createUser({ displayName:$('#adminName').value, username:$('#adminUsername').value,
          password, role:'user', profile, goals:computeGoals(profile), mustChangePassword:true });
        const message=inviteMessageFor(user,password);
        const box=$('#adminInviteResult');
        if(box){ box.hidden=false; box.value=message; box.select(); }
        let copied=false;
        try{ await navigator.clipboard.writeText(message); copied=true; }catch(err){}
        if(msg) msg.textContent='Usuário @'+user.username+' criado com o plano pronto. '+(copied?'Mensagem com o link copiada — é só colar no WhatsApp dele.':'Copie a mensagem com o link abaixo e mande no WhatsApp dele.');
        create.reset(); updateAdminPreview(); renderAdmin();
        const box2=$('#adminInviteResult');
        if(box2){ box2.hidden=false; box2.value=message; }
      }catch(err){ if(msg) msg.textContent=err.message||'Não deu para criar o usuário.'; }
    });
  }
  const back=$('#authBackToApp');
  if(back) back.addEventListener('click',()=>enterApp());
}

function renderAll(){ GOALS=userGoals(); renderWorkout(); renderDiet(); renderWeights(); renderProfile(); renderChat(); }

const APP_VERSION='v17 troca de senha opcional';
if('serviceWorker' in navigator){
  let refreshing=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(refreshing) return;
    if(sessionStorage.getItem('sw-reloaded-v17')) return;
    refreshing=true;
    sessionStorage.setItem('sw-reloaded-v17','1');
    window.location.reload();
  });
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('sw.js?v=17',{updateViaCache:'none'})
      .then(reg=>{
        reg.update().catch(()=>{});
        reg.addEventListener('updatefound',()=>{
          const nw=reg.installing;
          if(!nw) return;
          nw.addEventListener('statechange',()=>{
            if(nw.state==='installed' && navigator.serviceWorker.controller){
              nw.postMessage('SKIP_WAITING');
            }
          });
        });
        setInterval(()=>reg.update().catch(()=>{}), 60*60*1000);
      })
      .catch(()=>{});
  });
}
