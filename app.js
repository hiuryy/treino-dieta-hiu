'use strict';
/* BemVivIA - PWA standalone, dados locais (localStorage). */

/* ---------- Contas locais, login e gestão (v18) ----------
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
    if(a && Array.isArray(a.users)){ a.users.forEach(u=>{ if(u && u.isAdmin===true && u.role!=='admin') u.role='admin'; }); return a; } }catch(e){}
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
function isAdminUser(u){ return !!u && (u.role === 'admin' || u.isAdmin === true); }
function isHiury(){ return isAdminUser(currentUser()); }
function inviteCodeFor(user){
  const payload = { v:2, username:user.username, displayName:user.displayName, salt:user.salt, hash:user.hash,
    profile:user.profile||null, goals:user.goals||null, customPlan:user.customPlan||null };
  return 'TREINO2.' + btoa(unescape(encodeURIComponent(JSON.stringify(payload)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function parseInvite(code){
  // Aceita o código puro ou o link inteiro colado, mesmo com quebras de linha/espaços
  // (WhatsApp às vezes quebra a mensagem) e com ou sem padding base64: a gestão gera
  // sem os '=' do fim e navegadores/WebViews estritos recusam atob() sem padding —
  // foi assim que o link do João Santiago caiu na tela "Primeiro acesso do Hiury".
  const compact = String(code||'').replace(/\s+/g,'');
  const m = compact.match(/TREINO[12]\.([A-Za-z0-9_-]+={0,2})/);
  if(!m) throw new Error('Convite inválido. Confira se o link foi copiado inteiro.');
  let b64 = m[1].replace(/-/g,'+').replace(/_/g,'/').replace(/=+$/,'');
  while(b64.length % 4) b64 += '=';
  let payload;
  try{ payload = JSON.parse(decodeURIComponent(escape(atob(b64)))); }
  catch(e){ throw new Error('Convite inválido ou cortado. Peça um link novo ao Hiury.'); }
  if(!payload.username || !payload.salt || !payload.hash) throw new Error('Convite incompleto. Peça um link novo ao Hiury.');
  return payload;
}
function inviteLinkFor(user){
  const base = location.origin + location.pathname.replace(/index\.html$/,'');
  return base + '#convite=' + inviteCodeFor(user);
}
function inviteMessageFor(user, password){
  return 'Oi, ' + String(user.displayName).split(' ')[0] + '! Te cadastrei no BemVivIA 💪 Abre este link:\n' +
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
  const hasCustomPlan=Object.prototype.hasOwnProperty.call(payload,'customPlan');
  const customPlan=hasCustomPlan ? sanitizeCustomPlan(payload.customPlan) : undefined;
  const existing=auth.users.find(u=>u.username===username);
  if(existing){
    // Já existe neste aparelho: atualiza nome/perfil/metas/ficha definidos pelo Hiury
    // e preserva os registros. A senha atual é preservada (o amigo pode já ter trocado),
    // EXCETO se a conta estiver como admin: convite nunca é de admin, então admin com o
    // login do convidado só acontece quando o link falhou e a pessoa recriou a conta na
    // tela "Primeiro acesso do Hiury" — nesse caso vale a senha inicial do convite.
    const recreatedAsAdmin = isAdminUser(existing);
    if(payload.displayName) existing.displayName=String(payload.displayName).slice(0,60);
    if(profile){ existing.profile=profile; existing.goals=goals; }
    if(hasCustomPlan){ existing.customPlan=customPlan; writeCustomPlanToStore(existing,customPlan); }
    clampQueueForUser(existing);
    if(recreatedAsAdmin){
      existing.role='user'; delete existing.isAdmin;
      existing.salt=payload.salt; existing.hash=payload.hash; existing.mustChangePassword=true;
    }
    saveAuth();
    return { user:existing, created:false, resetToInvite:recreatedAsAdmin };
  }
  const user={ id:newId(), displayName:String(payload.displayName||username).slice(0,60), username,
    role:'user', active:true, salt:payload.salt, hash:payload.hash, profile, goals,
    customPlan:hasCustomPlan?customPlan:null,
    mustChangePassword:true, createdAt:new Date().toISOString() };
  auth.users.push(user); saveAuth();
  if(user.customPlan) writeCustomPlanToStore(user,user.customPlan);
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
const CARDIO = { id:'esteira-inclinada', name:'Cardio final · Esteira (todo treino)' };

/* ---------- Motor de fichas por foco x nível x frequência (v28) ----------
   Antes (v18-v27) o foco só mudava reps/descanso/cardio sobre a MESMA ficha.
   Agora foco, nível e frequência mudam os EXERCÍCIOS e a estrutura:
   - Iniciante: máquinas guiadas e movimentos simples/seguros, menos exercícios
     por sessão, técnica primeiro. Nada de agachamento livre com barra, terra
     romeno/convencional, búlgaro, remada curvada, paralelas ou supino reto
     logo de cara — a base é construída em máquina/cabo/peso corporal.
   - Intermediário: mistura máquinas + livres (supino reto/inclinado, remada
     unilateral, desenvolvimento com halteres, agachamento livre, hip thrust).
   - Avançado: livres compostos e variações (terra, hack, remada curvada,
     barra fixa, afundo caminhando, cabo), mais volume, pausa e drop set.
   - Perder gordura: multiarticulares com maior gasto, supersets (inter./av.),
     reps 12-15, descanso curto, core frequente, esteira 20-30 min.
   - Ganhar massa: compostos pesados primeiro, reps 6-10, descanso longo,
     progressão de carga explícita, isoladores de braço, esteira 10-15 min.
   - Recomposição: força + volume equilibrados; no perfil do Hiury
     (recomposição/intermediário/4x) é EXATAMENTE a ficha original dele,
     Upper A -> Lower A -> Upper B -> Lower B, aquecimento + esteira 15-20.
   - Manter: volume moderado, postura/variedade, esteira 15-20 min.
   Frequência define a divisão: 2-3x full body A/B/C diferentes entre si,
   4x upper/lower, 5x push/pull/legs + upper/lower, 6x push/pull/legs A/B.
   A fila continua sequencial, sem dia fixo. Ficha do print aprovado manda
   sobre a gerada e nunca é sobrescrita por troca de foco/nível.
   Exercícios fora da biblioteca de vídeos entram só com passo a passo em
   texto + demonstração animada (hasVideo:false) — nunca vídeo inventado. */
const EXTRA_EXERCISES=[
  { id:'supino-maquina', name:'Supino na máquina articulada', pattern:'press', hasVideo:false, cue:'Banco na altura em que as pegadas ficam na linha do meio do peito; ombros longe das orelhas.', steps:['Ajuste o banco e sente com as costas totalmente apoiadas.','Segure as pegadas e empurre para frente até quase estender os cotovelos.','Volte devagar até sentir alongar o peito, sem deixar o peso bater.'], alt:'Crucifixo na máquina ou supino com halteres leves.' },
  { id:'desenvolvimento-maquina', name:'Desenvolvimento na máquina', pattern:'overhead', hasVideo:false, cue:'Pegadas na altura das orelhas; não arqueie a lombar para empurrar.', steps:['Ajuste o banco e sente com as costas apoiadas.','Empurre as pegadas para cima até quase estender os cotovelos.','Desça controlando até a linha das orelhas.'], alt:'Elevação lateral leve ou desenvolvimento com halteres leves.' },
  { id:'remada-articulada-maquina', name:'Remada articulada na máquina', pattern:'row', hasVideo:false, cue:'Peito apoiado; puxe com as costas apertando as escápulas, sem encolher os ombros.', steps:['Ajuste o apoio do peito e sente firme.','Puxe as pegadas até os cotovelos passarem do tronco.','Volte devagar até alongar as costas.'], alt:'Remada baixa na polia.' },
  { id:'rosca-cabo', name:'Rosca no cabo (polia baixa)', pattern:'curl', hasVideo:false, cue:'Cotovelos colados no corpo; o cabo mantém tensão o movimento todo.', steps:['Barra reta ou corda na polia baixa, palmas para cima.','Flexione os cotovelos subindo até perto do peito.','Desça em 2-3 segundos sem deixar o peso bater.'], alt:'Rosca direta com barra ou halteres.' },
  { id:'triceps-maquina', name:'Tríceps na máquina', pattern:'triceps', hasVideo:false, cue:'Cotovelos parados e junto ao corpo; só o antebraço mexe.', steps:['Ajuste o banco e apoie os braços conforme a máquina.','Empurre as pegadas para baixo até quase estender.','Volte devagar até passar um pouco da paralela.'], alt:'Tríceps na corda.' },
  { id:'cadeira-flexora', name:'Cadeira flexora', pattern:'legcurl', hasVideo:false, cue:'Rolo logo acima dos calcanhares; quadril colado no banco.', steps:['Ajuste o encosto e trave as coxas com a almofada.','Flexione os joelhos trazendo o rolo para baixo do banco.','Volte devagar até quase estender, sem bater o peso.'], alt:'Mesa flexora.' },
  { id:'agachamento-goblet', name:'Agachamento goblet com halter', pattern:'squat', hasVideo:false, cue:'Halter colado no peito ajuda a manter o tronco ereto; joelhos acompanham os pés.', steps:['Segure um halter na vertical junto ao peito, pés na largura dos ombros.','Desça empurrando o quadril para trás até onde for confortável.','Suba empurrando o chão inteiro, sem deixar os joelhos caírem para dentro.'], alt:'Leg press ou agachamento só com peso do corpo.' },
  { id:'ponte-gluteo', name:'Ponte de glúteo', pattern:'hipthrust', hasVideo:false, cue:'Aperte o glúteo por 1 segundo no topo; não arqueie a lombar.', steps:['Deite de costas, joelhos flexionados e pés no chão.','Empurre pelos calcanhares levantando o quadril até alinhar com as coxas.','Desça devagar sem relaxar totalmente embaixo.'], alt:'Hip thrust na máquina ou com barra leve.' },
  { id:'step-up', name:'Subida no caixote (step-up)', pattern:'lunge', hasVideo:false, cue:'Suba empurrando com a perna de cima, sem impulsionar com a de baixo.', steps:['Caixote ou banco firme na altura do joelho ou abaixo.','Apoie o pé inteiro em cima e suba até estender a perna.','Desça devagar controlando e repita; depois troque de perna.'], alt:'Agachamento goblet ou leg press unilateral leve.' },
  { id:'abdominal-maquina', name:'Abdominal na máquina', pattern:'plank', hasVideo:false, cue:'Enrole o tronco pensando em aproximar costelas do quadril; não puxe com os braços.', steps:['Ajuste o banco e segure as pegadas junto ao peito.','Flexione o tronco para frente expirando o ar.','Volte devagar até alongar o abdômen.'], alt:'Prancha ou abdominal no cabo leve.' },
  { id:'panturrilha-leg-press', name:'Panturrilha no leg press', pattern:'calf', hasVideo:false, cue:'Só o tornozelo mexe; joelhos quase estendidos e travados com segurança.', steps:['Pontas dos pés na parte baixa da plataforma, calcanhares livres.','Empurre a plataforma só com a ponta dos pés.','Volte devagar até alongar bem a panturrilha.'], alt:'Panturrilha em pé ou sentado.' },
  { id:'supino-halteres', name:'Supino reto com halteres', pattern:'press', hasVideo:false, cue:'Halteres descem ao lado do peito; punhos firmes e alinhados.', steps:['Deite com os halteres sobre o peito e pés firmes no chão.','Desça controlando até os cotovelos ficarem na linha do tronco.','Empurre para cima sem bater os halteres um no outro.'], alt:'Supino com barra ou na máquina.' },
  { id:'remada-curvada-barra', name:'Remada curvada com barra', pattern:'row', hasVideo:false, cue:'Costas retas e tronco firme; puxe a barra para o umbigo, sem balançar.', steps:['Quadril para trás, tronco inclinado ~45 graus, barra na largura dos ombros.','Puxe os cotovelos para trás até a barra encostar no abdômen.','Desça controlando até alongar as costas, mantendo a lombar neutra.'], alt:'Remada baixa na polia ou articulada na máquina.' },
  { id:'barra-fixa-assistida', name:'Barra fixa (assistida se precisar)', pattern:'pulldown', hasVideo:false, cue:'Peito para a barra; desça até quase estender os braços, sem balançar.', steps:['Pegada aberta, palmas para frente; use a máquina assistida ou elástico se ainda não fecha as reps.','Puxe até o queixo passar da barra.','Desça devagar controlando o corpo inteiro.'], alt:'Puxada frontal na polia alta.' },
  { id:'crucifixo-cabo', name:'Crucifixo no cabo (crossover)', pattern:'fly', hasVideo:false, cue:'Cotovelos levemente flexionados e fixos; pense em abraçar uma árvore.', steps:['Polias na altura dos ombros, um passo à frente e tronco firme.','Feche as mãos à frente do peito apertando 1 segundo.','Abra devagar até alongar sem forçar o ombro.'], alt:'Crucifixo na máquina.' },
  { id:'elevacao-lateral-cabo', name:'Elevação lateral no cabo', pattern:'lateral', hasVideo:false, cue:'Cabo passa atrás do corpo; suba guiando pelo cotovelo até a linha do ombro.', steps:['Polia baixa, pegue com a mão contrária e fique de lado para a máquina.','Eleve o braço para o lado até a altura do ombro.','Desça em 2-3 segundos sem deixar o peso bater.'], alt:'Elevação lateral com halteres.' },
  { id:'agachamento-hack', name:'Agachamento hack machine', pattern:'legpress', hasVideo:false, cue:'Costas coladas no encosto; desça até onde o quadril não descola.', steps:['Ombros sob as almofadas, pés no meio da plataforma.','Destrave e desça controlando até cerca de 90 graus de joelho.','Empurre sem travar os joelhos e trave no final da série.'], alt:'Leg press ou agachamento livre.' },
  { id:'levantamento-terra', name:'Levantamento terra convencional', pattern:'hinge', hasVideo:false, cue:'Barra colada nas pernas, costas retas e peito aberto; empurre o chão para longe.', steps:['Pés sob a barra, pegada logo fora das pernas, quadril mais alto que os joelhos.','Trave as costas, respire fundo e empurre o chão estendendo joelhos e quadril juntos.','Desça empurrando o quadril para trás até a barra tocar o chão, sem arredondar a lombar.'], alt:'Terra romeno ou hip thrust.' },
  { id:'flexora-em-pe', name:'Flexora em pé (unilateral)', pattern:'legcurl', hasVideo:false, cue:'Quadril colado no apoio; sem girar o tronco para ajudar.', steps:['Ajuste o rolo logo acima do calcanhar e segure nos apoios.','Flexione o joelho trazendo o calcanhar em direção ao glúteo.','Volte devagar e complete as reps antes de trocar de perna.'], alt:'Mesa flexora ou cadeira flexora.' },
  { id:'abducao-cabo', name:'Abdução de quadril no cabo', pattern:'abduction', hasVideo:false, cue:'Tronco firme e levemente inclinado; abra a perna sem girar o quadril.', steps:['Tornozeleira na polia baixa, segure no apoio da máquina.','Abra a perna para o lado até sentir o glúteo lateral.','Volte devagar sem deixar o peso bater e troque de lado.'], alt:'Cadeira abdutora.' },
  { id:'afundo-caminhando', name:'Afundo caminhando com halteres', pattern:'lunge', hasVideo:false, cue:'Passos longos, tronco ereto e joelho da frente acompanhando a ponta do pé.', steps:['Halteres ao lado do corpo, dê um passo longo à frente.','Desça até o joelho de trás quase tocar o chão.','Empurre com a perna da frente e já emende o próximo passo com a outra perna.'], alt:'Agachamento búlgaro ou afundo parado.' },
  { id:'abdominal-cabo', name:'Abdominal no cabo (ajoelhado)', pattern:'plank', hasVideo:false, cue:'Quadril parado; quem enrola é o tronco, expirando no esforço.', steps:['Ajoelhe de frente para a polia alta segurando a corda junto à cabeça.','Enrole o tronco para baixo aproximando costelas do quadril.','Volte devagar até alongar o abdômen.'], alt:'Abdominal na máquina ou prancha.' },
  { id:'paralelas-assistidas', name:'Paralelas (assistidas se precisar)', pattern:'triceps', hasVideo:false, cue:'Tronco mais ereto foca tríceps; desça só até onde o ombro fica confortável.', steps:['Apoie-se nas barras ou na máquina assistida, braços estendidos.','Desça flexionando os cotovelos até cerca de 90 graus.','Empurre de volta até quase estender, sem travar.'], alt:'Tríceps na corda ou na máquina.' }
];
const EXERCISE_CATALOG={};
DAYS.forEach(d=>d.exercises.forEach(ex=>{ EXERCISE_CATALOG[ex.id]=Object.assign({hasVideo:true},ex); }));
EXTRA_EXERCISES.forEach(ex=>{ EXERCISE_CATALOG[ex.id]=Object.assign({sets:3,reps:'10-12',rest:75},ex); });
function planEx(id,sets,reps,rest,note){
  const base=EXERCISE_CATALOG[id];
  return Object.assign({},base,{sets:sets,reps:reps,rest:rest,note:note||''});
}
function planDay(id,label,title,focus,list,kind,warmup){ return {id:id,label:label,title:title,focus:focus,exercises:list,kind:kind||'',warmup:warmup||null}; }
const GOAL_SHORT={ perder:'Perder gordura', ganhar:'Ganhar massa', recomposicao:'Recomposição', manter:'Manter' };
const GOAL_PLAN_INFO={
  perder:{name:'Perder gordura · metabólico',cardio:'20–30',desc:'multiarticulares com maior gasto, supersets, reps altas, core frequente e cardio maior para gastar mais sem perder músculo'},
  ganhar:{name:'Ganhar massa · força + hipertrofia',cardio:'10–15',desc:'compostos pesados primeiro, descanso longo, progressão de carga e cardio leve para não roubar calorias do ganho'},
  recomposicao:{name:'Recomposição · força + volume',cardio:'15–20',desc:'força num dia, volume no outro, cardio moderado no fim'},
  manter:{name:'Manutenção · condicionamento',cardio:'15–20',desc:'volume moderado, postura e variedade para manter força, peso e condicionamento'}
};
/* Slots: o mesmo papel no treino, exercício diferente por nível. */
const PLAN_SLOTS={
  pushMain:{type:'compound',iniciante:'supino-maquina',intermediario:'supino-reto',avancado:'supino-reto'},
  pushMainB:{type:'compound',iniciante:'crucifixo-maquina',intermediario:'supino-inclinado',avancado:'supino-inclinado'},
  pushFree:{type:'compound',iniciante:'supino-maquina',intermediario:'supino-halteres',avancado:'supino-halteres'},
  pullMain:{type:'compound',iniciante:'puxada-frontal',intermediario:'remada-baixa',avancado:'remada-curvada-barra'},
  pullMainB:{type:'compound',iniciante:'remada-baixa',intermediario:'remada-unilateral-maquina',avancado:'barra-fixa-assistida'},
  pullDown:{type:'accessory',iniciante:'puxada-frontal',intermediario:'puxada-frontal',avancado:'barra-fixa-assistida'},
  shoulderPress:{type:'compound',iniciante:'desenvolvimento-maquina',intermediario:'desenvolvimento-halteres',avancado:'desenvolvimento-halteres'},
  lateral:{type:'isolation',iniciante:'elevacao-lateral',intermediario:'elevacao-lateral',avancado:'elevacao-lateral'},
  chestIso:{type:'isolation',iniciante:'crucifixo-maquina',intermediario:'crucifixo-maquina',avancado:'crucifixo-cabo'},
  posture:{type:'isolation',iniciante:'face-pull',intermediario:'face-pull',avancado:'face-pull'},
  biceps:{type:'isolation',iniciante:'rosca-direta',intermediario:'rosca-direta',avancado:'rosca-direta'},
  bicepsB:{type:'isolation',iniciante:'rosca-direta',intermediario:'rosca-martelo',avancado:'rosca-martelo'},
  triceps:{type:'isolation',iniciante:'triceps-corda',intermediario:'triceps-corda',avancado:'triceps-testa'},
  tricepsB:{type:'isolation',iniciante:'triceps-corda',intermediario:'triceps-testa',avancado:'paralelas-assistidas'},
  quadMain:{type:'compound',iniciante:'leg-press',intermediario:'agachamento-livre',avancado:'agachamento-livre'},
  quadMainB:{type:'compound',iniciante:'agachamento-goblet',intermediario:'leg-press',avancado:'agachamento-hack'},
  hinge:{type:'compound',iniciante:'ponte-gluteo',intermediario:'terra-romeno',avancado:'terra-romeno'},
  hingeHeavy:{type:'compound',iniciante:'hip-thrust',intermediario:'hip-thrust',avancado:'levantamento-terra'},
  quadIso:{type:'isolation',iniciante:'cadeira-extensora',intermediario:'cadeira-extensora',avancado:'cadeira-extensora'},
  hamIso:{type:'isolation',iniciante:'mesa-flexora',intermediario:'mesa-flexora',avancado:'flexora-em-pe'},
  glute:{type:'accessory',iniciante:'cadeira-abdutora',intermediario:'hip-thrust',avancado:'hip-thrust'},
  gluteB:{type:'isolation',iniciante:'ponte-gluteo',intermediario:'cadeira-abdutora',avancado:'abducao-cabo'},
  unilateral:{type:'accessory',iniciante:'step-up',intermediario:'agachamento-bulgaro',avancado:'afundo-caminhando'},
  calfPe:{type:'calf',iniciante:'panturrilha-pe',intermediario:'panturrilha-pe',avancado:'panturrilha-pe'},
  calfSentado:{type:'calf',iniciante:'panturrilha-sentado',intermediario:'panturrilha-sentado',avancado:'panturrilha-sentado'},
  calfLeg:{type:'calf',iniciante:'panturrilha-leg-press',intermediario:'panturrilha-leg-press',avancado:'panturrilha-pe'},
  core:{type:'core',iniciante:'prancha',intermediario:'prancha',avancado:'prancha'},
  coreB:{type:'core',iniciante:'prancha',intermediario:'abdominal-maquina',avancado:'abdominal-cabo'}
};
function slotsFor(kind,goal,level){
  const T={
    upperA:{ perder:['pushFree','pullMain','shoulderPress','pullDown','posture','core'],
      ganhar:['pushMain','pullMain','shoulderPress','biceps','triceps','lateral'],
      recomposicao:['pushMain','pullMain','shoulderPress','pullDown','posture','biceps'],
      manter:['pushMain','pullMain','chestIso','posture','core'] },
    upperB:{ perder:['pushMainB','pullMainB','lateral','triceps','posture','coreB'],
      ganhar:['pushMainB','pullMainB','chestIso','lateral','bicepsB','tricepsB'],
      recomposicao:['pushMainB','pullMainB','chestIso','lateral','bicepsB','tricepsB','posture'],
      manter:['pushMainB','pullMainB','lateral','posture','bicepsB','core'] },
    lowerA:{ perder:['quadMain','unilateral','quadMainB','hamIso','calfLeg','core'],
      ganhar:['quadMain','quadMainB','quadIso','unilateral','calfPe'],
      recomposicao:['quadMain','quadMainB','quadIso','gluteB','calfPe','core'],
      manter:['quadMain','unilateral','hamIso','calfPe','core'] },
    lowerB:{ perder:['hinge','glute','quadIso','gluteB','calfSentado','coreB'],
      ganhar:['hingeHeavy','glute','hamIso','gluteB','calfSentado'],
      recomposicao:['hinge','glute','hamIso','gluteB','calfSentado','coreB'],
      manter:['hinge','glute','hamIso','calfLeg','core'] },
    fullA:{ perder:['quadMain','pushMain','pullMain','hinge','calfPe','core'],
      ganhar:['quadMain','pushMain','pullMain','hinge','biceps','triceps'],
      recomposicao:['quadMain','pushMain','pullMain','glute','posture','core'],
      manter:['quadMain','pushMain','pullMain','hinge','core'] },
    fullB:{ perder:['quadMainB','pushMainB','pullMainB','glute','posture','coreB'],
      ganhar:['hingeHeavy','pushMainB','pullMainB','quadIso','bicepsB','tricepsB'],
      recomposicao:['quadMainB','pushMainB','pullMainB','hamIso','lateral','core'],
      manter:['quadMainB','pushMainB','pullMainB','gluteB','coreB'] },
    fullC:{ perder:['unilateral','shoulderPress','pullDown','hamIso','calfSentado','core'],
      ganhar:['quadMain','shoulderPress','pullDown','glute','lateral','calfPe'],
      recomposicao:['hinge','shoulderPress','pullDown','quadIso','biceps','coreB'],
      manter:['unilateral','shoulderPress','posture','hamIso','calfSentado'] },
    push:{ perder:['pushMain','pushMainB','shoulderPress','chestIso','lateral','core'],
      ganhar:['pushMain','pushMainB','shoulderPress','chestIso','triceps','lateral'],
      recomposicao:['pushMain','pushMainB','shoulderPress','lateral','triceps','posture'],
      manter:['pushMain','shoulderPress','chestIso','lateral','core'] },
    pushB:{ perder:['pushFree','shoulderPress','chestIso','lateral','triceps','coreB'],
      ganhar:['pushFree','pushMainB','shoulderPress','lateral','tricepsB','chestIso'],
      recomposicao:['pushFree','shoulderPress','chestIso','lateral','tricepsB','posture'],
      manter:['pushFree','shoulderPress','lateral','triceps','core'] },
    pull:{ perder:['pullMain','pullMainB','pullDown','posture','core'],
      ganhar:['pullMain','pullMainB','pullDown','biceps','bicepsB','posture'],
      recomposicao:['pullMain','pullMainB','pullDown','posture','biceps'],
      manter:['pullMain','pullDown','posture','biceps','core'] },
    pullB:{ perder:['pullMainB','pullMain','posture','biceps','coreB'],
      ganhar:['pullMainB','pullDown','pullMain','bicepsB','posture','lateral'],
      recomposicao:['pullMainB','pullDown','posture','bicepsB','core'],
      manter:['pullMainB','pullDown','posture','coreB'] },
    legs:{ perder:['quadMain','hinge','quadIso','hamIso','calfPe','core'],
      ganhar:['quadMain','hingeHeavy','quadMainB','hamIso','glute','calfSentado'],
      recomposicao:['quadMain','hinge','quadIso','glute','calfPe','core'],
      manter:['quadMain','hinge','hamIso','calfPe','core'] },
    legsB:{ perder:['hinge','glute','unilateral','hamIso','calfLeg','coreB'],
      ganhar:['hingeHeavy','quadMainB','glute','hamIso','calfPe','unilateral'],
      recomposicao:['hinge','glute','quadIso','hamIso','calfSentado','core'],
      manter:['hinge','glute','quadIso','calfSentado','core'] }
  };
  let list=((T[kind]||T.fullA)[goal]||T[kind].recomposicao).slice();
  if(level==='iniciante' && list.length>5){
    // Sessão mais curta: sai um isolador, nunca o core/postura.
    const drop=['lateral','biceps','triceps','chestIso','gluteB'].find(s=>list.includes(s));
    if(drop) list=list.filter(s=>s!==drop); else list=list.slice(0,5);
  }
  if(level==='avancado' && list.length<7){
    const extra={upperA:'tricepsB',upperB:'posture',lowerA:'coreB',lowerB:'core',fullA:'posture',fullB:'calfLeg',fullC:'coreB',push:'tricepsB',pushB:'core',pull:'coreB',pullB:'core',legs:'gluteB',legsB:'core'}[kind];
    if(extra && !list.includes(extra)) list.push(extra);
  }
  return list;
}
function rxFor(type,goal,level,frequency,age){
  const baseSets={ iniciante:{compound:3,accessory:2,isolation:2,core:2,calf:3},
    intermediario:{compound:3,accessory:3,isolation:3,core:3,calf:3},
    avancado:{compound:4,accessory:3,isolation:3,core:3,calf:4} };
  let sets=(baseSets[level]||baseSets.intermediario)[type]||3;
  if(goal==='ganhar' && type==='compound' && level!=='iniciante' && frequency<=4) sets+=1;
  if(goal==='manter' && level==='avancado' && type==='compound') sets=3;
  if(frequency>=6 && type==='compound' && sets>3) sets=3;
  let reps,rest;
  if(goal==='perder'){
    reps=type==='core'?'40s':(type==='calf'?'15':'12–15');
    rest=level==='iniciante'?60:(level==='avancado'?45:50);
    if(type==='compound' && level==='iniciante') rest=75;
  }else if(goal==='ganhar'){
    if(type==='compound'){ reps=level==='iniciante'?'10–12':(level==='avancado'?'5–8':'6–8'); rest=level==='iniciante'?90:(level==='avancado'?180:150); }
    else if(type==='accessory'){ reps='8–10'; rest=120; }
    else if(type==='core'){ reps='40s'; rest=60; }
    else { reps=type==='calf'?'12–15':'10–12'; rest=75; }
  }else if(goal==='manter'){
    reps=type==='core'?'40s':(type==='compound'?'10–12':'12–15');
    rest=type==='compound'?90:60;
  }else{ // recomposição
    if(type==='compound'){ reps=level==='iniciante'?'10–12':'6–10'; rest=level==='iniciante'?90:120; }
    else if(type==='accessory'){ reps='10–12'; rest=90; }
    else if(type==='core'){ reps='40s'; rest=60; }
    else { reps='12–15'; rest=60; }
  }
  if(age>=50) rest+=15; // recuperação um pouco maior, sem mudar o exercício
  return {sets:sets,reps:reps,rest:rest};
}
function noteFor(slot,type,goal,level,idx,total){
  const notes=[];
  if(goal==='perder' && level!=='iniciante' && idx%2===0 && idx+1<total)
    notes.push('Superset com o próximo exercício: faça os dois seguidos e descanse só depois do par.');
  if(goal==='perder' && level==='iniciante')
    notes.push('Ritmo contínuo e técnica limpa: descanso curto, sem correr na execução.');
  if(goal==='ganhar' && type==='compound' && level!=='iniciante')
    notes.push('Progressão: fechou o topo das reps em todas as séries com técnica, suba 2,5 kg na próxima sessão.');
  if(level==='avancado' && type==='compound' && goal!=='perder')
    notes.push('Pausa de 1s no ponto mais difícil de cada repetição.');
  if(level==='avancado' && type==='isolation' && goal!=='perder')
    notes.push('Última série: drop set — reduza ~30% da carga e continue até perto da falha técnica, se estiver recuperado.');
  if(level==='iniciante')
    notes.push('Técnica primeiro: pare 2–3 reps antes da falha; a carga só sobe quando o movimento estiver limpo.');
  if(goal==='manter') notes.push('Esforço moderado e sustentável: sair do treino bem, não destruído.');
  if(goal==='recomposicao' && level!=='iniciante') notes.push('Carga desafiadora com técnica limpa: força e volume no mesmo plano.');
  return notes.slice(0,2).join(' ');
}
function injurySwaps(profile){
  const text=String(profile.injury||'').toLowerCase();
  if(!text || /sem les|sem dor|nenhum/.test(text)) return {};
  const swaps={};
  if(/joelho/.test(text)){ swaps['agachamento-bulgaro']='agachamento-goblet'; swaps['afundo-caminhando']='step-up'; swaps['agachamento-hack']='leg-press'; swaps['agachamento-livre']='leg-press'; }
  if(/ombro/.test(text)){ swaps['desenvolvimento-halteres']='elevacao-lateral'; swaps['desenvolvimento-maquina']='elevacao-lateral'; swaps['supino-inclinado']='crucifixo-maquina'; swaps['paralelas-assistidas']='triceps-corda'; }
  if(/lombar|coluna|hérnia|hernia|costas/.test(text)){ swaps['levantamento-terra']='hip-thrust'; swaps['terra-romeno']='ponte-gluteo'; swaps['remada-curvada-barra']='remada-baixa'; swaps['agachamento-livre']='leg-press'; }
  return swaps;
}
function warmupFor(kind,title,firstEx,profile){
  const mobility={
    upper:'Mobilidade de ombro: círculos de braço 10x para cada lado + rotação externa com elástico/cabo leve 2×12.',
    push:'Mobilidade de ombro e peito: círculos de braço 10x para cada lado + abertura de peito na parede 8x.',
    pull:'Mobilidade de ombro e torácica: círculos de braço 10x para cada lado + gato-camelo 8x.',
    lower:'Mobilidade: agachamento só com peso do corpo 2×10 + mobilidade de tornozelo encostando o joelho na parede 8x por lado.',
    legs:'Mobilidade: agachamento só com peso do corpo 2×10 + 90/90 de quadril sentado 6x por lado.',
    full:'Mobilidade geral: círculos de braço 10x para cada lado + agachamento com peso do corpo 1×10 + 90/90 de quadril 6x por lado.'
  }[kind]||'Mobilidade das articulações que o treino de hoje mais usa, 8–10 repetições por movimento.';
  const activation={
    upper:'Ativação: face pull leve ou remada no cabo bem leve 2×12, apertando as escápulas.',
    push:'Ativação: crucifixo na máquina bem leve 1×15 + elevação lateral leve 1×12.',
    pull:'Ativação: puxada frontal bem leve 1×12 + face pull leve 1×12.',
    lower:'Ativação: ponte de glúteo 2×12 apertando 1s no topo + cadeira extensora bem leve 1×15.',
    legs:'Ativação: ponte de glúteo 2×12 + cadeira abdutora leve 1×15.',
    full:'Ativação: ponte de glúteo 1×12 + face pull leve 1×12.'
  }[kind]||'Ativação leve do primeiro grupo muscular, 1–2 séries bem leves.';
  const first=firstEx?firstEx.name:'primeiro exercício';
  const ramp=profile.level==='iniciante'
    ? 'Séries de reconhecimento do primeiro exercício ('+first+'): 1×12 bem leve e 1×8 um pouco mais pesado, só para ajustar a máquina e a técnica antes das séries de trabalho.'
    : 'Séries de aquecimento do primeiro exercício ('+first+'): 1×12 bem leve, 1×8 com ~50% e 1×4 com ~70% da carga de trabalho, descansando 60–90s entre elas.';
  const items=['Geral leve: 3–5 min de esteira ou bike em ritmo leve (dá pra conversar).',mobility,activation,ramp];
  if(profile.age>=50) items.splice(1,0,'Com 50+: capriche 2 min extras na mobilidade antes da carga — articulação aquecida rende mais e reclama menos.');
  return { title:'Aquecimento · '+title, items:items };
}
const DAY_SPECS={
  fullA:{kind:'full',title:'Full Body A'}, fullB:{kind:'full',title:'Full Body B'}, fullC:{kind:'full',title:'Full Body C'},
  upperA:{kind:'upper',title:'Upper A'}, upperB:{kind:'upper',title:'Upper B'},
  lowerA:{kind:'lower',title:'Lower A'}, lowerB:{kind:'lower',title:'Lower B'},
  push:{kind:'push',title:'Push A · Empurrar'}, pushB:{kind:'push',title:'Push B · Empurrar'},
  pull:{kind:'pull',title:'Pull A · Puxar'}, pullB:{kind:'pull',title:'Pull B · Puxar'},
  legs:{kind:'legs',title:'Legs A · Pernas'}, legsB:{kind:'legs',title:'Legs B · Pernas'}
};
function dayFocusText(kind,goal,level){
  const byGoal={
    perder:'Gasto alto com técnica: multiarticulares, reps altas, descanso curto e core no fim da sessão.',
    ganhar:'Compostos pesados primeiro e progressão de carga: hoje é dia de construir músculo.',
    recomposicao:'Força + volume equilibrados para perder gordura sem abrir mão da massa magra.',
    manter:'Volume moderado e postura em dia: manter força, peso e condicionamento sem se esgotar.'
  };
  const byKind={ upper:'Superiores completos. ', lower:'Inferiores completos. ', full:'Corpo todo na mesma sessão. ',
    push:'Peito, ombros e tríceps. ', pull:'Costas, bíceps e postura. ', legs:'Pernas e glúteos. ' };
  const byLevel={ iniciante:'Máquinas guiadas e movimentos simples para aprender a técnica com segurança.',
    intermediario:'Mistura de máquinas e pesos livres.', avancado:'Livres compostos e variações, com técnicas de intensidade.' };
  return (byKind[kind]||'')+byGoal[goal]+' '+byLevel[level];
}
function generatedPlanDays(profile){
  const p=Object.assign({goal:'recomposicao',level:'intermediario',frequency:4,age:29,heightCm:175,weightKg:80,sex:'m',injury:''},profile||{});
  const swaps=injurySwaps(p);
  // Ficha original do Hiury: recomposição/intermediário/4x sem limitação que peça troca.
  if(p.goal==='recomposicao' && p.level==='intermediario' && p.frequency===4 && !Object.keys(swaps).length && p.age<60)
    return DAYS;
  const order=p.frequency<=2?['fullA','fullB']
    :p.frequency===3?['fullA','fullB','fullC']
    :p.frequency===4?['upperA','lowerA','upperB','lowerB']
    :p.frequency===5?['push','pull','legs','upperA','lowerB']
    :['push','pull','legs','pushB','pullB','legsB'];
  const goalSuffix={perder:' · Perder gordura',ganhar:' · Ganhar massa',recomposicao:'',manter:' · Manutenção'};
  return order.map((specKey,i)=>{
    const spec=DAY_SPECS[specKey];
    const slots=slotsFor(specKey,p.goal,p.level);
    const used=new Set();
    const exercises=[];
    slots.forEach((slot,idx)=>{
      const def=PLAN_SLOTS[slot]; if(!def) return;
      let id=def[p.level]||def.intermediario;
      let swapNote='';
      if(swaps[id]){ swapNote='Trocado por causa da limitação relatada ('+String(p.injury).slice(0,60)+'): versão mais amigável para a articulação. Se doer, pare e fale com o instrutor/profissional.'; id=swaps[id]; }
      if(p.age>=60 && (id==='agachamento-bulgaro'||id==='afundo-caminhando')){ id='step-up'; swapNote='Versão mais estável para proteger equilíbrio e joelhos.'; }
      if(used.has(id)) return;
      used.add(id);
      const rx=rxFor(def.type,p.goal,p.level,p.frequency,p.age);
      const note=[noteFor(slot,def.type,p.goal,p.level,idx,slots.length),swapNote].filter(Boolean).join(' ');
      exercises.push(planEx(id,rx.sets,rx.reps,rx.rest,note));
    });
    const title=spec.title+(goalSuffix[p.goal]||'');
    return planDay('d'+(i+1),(i+1)+'º da fila',title,dayFocusText(spec.kind,p.goal,p.level),exercises,spec.kind,
      warmupFor(spec.kind,spec.title,exercises[0],p));
  });
}
function goalPlanDays(goal,level,frequency){
  return generatedPlanDays({goal:goal,level:level||'intermediario',frequency:frequency||4});
}
function planBadge(user){
  const u=user||currentUser();
  if(activeCustomPlan(u)) return 'Ficha do print · '+(u&&u.profile?u.profile.frequency:4)+'x/semana';
  const p=u&&u.profile?u.profile:{goal:'recomposicao',level:'intermediario',frequency:4};
  return (GOAL_SHORT[p.goal]||GOAL_SHORT.recomposicao)+' · '+(LEVEL_LABELS[p.level]||LEVEL_LABELS.intermediario)+' · '+p.frequency+'x/semana';
}
function profilePlanNotes(user){
  const u=user||currentUser(); if(!u||!u.profile||activeCustomPlan(u)) return [];
  const p=u.profile, notes=[];
  const bmi=p.weightKg/Math.pow(p.heightCm/100,2);
  if(p.heightCm>=190) notes.push('Com '+p.heightCm+' cm, ajuste banco/encosto no último furo confortável e confira a amplitude: máquina mal ajustada rouba o exercício de quem é alto.');
  else if(p.heightCm<=155) notes.push('Com '+p.heightCm+' cm, aproxime o banco/encosto até alcançar as pegadas sem esticar demais o ombro; step ou anilha sob os pés ajuda no leg press e no supino.');
  if(bmi>=30) notes.push('Cardio de baixo impacto: esteira inclinada caminhando (sem correr) protege joelhos e tornozelos e gasta parecido — inclinação sobe, velocidade fica confortável.');
  if(p.age>=50) notes.push('Aquecimento um pouco mais longo e descanso com +15s já estão na sua ficha, para recuperar bem entre as séries.');
  if(p.injury && !/sem les|sem dor|nenhum/i.test(p.injury))
    notes.push('Limitação relatada: '+p.injury+'. Exercícios que forçam essa região foram trocados por versões mais amigáveis; dor não é meta — se doer, pare e procure o instrutor ou um profissional.');
  return notes;
}
function suggestedLoadText(ex,user){
  const u=user||currentUser(); if(!u||!u.profile) return '';
  const p=u.profile;
  const bodyweight=['prancha','ponte-gluteo','barra-fixa-assistida','paralelas-assistidas','step-up','afundo-caminhando','abdominal-maquina','abdominal-cabo'];
  if(bodyweight.includes(ex.id)) return 'Carga: peso do corpo'+(ex.id.includes('assistida')?' com assistência ajustada para fechar as reps com técnica':'')+' — comece leve e ajuste.';
  const perHand=['supino-inclinado','desenvolvimento-halteres','supino-halteres','elevacao-lateral','rosca-martelo','agachamento-bulgaro','agachamento-goblet'];
  const factor={'leg-press':0.9,'agachamento-hack':0.7,'agachamento-livre':0.5,'levantamento-terra':0.7,'terra-romeno':0.55,
    'hip-thrust':0.6,'supino-reto':0.45,'supino-maquina':0.35,'supino-halteres':0.18,'supino-inclinado':0.16,
    'desenvolvimento-halteres':0.12,'desenvolvimento-maquina':0.25,'remada-baixa':0.4,'remada-curvada-barra':0.45,
    'remada-unilateral-maquina':0.25,'remada-articulada-maquina':0.35,'puxada-frontal':0.45,'crucifixo-maquina':0.25,
    'crucifixo-cabo':0.12,'elevacao-lateral':0.06,'elevacao-lateral-cabo':0.08,'face-pull':0.15,'rosca-direta':0.18,
    'rosca-cabo':0.18,'rosca-martelo':0.1,'triceps-corda':0.2,'triceps-maquina':0.25,'triceps-testa':0.18,
    'cadeira-extensora':0.35,'mesa-flexora':0.3,'cadeira-flexora':0.3,'flexora-em-pe':0.15,'cadeira-abdutora':0.4,
    'abducao-cabo':0.12,'panturrilha-pe':0.5,'panturrilha-sentado':0.35,'panturrilha-leg-press':0.8,'agachamento-bulgaro':0.12}[ex.id];
  if(!factor) return '';
  const levelMul=p.level==='iniciante'?0.7:(p.level==='avancado'?1.25:1);
  const sexMul=p.sex==='f'?0.75:1;
  const round25=v=>Math.max(2.5,Math.round(v/2.5)*2.5);
  const base=p.weightKg*factor*levelMul*sexMul;
  const low=round25(base*0.8), high=Math.max(low+2.5,round25(base*1.1));
  const fmt=v=>String(v).replace('.',',');
  return 'Carga inicial sugerida: ~'+fmt(low)+'–'+fmt(high)+' kg'+(perHand.includes(ex.id)?' por mão':' no total')+
    ' (referência conservadora pelo seu peso e nível; máquinas variam — comece leve e ajuste para fechar as reps com técnica).';
}
function sanitizeCustomPlan(raw){
  if(!raw || typeof raw!=='object' || !Array.isArray(raw.days)) return null;
  const days=[];
  raw.days.slice(0,6).forEach((d,i)=>{
    if(!d || !Array.isArray(d.exercises)) return;
    const exercises=[];
    d.exercises.slice(0,9).forEach(e=>{
      // Ficha do print só entra com exercício da biblioteca de vídeos.
      if(!e || !EXERCISE_CATALOG[e.id] || EXERCISE_CATALOG[e.id].hasVideo===false) return;
      exercises.push({ id:e.id,
        sets:Math.min(6,Math.max(1,Number(e.sets)||3)),
        reps:String(e.reps||'10–12').slice(0,24),
        rest:Math.min(240,Math.max(30,Number(e.rest)||75)),
        note:String(e.note||'').slice(0,160) });
    });
    if(exercises.length>=2) days.push({ id:'print'+(i+1),
      label:(i+1)+'º da fila',
      title:String(d.title||('Treino '+(i+1))).slice(0,60),
      focus:String(d.focus||'Ficha personalizada a partir do print').slice(0,160),
      exercises:exercises });
  });
  if(!days.length) return null;
  return { title:String(raw.title||'Ficha do print').slice(0,80),
    cardioMinutes:Math.min(45,Math.max(5,Number(raw.cardioMinutes)||20)),
    summary:String(raw.summary||'').slice(0,300),
    source:'print', createdAt:raw.createdAt||new Date().toISOString(), days:days };
}
function customPlanDays(plan){
  return plan.days.map(d=>({ id:d.id,label:d.label,title:d.title,focus:d.focus,kind:'',
    exercises:d.exercises.map(e=>planEx(e.id,e.sets,e.reps,e.rest,e.note)) }));
}
function activeCustomPlan(user){
  const u=user||currentUser();
  if(u && u.customPlan){ const p=sanitizeCustomPlan(u.customPlan); if(p) return p; }
  if(!user && typeof state!=='undefined' && state && state.customPlan){
    const p=sanitizeCustomPlan(state.customPlan); if(p) return p;
  }
  return null;
}
function userDays(user){
  const custom=activeCustomPlan(user);
  if(custom) return customPlanDays(custom);
  const u=user||currentUser();
  return generatedPlanDays(u && u.profile ? u.profile : null);
}
function cardioMinutesText(user){
  const custom=activeCustomPlan(user);
  if(custom) return String(custom.cardioMinutes);
  const u=user||currentUser();
  if(isAdminUser(u)) return '15–20'; // regra do Hiury: esteira 15-20 no fim de todo treino dele
  const p=u&&u.profile?u.profile:{goal:'recomposicao',level:'intermediario'};
  if(p.goal==='perder') return p.level==='iniciante'?'20–25':(p.level==='avancado'?'25–30':'20–30');
  if(p.goal==='ganhar') return '10–15';
  return '15–20';
}
function planSummary(user){
  const custom=activeCustomPlan(user);
  if(custom) return 'Ficha personalizada do print ('+custom.title+'): '+custom.days.map(d=>d.title).join(' → ')+
    ', aquecimento no início e esteira '+custom.cardioMinutes+' min no fim. Vídeos da biblioteca em cada exercício. Trocar foco/nível não sobrescreve esta ficha.';
  const u=user||currentUser();
  const p=u&&u.profile?u.profile:{goal:'recomposicao',level:'intermediario',frequency:4};
  const info=GOAL_PLAN_INFO[p.goal]||GOAL_PLAN_INFO.recomposicao;
  const division=p.frequency<=3?'full body':(p.frequency===4?'upper/lower':(p.frequency===5?'push/pull/legs + upper/lower':'push/pull/legs A/B'));
  return 'Ficha '+planBadge(u)+' ('+division+'): '+userDays(u).map(d=>d.title).join(' → ')+'. '+info.desc+
    '; exercícios escolhidos pelo foco e pelo nível, aquecimento no início e esteira '+cardioMinutesText(u)+' min no fim.';
}
function writeCustomPlanToStore(user,plan){
  try{
    const key=userStoreKey(user.id);
    let st={};
    try{ st=JSON.parse(localStorage.getItem(key)||'{}')||{}; }catch(e){}
    if(plan) st.customPlan=plan; else delete st.customPlan;
    if(!st.queue || typeof st.queue!=='object') st.queue={nextIndex:0,history:[],postponements:[]};
    // Preserva a posição da fila (só encaixa no tamanho novo da ficha).
    const len=Math.max(1,userDays(Object.assign({},user,{customPlan:plan})).length);
    st.queue.nextIndex=((st.queue.nextIndex||0)%len+len)%len;
    localStorage.setItem(key,JSON.stringify(st));
  }catch(e){}
}
function clampQueueForUser(user){
  // Troca de foco/nível/frequência regenera a ficha na hora, preservando
  // registros e a posição da fila quando possível (módulo do novo tamanho).
  try{
    const len=Math.max(1,userDays(user).length);
    const key=userStoreKey(user.id);
    let st=null;
    try{ st=JSON.parse(localStorage.getItem(key)||'null'); }catch(e){}
    if(st && st.queue && Number.isInteger(st.queue.nextIndex)){
      st.queue.nextIndex=((st.queue.nextIndex%len)+len)%len;
      localStorage.setItem(key,JSON.stringify(st));
    }
    if(currentUser() && currentUser().id===user.id && typeof state!=='undefined' && state.queue)
      state.queue.nextIndex=((state.queue.nextIndex%len)+len)%len;
  }catch(e){}
}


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
  if(!Number.isInteger(st.queue.nextIndex) || st.queue.nextIndex<0) st.queue.nextIndex=0;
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
  if(ex.hasVideo===false){
    // Sem vídeo na biblioteca: demonstração animada + passo a passo em texto.
    // Nunca inventar vídeo nem mandar para link externo como substituto.
    return demoSVG(ex.pattern||'press',ex.name).replace('</figcaption>',' · exercício sem vídeo na biblioteca ainda: siga o passo a passo abaixo</figcaption>');
  }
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
let selectedDay=(userDays()[state.queue.nextIndex%userDays().length]||userDays()[0]).id;
let queueNotice='';
const $=s=>document.querySelector(s);

function exSets(ex){
  // Séries já vêm prontas da matriz foco x nível (v28) ou da ficha do print.
  return ex.sets;
}
function previousLoad(exId){
  const keys=Object.keys(state.sets).filter(k=>k.includes('|'+exId+'|')).sort().reverse();
  for(const k of keys){ const v=state.sets[k]; if(v && v.load) return v.load; }
  return null;
}

/* ---------- Fila de treinos (sem dia fixo, vale os 7 dias) ---------- */
function nextDay(){ const days=userDays(); return days[state.queue.nextIndex%days.length]; }
function queueOrder(){ const days=userDays(); return days.map((_,i)=>days[(state.queue.nextIndex+i)%days.length]); }
function isoOf(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function markDone(){
  const day=nextDay(); const now=new Date();
  state.queue.history.push({dayId:day.id,title:day.title,date:todayISO(),completedAt:now.toISOString()});
  state.queue.nextIndex=(state.queue.nextIndex+1)%userDays().length;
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
  const idx=userDays().findIndex(d=>d.id===last.dayId);
  if(idx>=0) state.queue.nextIndex=idx;
  selectedDay=nextDay().id;
  queueNotice='↩️ Desfeito: '+last.title+' voltou a ser o próximo treino da fila.';
  saveState(); renderWorkout(); window.scrollTo({top:0,behavior:'smooth'});
}
function makeNext(dayId){
  const idx=userDays().findIndex(d=>d.id===dayId); if(idx<0) return;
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
  const days=userDays();
  if(!days.some(d=>d.id===selectedDay)) selectedDay=nextDay().id;
  renderDays();
  const day=days.find(d=>d.id===selectedDay);
  const isNext=nextDay().id===selectedDay;
  $('#todayTitle').textContent=day.title;
  $('#todayHint').textContent=planBadge()+' — '+day.focus+' Aquecimento no início, esteira '+cardioMinutesText()+' min no fim.';
  const _now=new Date(),_mon=new Date(_now.getFullYear(),_now.getMonth(),_now.getDate()-((_now.getDay()+6)%7));
  const _done=state.queue.history.filter(h=>h.date>=isoOf(_mon)).length;
  const _freq=(currentUser()&&currentUser().profile?currentUser().profile.frequency:4)||4;
  const _ring=$('#weekRing'); if(_ring){_ring.style.setProperty('--p',Math.min(100,_done/_freq*100)); $('#weekRingValue').textContent=Math.min(_done,_freq)+'/'+_freq;}
  const date=todayISO();
  const ds=dayState(date);
  const warm=day.warmup||WARMUPS[day.id]||{title:'Aquecimento · '+day.title,items:[
    'Geral leve: 3–5 min de esteira ou bike em ritmo leve (dá pra conversar).',
    'Mobilidade das articulações que o treino de hoje mais usa, 8–10 repetições por movimento.',
    'Ativação leve do primeiro grupo muscular, 1–2 séries bem leves.',
    'Série de aquecimento do primeiro exercício ('+(day.exercises[0]?day.exercises[0].name:'')+'): 1×10 bem leve, 1×6 com ~50% e 1×3 com ~70% da carga de trabalho.']};
  const warmKey=i=>day.id+':'+i;
  const warmupHtml='<details class="exercise" open><summary><div><h3>🔥 '+warm.title+'</h3><div class="meta">5–8 min · sempre antes de tudo</div></div><span class="badge">Comece aqui</span></summary>'+
    '<div class="exercise-body">'+exerciseVideo({id:'esteira-inclinada',name:'Aquecimento geral leve na esteira'})+
    '<p class="cue"><strong>Regra:</strong> nenhum treino começa direto na carga. Faça na ordem e marque cada item.</p>'+
    warm.items.map((item,i)=>'<label class="meal"><input type="checkbox" data-warmup="'+i+'" '+(ds.warmup[warmKey(i)]?'checked':'')+'><span><p>'+item+'</p></span></label>').join('')+
    '</div></details>';
  const cardioMin=cardioMinutesText();
  const _prof=currentUser()&&currentUser().profile;
  const _bmi=_prof?_prof.weightKg/Math.pow(_prof.heightCm/100,2):0;
  const _incline=isHiury()?'8–12%':(_bmi>=30?'5–8% caminhando, sem correr (baixo impacto para as articulações)':
    (_prof&&_prof.goal==='ganhar'?'0–5%, leve, para não roubar recuperação do ganho de massa':
    (_prof&&_prof.goal==='perder'&&_prof.level==='iniciante'?'5–10%':'8–12%')));
  const cardioHtml='<details class="exercise"><summary><div><h3>🏃 Cardio final · Esteira '+cardioMin+' min</h3><div class="meta">Sempre no final · '+cardioMin+' min</div></div><span class="badge">Fechar o treino</span></summary>'+
    '<div class="exercise-body">'+exerciseVideo(CARDIO)+
    '<ol class="steps"><li>Primeiros 2 min: plano ou inclinação baixa, velocidade confortável (ex.: 4,5–5,5 km/h).</li><li>Depois ajuste a inclinação para '+_incline+' e a velocidade para esforço moderado: dá pra falar frases curtas, sem se segurar no painel.</li><li>Complete '+cardioMin+' min no total. Nos treinos de perna, se a perna estiver muito pesada, baixe a inclinação — mas não pule o cardio.</li><li>Último 1 min: reduza inclinação e velocidade para desacelerar.</li></ol>'+
    '<p class="cue"><strong>Regra do seu plano:</strong> cardio na esteira no final de TODO treino, '+cardioMin+' min. É parte do treino, não opcional.</p>'+
    '<label class="meal"><input type="checkbox" data-cardio-done '+(ds.cardioDone?'checked':'')+'><span><h3>Cardio feito</h3><p>Marque ao terminar e registre os minutos.</p></span></label>'+
    '<div class="set-row"><strong>Min</strong><label>Minutos feitos<input type="number" min="0" max="120" inputmode="numeric" data-cardio-min value="'+(ds.cardioMin||'')+'" placeholder="'+cardioMin+'"></label><span></span><span></span></div>'+
    '</div></details>';
  const planNotes=profilePlanNotes();
  const planNotesHtml=planNotes.length?'<div class="cue"><strong>Sua ficha ('+planBadge()+'):</strong><br>'+planNotes.join('<br>')+'</div>':'';
  $('#workout').innerHTML=queueActionsHtml()+weekHtml()+calendarHtml()+planNotesHtml+warmupHtml+day.exercises.map((ex,idx)=>{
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
      (ex.note?'<p class="cue"><strong>Do seu plano:</strong> '+ex.note+'</p>':'')+
      '<p class="cue"><strong>Dica:</strong> '+ex.cue+'</p><p class="muted"><strong>Se estiver ocupado:</strong> '+ex.alt+'</p>'+
      (prev?'<p class="prev">Última carga registrada: <strong>'+prev+' kg</strong>. Tente igualar ou passar.</p>'
        :(suggestedLoadText(ex)?'<p class="prev">'+suggestedLoadText(ex)+'</p>':''))+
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
  try{ const data=JSON.parse(await file.text()); state=ensureQueue(Object.assign({sets:{},days:{},weights:[]},data)); if(state.customPlan&&currentUser()){currentUser().customPlan=sanitizeCustomPlan(state.customPlan);saveAuth();} selectedDay=nextDay().id; saveState(); renderAll(); alert('Backup importado.'); }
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
window.addEventListener('appinstalled',()=>{ $('#installStatus').textContent='App instalado. Abra pelo ícone “BemVivIA” na tela inicial.'; $('#installBtn').hidden=true; });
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
    nutri: 'Oi, '+nome+'! Sou sua Nutricionista IA do BemVivIA. Pergunte sobre refeições ou mande a foto do prato que eu estimo calorias e macros item a item e encaixo nas suas metas ('+g.kcal.toLocaleString('pt-BR')+' kcal · '+g.protein+' g de proteína).',
    personal: 'Bora, '+nome+'! Sou seu Personal IA do BemVivIA. Pergunte sobre técnica, carga e troca de exercício — ou toque em “📷 Foto do equipamento”, mande a foto da máquina e eu explico como executar, com vídeo da sua ficha quando o exercício corresponder.'
  };
}
const printProposals={}; // userId -> {plan} | {error} | {loading:true} (declarado antes do init: renderProfile usa no primeiro enterApp)
const printSelections={}; // userId -> [{file,url}] prints escolhidos aguardando envio (v24, até 20)
const MAX_PRINTS=20;
let pendingPhoto = null; // {base64, mimeType, previewUrl, thumb, mode} — foto pertence ao modo em que foi anexada
let coachNotice = '';
const EQUIPMENT_PROMPT = '📷 Foto do equipamento — analise com critério antes de concluir: descreva o que se vê (banco, rolos, cabos, pegadas), leia qualquer adesivo/nome/marca visível na máquina, compare máquinas parecidas, declare sua confiança e só afirme se tiver certeza. Se houver dúvida, diga as possibilidades e o que conferir. Com certeza, explique a execução passo a passo e mostre o vídeo da minha ficha se corresponder.';
const MEAL_PROMPT = '📷 Foto da minha refeição — analise item a item: calorias e macros de cada item, total e encaixe nas minhas metas.';
const LEGACY_PROMPTS = [
  '📷 Foto do equipamento — identifique a máquina, explique a execução passo a passo e mostre o vídeo da minha ficha se corresponder.',
  'Estou na academia e tirei foto deste equipamento.',
  'Analise esta foto da minha refeição item a item:'
];
function suggestedPromptFor(mode){ return mode==='personal' ? EQUIPMENT_PROMPT : MEAL_PROMPT; }
function isSuggestedPrompt(text){
  const t=String(text||'').trim();
  return t===MEAL_PROMPT || t===EQUIPMENT_PROMPT || LEGACY_PROMPTS.some(p=>t.startsWith(p));
}
function clearPendingPhoto(){
  pendingPhoto=null;
  const prev=chatEl('chatAttachPreview'); if(prev) prev.hidden=true;
  const input=chatEl('chatInput');
  if(input && isSuggestedPrompt(input.value)) input.value='';
}
function setCoachMode(mode){
  const coach=ensureCoach();
  if(coach.mode===mode){ renderChat(); return; }
  // Trocar de especialista descarta foto pendente do outro modo e limpa a
  // mensagem sugerida: Nutrição é só nutrição, Personal é só treino.
  if(pendingPhoto && pendingPhoto.mode!==mode){
    clearPendingPhoto();
    coachNotice='Foto removida ao trocar de especialista — anexe de novo aqui se quiser.';
  }else{
    const input=chatEl('chatInput');
    if(input && isSuggestedPrompt(input.value)) input.value='';
  }
  coach.mode=mode; saveState(); renderChat();
}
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
let chatAbort = null; // AbortController da análise em andamento (cancelar)
let lastFailedChat = null; // {content, photo, mode} p/ "Tentar de novo" sem perder a foto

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
  const mealCard = chatEl('mealCard');
  if(mealCard) mealCard.hidden = coach.mode !== 'nutri';
  const photoBtn = chatEl('chatPhotoBtn');
  if(photoBtn){
    photoBtn.setAttribute('aria-label', coach.mode === 'personal' ? 'Enviar foto do equipamento' : 'Anexar foto da refeição');
    photoBtn.title = coach.mode === 'personal' ? 'Foto do equipamento (Personal)' : 'Foto da refeição (Nutricionista)';
  }
  const chatInput = chatEl('chatInput');
  if(chatInput){
    if(isSuggestedPrompt(chatInput.value)) chatInput.value='';
    chatInput.placeholder = coach.mode === 'personal'
      ? 'Pergunte sobre treino, carga, técnica… ou anexe foto do equipamento 📷'
      : 'Pergunte sobre comida… ou anexe foto do prato 📷';
  }
  const attachLabel = chatEl('chatAttachLabel');
  if(attachLabel && pendingPhoto) attachLabel.textContent = pendingPhoto.mode==='personal'
    ? '🏋️ Foto do equipamento pronta (Personal) — toque Enviar ou escreva sua dúvida'
    : '🥗 Foto da refeição pronta (Nutricionista) — toque Enviar ou escreva sua dúvida';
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
      img.src = m.thumb; img.alt = m.mode === 'personal' ? 'Foto do equipamento enviada' : 'Foto da refeição enviada'; img.className = 'chat-thumb'; img.addEventListener('load', scrollChat);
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
  // v30: resposta do Personal com confiança média/baixa ganha botão rápido
  // para tirar outra foto já no modo Personal (fechar a identificação).
  if(coach.mode==='personal' && msgs.length && !(pendingPhoto && pendingPhoto.mode==='personal')){
    const last = msgs[msgs.length-1];
    if(last.role==='assistant' && /confian[çc]a\s+(m[ée]dia|baixa)|n[ãa]o tenho certeza|duas possibilidades/i.test(last.content||'')){
      const again = document.createElement('button');
      again.type='button'; again.className='coach-cta chat-again-photo';
      again.textContent='📷 Tirar outra foto da máquina';
      again.addEventListener('click', () => {
        setCoachMode('personal');
        const inp = chatEl('equipmentPhotoInput') || chatEl('chatPhotoInput');
        if(inp) inp.click();
      });
      box.appendChild(again);
    }
  }
  // v31: erro/timeout/cancelamento ganha "Tentar de novo" reenviando a
  // mesma foto, sem o aluno precisar anexar tudo outra vez.
  if(lastFailedChat && lastFailedChat.mode===coach.mode && !chatBusy){
    const retry = document.createElement('button');
    retry.type='button'; retry.className='coach-cta chat-retry';
    retry.textContent='↻ Tentar de novo' + (lastFailedChat.photo ? ' (mesma foto)' : '');
    retry.addEventListener('click', () => {
      const f = lastFailedChat; lastFailedChat = null;
      performChat(f.content, f.photo, f.mode, false);
    });
    box.appendChild(retry);
  }
  const quick = chatEl('chatQuick');
  if(quick){
    // v29: sugestões só em conversa vazia e sem foto pendente. Ao enviar
    // imagem ou mensagem, somem e fica só a conversa (não tampam a resposta).
    const showQuick = !msgs.length && !(pendingPhoto && pendingPhoto.mode===coach.mode);
    quick.hidden = !showQuick;
    quick.innerHTML = '';
    if(showQuick) coachQuick()[coach.mode].forEach(q => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = q;
      b.addEventListener('click', () => {
        if(q.includes('📷')){ setCoachMode(coach.mode); chatEl('chatPhotoInput').click(); return; }
        chatEl('chatInput').value = q; sendChat();
      });
      quick.appendChild(b);
    });
  }
  const status = chatEl('chatStatus');
  if(status) status.textContent = coachNotice || (COACH_API_URL
    ? 'Chat conectado ao servidor da IA.'
    : 'Falta conectar o servidor da IA (um passo) para eu responder aqui dentro.');
  coachNotice='';
  scrollChat();
}
function pushChat(role, content, thumb, videoId, mode){
  const coach = ensureCoach();
  coach.messages.push({ id: 'm' + Date.now() + '-' + Math.random().toString(36).slice(2,8), role, content, mode: mode||coach.mode, thumb: thumb || null, videoId: videoId || null, at: new Date().toISOString() });
  if(coach.messages.length > 80) coach.messages = coach.messages.slice(-80);
  saveState(); renderChat();
}
function showTyping(mode, photo){
  const box = chatEl('chatMessages'); if(!box) return null;
  const el = document.createElement('div');
  el.className = 'chat-msg assistant typing'; el.id = 'chatTyping';
  const label = document.createElement('span');
  label.className = 'typing-label';
  const base = photo && mode==='personal' ? 'Identificando a máquina…'
    : photo ? 'Analisando seu prato…' : 'Pensando…';
  const started = Date.now();
  const tick = () => {
    const secs = Math.floor((Date.now() - started) / 1000);
    label.textContent = base + (secs >= 2 ? ' ' + secs + 's' : '');
  };
  tick();
  const timer = setInterval(tick, 1000);
  el._stopTimer = () => clearInterval(timer);
  const dots = document.createElement('span'); dots.className = 'typing-dots';
  dots.innerHTML = '<i></i><i></i><i></i>';
  const cancel = document.createElement('button');
  cancel.type = 'button'; cancel.className = 'chat-cancel'; cancel.textContent = 'Cancelar';
  cancel.addEventListener('click', () => { if(chatAbort) chatAbort.abort(); });
  el.appendChild(label); el.appendChild(dots); el.appendChild(cancel);
  box.appendChild(el); scrollChat();
  return el;
}
async function compressPhoto(file,opts){
  const maxDim=(opts&&opts.maxDim)||1024, quality=(opts&&opts.quality)||0.82;
  const bitmap = await createImageBitmap(file).catch(() => null);
  let w, h, draw;
  if(bitmap){ w = bitmap.width; h = bitmap.height; draw = ctx => ctx.drawImage(bitmap, 0, 0, w, h); }
  else{
    const url = URL.createObjectURL(file);
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    w = img.naturalWidth; h = img.naturalHeight;
    draw = ctx => { ctx.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url); };
  }
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  ctx.save(); ctx.scale(scale, scale); draw(ctx); ctx.restore();
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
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
async function attachPhoto(file, mode){
  if(!file) return;
  const targetMode = mode==='personal' ? 'personal' : 'nutri';
  try{
    // v31: foto de equipamento em 1280px/JPEG 0.8 — equilíbrio entre ler o
    // adesivo e analisar rápido (1600/0.88 da v30 pesava e atrasava).
    // Se ainda ficar grande, recomprime menor. Refeição mantém o padrão.
    let photo = targetMode==='personal'
      ? await compressPhoto(file,{maxDim:1280,quality:0.8})
      : await compressPhoto(file);
    if(targetMode==='personal' && photo.base64.length>1800000){
      photo = await compressPhoto(file,{maxDim:1024,quality:0.75});
    }
    photo.mode = targetMode;
    pendingPhoto = photo;
    ensureCoach().mode = targetMode; saveState();
    const input = chatEl('chatInput');
    if(input && isSuggestedPrompt(input.value)) input.value='';
    chatEl('chatAttachImg').src = pendingPhoto.previewUrl;
    chatEl('chatAttachPreview').hidden = false;
    renderChat();
    chatEl('chatAttachPreview').hidden = false;
    if(input) input.focus();
  }catch(e){
    pushChat('assistant', 'Não consegui ler essa foto. Tente outra imagem, por favor.', null, null, targetMode);
  }
}
function coachProfilePayload(user){
  const u=user||currentUser(); if(!u || !u.profile) return undefined;
  const p=u.profile, g=userGoals();
  return { name:u.displayName, age:p.age, heightCm:p.heightCm, weightKg:p.weightKg, sex:p.sex,
    goal:GOAL_LABELS[p.goal]||p.goal, level:LEVEL_LABELS[p.level]||p.level, frequency:p.frequency,
    injury:p.injury||'', goals:g, isAdmin:isAdminUser(u),
    plan:(planBadge(u)+': '+userDays(u).map(d=>d.title+' ['+d.exercises.map(e=>e.name).join(', ')+']').join(' → ')+
      '; esteira '+cardioMinutesText(u)+' min no fim de todo treino').slice(0,900) };
}
async function performChat(content, photo, mode, appendUser){
  const coach = ensureCoach();
  coach.mode = mode; saveState();
  if(appendUser) pushChat('user', content, photo ? photo.thumb : null, null, mode);
  chatBusy = true;
  const sendBtn = chatEl('chatSendBtn'); if(sendBtn) sendBtn.disabled = true;
  const typing = showTyping(mode, photo);
  const stopTyping = () => { if(typing){ if(typing._stopTimer) typing._stopTimer(); typing.remove(); } };
  try{
    if(!COACH_API_URL){
      await new Promise(r => setTimeout(r, 700));
      stopTyping();
      pushChat('assistant', 'Sua pergunta ficou salva aqui no chat, '+firstName()+'. Falta só conectar o servidor da IA para eu responder direto aqui dentro.', null, null, mode);
      return;
    }
    // v31: foto de equipamento manda só a última mensagem (histórico
    // inteiro só atrasava a análise); texto mantém contexto curto.
    const history = (photo && mode==='personal')
      ? [{ role:'user', content }]
      : coach.messages.filter(m => m.mode === mode).slice(-12)
          .map(m => ({ role: m.role, content: m.content }));
    chatAbort = new AbortController();
    let timedOut = false;
    const timeoutMs = photo && mode==='personal' ? 20000 : 35000;
    const timer = setTimeout(() => { timedOut = true; if(chatAbort) chatAbort.abort(); }, timeoutMs);
    let res, data;
    try{
      res = await fetch(COACH_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: chatAbort.signal,
        body: JSON.stringify({
          mode: mode,
          task: 'chat',
          profile: coachProfilePayload(),
          messages: history,
          imageBase64: photo ? photo.base64 : undefined,
          imageMimeType: photo ? photo.mimeType : undefined
        })
      });
      data = await res.json().catch(() => ({}));
    }catch(e){
      clearTimeout(timer);
      stopTyping();
      lastFailedChat = { content, photo, mode };
      if(e && e.name === 'AbortError'){
        pushChat('assistant', timedOut
          ? 'A análise demorou demais e eu interrompi para não te deixar esperando. Sua foto ficou guardada — toca em “Tentar de novo” que eu reenvio a mesma foto.'
          : 'Análise cancelada. Sua foto ficou guardada — toca em “Tentar de novo” quando quiser.', null, null, mode);
      }else{
        pushChat('assistant', 'Sem conexão com o servidor da IA agora. Confira a internet e toca em “Tentar de novo” — sua foto ficou guardada.', null, null, mode);
      }
      return;
    }
    clearTimeout(timer);
    stopTyping();
    if(!res.ok || !data.reply){
      lastFailedChat = { content, photo, mode };
      pushChat('assistant', 'Ops, o servidor da IA não respondeu agora (' + res.status + '). Sua foto ficou guardada — toca em “Tentar de novo” que eu reenvio a mesma foto.', null, null, mode);
      return;
    }
    lastFailedChat = null;
    const parsed = parseVideoMarker(data.reply);
    pushChat('assistant', parsed.clean, null, parsed.videoId, mode);
  }finally{
    chatAbort = null;
    chatBusy = false;
    const btn = chatEl('chatSendBtn'); if(btn) btn.disabled = false;
    renderChat();
  }
}
async function sendChat(){
  if(chatBusy) return;
  const input = chatEl('chatInput');
  const text = input.value.trim();
  if(!text && !pendingPhoto) return;
  const coach = ensureCoach();
  const photo = pendingPhoto;
  // A foto manda no modo: foto anexada na Nutrição NUNCA vai como equipamento
  // e vice-versa. Mensagem sugerida antiga é trocada pela do modo certo.
  const mode = photo ? photo.mode : coach.mode;
  const content = (!text || isSuggestedPrompt(text))
    ? (photo ? suggestedPromptFor(mode) : text)
    : text;
  if(!content) return;
  input.value = ''; pendingPhoto = null;
  chatEl('chatAttachPreview').hidden = true;
  lastFailedChat = null;
  await performChat(content, photo, mode, true);
}
function wireCoach(){
  ensureCoach();
  document.querySelectorAll('[data-coach-mode]').forEach(b =>
    b.addEventListener('click', () => setCoachMode(b.dataset.coachMode)));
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
      attachPhoto(photoInput.files[0], ensureCoach().mode);
      photoInput.value = '';
    });
  }
  const remove = chatEl('chatAttachRemove');
  if(remove) remove.addEventListener('click', () => { clearPendingPhoto(); renderChat(); });
  const clear = chatEl('chatClear');
  if(clear) clear.addEventListener('click', () => {
    const modeNow=ensureCoach().mode;
    if(confirm('Limpar a conversa com '+(modeNow==='personal'?'o Personal':'a Nutricionista')+' neste aparelho? A outra conversa fica.')){
      const c=ensureCoach(); c.messages=c.messages.filter(m=>m.mode!==modeNow); saveState(); renderChat();
    }
  });
  // Botao da aba Dieta: leva ao chat ja com a foto anexada
  const mealBtn = chatEl('mealPhotoBtn'), mealInput = chatEl('mealPhotoInput');
  if(mealBtn && mealInput){
    mealBtn.addEventListener('click', () => mealInput.click());
    mealInput.addEventListener('change', async () => {
      const file = mealInput.files[0]; mealInput.value = '';
      if(!file) return;
      setCoachMode('nutri');
      const navBtn = document.querySelector('[data-tab="coach"]');
      if(navBtn) navBtn.click();
      await attachPhoto(file, 'nutri');
    });
  }
  // Card da Nutricionista: foto da refeicao/prato
  const mealCoachBtn = chatEl('mealCoachPhotoBtn'), mealCoachInput = chatEl('mealCoachPhotoInput');
  if(mealCoachBtn && mealCoachInput){
    mealCoachBtn.addEventListener('click', () => mealCoachInput.click());
    mealCoachInput.addEventListener('change', async () => {
      const file = mealCoachInput.files[0]; mealCoachInput.value = '';
      if(!file) return;
      setCoachMode('nutri');
      await attachPhoto(file, 'nutri');
    });
  }
  // Card do Personal: foto do equipamento na academia
  const equipBtn = chatEl('equipmentPhotoBtn'), equipInput = chatEl('equipmentPhotoInput');
  if(equipBtn && equipInput){
    equipBtn.addEventListener('click', () => equipInput.click());
    equipInput.addEventListener('change', async () => {
      const file = equipInput.files[0]; equipInput.value = '';
      if(!file) return;
      setCoachMode('personal');
      await attachPhoto(file, 'personal');
    });
  }
  renderChat();
}



/* ---------- Login, onboarding e gestão de usuários (v18) ---------- */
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
  if(u.customPlan) state.customPlan=sanitizeCustomPlan(u.customPlan);
  clearPendingPhoto();
  selectedDay=nextDay().id;
  hideAuth();
  const sub=$('#brandSub'); if(sub) sub.textContent=firstName()+' · '+planBadge(u);
  renderAll();
}
function logout(){
  clearPendingPhoto();
  clearInviteLogin();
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
let inviteLoginUsername=null; // login do convidado travado na tela de entrada (anti-autopreenchimento)
function clearInviteLogin(){
  inviteLoginUsername=null;
  const lu=$('#loginUsername'); if(lu) lu.readOnly=false;
  const title=$('#loginTitle'); if(title) title.textContent='Entrar no BemVivIA';
  const hint=$('#loginHint'); if(hint){ hint.hidden=true; hint.textContent=''; }
  const other=$('#loginOtherBtn'); if(other) other.hidden=true;
  const back=$('#loginBackSessionBtn'); if(back) back.hidden=true;
}
function showGuestLogin(user, opts){
  // Tela de entrada DO CONVIDADO: login criado pelo Hiury já preenchido e travado,
  // só a senha falta. Nunca mostra o login de outra conta nem pede recadastro.
  opts=opts||{};
  const session=currentUser();
  const otherSession = session && session.id!==user.id ? session : null;
  const first=String(user.displayName||user.username).split(' ')[0];
  showAuth('login');
  inviteLoginUsername=user.username;
  const title=$('#loginTitle'); if(title) title.textContent='Oi, '+first+'! 👋';
  const hint=$('#loginHint');
  if(hint){
    hint.hidden=false;
    hint.textContent = opts.created || opts.resetToInvite
      ? 'Seu acesso já foi criado pelo Hiury e seu plano está pronto. É só digitar a senha inicial que ele te passou.'
      : 'Seu plano foi atualizado neste aparelho. É só digitar a sua senha para entrar.';
  }
  const lu=$('#loginUsername'), lp=$('#loginPassword');
  const fill=()=>{
    if(inviteLoginUsername!==user.username) return;
    if(lu){ lu.value=user.username; lu.readOnly=true; }
    if(lp && document.activeElement!==lp) lp.value='';
  };
  fill();
  // Autopreenchimento do navegador pode sobrescrever depois do render: reafirma.
  requestAnimationFrame(fill);
  setTimeout(()=>{ if(inviteLoginUsername===user.username && lu) lu.value=user.username; },350);
  const other=$('#loginOtherBtn'); if(other) other.hidden=false;
  const back=$('#loginBackSessionBtn');
  if(back){
    back.hidden=!otherSession;
    if(otherSession) back.textContent='Voltar para minha conta (@'+otherSession.username+')';
  }
  authMsg(otherSession
    ? 'Você está logado como @'+otherSession.username+' neste aparelho. Para entrar como '+first+', digite a senha dele abaixo — ou volte para a sua conta.'
    : (opts.created || opts.resetToInvite
        ? 'Entre com o login @'+user.username+' e a senha inicial que o Hiury te passou.'
        : 'Entre com o login @'+user.username+' e a sua senha.'), true);
  if(lp) lp.focus();
}
function stripInviteFromUrl(){
  try{
    const params=new URLSearchParams(location.search||'');
    params.delete('convite');
    const qs=params.toString();
    history.replaceState(null,'',location.pathname+(qs?'?'+qs:''));
  }catch(e){}
}
function handleInviteFromUrl(){
  // Link de convite tem prioridade total na abertura — mesmo com sessão ativa ou
  // contas já existentes neste aparelho. Retorna true se havia convite na URL.
  const raw=(location.hash||'')+' '+(location.search||'');
  if(!/convite=/.test(raw)) return false;
  const m = raw.match(/convite=(TREINO[12]\.[A-Za-z0-9_-]+={0,2})/);
  stripInviteFromUrl();
  if(!m){
    clearInviteLogin(); showAuth('login');
    authMsg('Esse link de convite não funcionou (pode ter sido cortado ao copiar). Peça um link novo ao Hiury ou cole o código completo em “Recebi um convite” abaixo.');
    const det=$('#loginInviteDetails'); if(det) det.open=true;
    return true;
  }
  try{
    const result=importInvite(parseInvite(m[1]));
    const user=result.user, session=currentUser();
    if(session && session.id===user.id){
      // Já logado como o próprio convidado: plano atualizado, segue no app.
      clearInviteLogin(); enterApp();
      alert('Oi, '+String(user.displayName).split(' ')[0]+'! Seu plano foi atualizado pelo link de convite.');
      return true;
    }
    showGuestLogin(user,result);
    return true;
  }catch(err){
    // Convite inválido NUNCA cai na tela "Primeiro acesso do Hiury".
    clearInviteLogin(); showAuth('login');
    authMsg((err.message||'Convite inválido.')+' Você também pode colar o código completo em “Recebi um convite” abaixo.');
    const det=$('#loginInviteDetails'); if(det) det.open=true;
    return true;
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
    (g.waterMl/1000).toLocaleString('pt-BR')+' L de água · '+g.steps.toLocaleString('pt-BR')+' passos. '+
    planSummary({profile:profile,customPlan:null});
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
    '<li><strong>'+esc(u.displayName)+'</strong> (@'+esc(u.username)+')'+(isAdminUser(u)?' · administrador':' · usuário de teste')+'</li>'+
    (p?'<li>'+p.age+' anos, '+(p.heightCm/100).toLocaleString('pt-BR',{minimumFractionDigits:2})+' m, '+String(p.weightKg).replace('.',',')+' kg · '+esc(GOAL_LABELS[p.goal]||p.goal)+' · '+esc(LEVEL_LABELS[p.level]||p.level)+' · '+p.frequency+'x/semana.</li>'+
       (p.injury?'<li>Observação: '+esc(p.injury)+'</li>':''):'<li>Perfil ainda não preenchido.</li>')+
    '<li>Metas: ~'+g.kcal.toLocaleString('pt-BR')+' kcal/dia, '+g.protein+' g de proteína, '+(g.waterMl/1000).toLocaleString('pt-BR')+' L de água, '+g.steps.toLocaleString('pt-BR')+' passos.</li>'+
    '<li>'+esc(planSummary())+'</li>'+
    '<li>Se em 2–3 semanas a média de peso/cintura não andar na direção do objetivo, ajuste ~150 kcal e reavalie.</li></ul>'+
    (u.mustChangePassword?'<p class="muted" style="font-size:.85rem">🔐 Você ainda está com a senha inicial. Quando quiser, toque em “Trocar senha inicial agora” — não é obrigatório para usar o app.</p>':'')+
    '<div class="quick"><button type="button" id="editProfileBtn">Editar perfil e metas</button>'+
    '<button type="button" id="changePassBtn">'+(u.mustChangePassword?'Trocar senha inicial agora':'Trocar senha')+'</button>'+
    '<button type="button" id="logoutBtn" class="danger">Sair</button></div>'+
    '<div class="print-box"><h3>📷 Tem print do seu treino atual?</h3>'+
    '<p class="muted">Selecione até 20 prints/fotos da sua ficha de uma vez (pode ir adicionando). O Personal IA lê todos juntos, adapta ao seu foco e monta uma proposta. Você confere e só aplica se aprovar — cada exercício entra com o vídeo da biblioteca.</p>'+
    '<label class="file-label print-label">Selecionar prints do treino (até 20)<input type="file" accept="image/*" multiple data-print-file="'+u.id+'" hidden></label>'+
    (activeCustomPlan()?'<button type="button" class="btn-ghost" data-print-remove="'+u.id+'">Remover ficha do print (voltar ao plano por objetivo)</button>':'')+
    '<div data-print-area="'+u.id+'">'+printProposalHtml(u.id)+'</div></div>'+
    '<p class="muted" style="font-size:.85rem">Conta e dados ficam neste aparelho/navegador. Outro celular = outra cópia (sem sincronização nesta fase de teste).</p>';
  const ep=$('#editProfileBtn'); if(ep) ep.addEventListener('click',()=>{ showAuth('onboarding'); prefillOnboarding(); });
  const cp=$('#changePassBtn'); if(cp) cp.addEventListener('click',()=>showAuth('change'));
  const lo=$('#logoutBtn'); if(lo) lo.addEventListener('click',()=>{ if(confirm('Sair da conta neste aparelho?')) logout(); });
  try{ wirePrintAreas(box); }catch(e){ console.error(e); }
  renderAdmin();
}
function renderAdmin(){
  const card=$('#adminCard'); if(!card) return;
  const me=currentUser();
  if(!isAdminUser(me)){ card.hidden=true; return; }
  card.hidden=false;
  const list=$('#adminUserList'); if(!list) return;
  list.innerHTML=auth.users.map(u=>{
    const isMe=u.id===me.id;
    return '<div class="admin-user"><div class="admin-user-head"><strong>'+esc(u.displayName)+'</strong>'+
      '<span>@'+esc(u.username)+' · '+(u.role==='admin'?'admin':'teste')+' · '+(u.active===false?'desativado':'ativo')+
      (u.profile?' · '+u.profile.age+' anos · '+(u.profile.heightCm/100).toLocaleString('pt-BR',{minimumFractionDigits:2})+' m · '+String(u.profile.weightKg).replace('.',',')+' kg · '+esc(planBadge(u)):' · sem perfil (edite abaixo)')+'</span></div>'+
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
      (u.role!=='admin' ? '<div class="print-box"><h3>📷 Print do treino de '+esc(String(u.displayName).split(' ')[0])+'</h3>'+
      '<p class="muted">Plano atual: '+esc(planSummary(u))+'</p>'+
      '<p class="muted">Quando ela/ele mandar os prints da ficha atual, selecione até 20 de uma vez aqui: o Personal IA lê todos juntos, adapta ao foco cadastrado e mostra a proposta para você aprovar. Depois de aplicar, gere um novo link de convite para a ficha chegar no celular dela/dele.</p>'+
      '<label class="file-label print-label">Selecionar prints do treino (até 20)<input type="file" accept="image/*" multiple data-print-file="'+u.id+'" hidden></label>'+
      (u.customPlan?'<button type="button" class="btn-ghost" data-print-remove="'+u.id+'">Remover ficha do print</button>':'')+
      '<div data-print-area="'+u.id+'">'+printProposalHtml(u.id)+'</div></div>' : '')+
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
      clampQueueForUser(u); // ficha regenera pelo novo foco/nível, registros e fila preservados
    }
    if(passEl && passEl.value){
      if(passEl.value.length<6){ alert('A senha precisa ter pelo menos 6 caracteres.'); return; }
      const {salt,hash}=await hashPassword(passEl.value);
      u.salt=salt; u.hash=hash; if(u.id!==me.id) u.mustChangePassword=true;
    }
    saveAuth(); renderProfile(); alert('Usuário atualizado.'+(u.profile&&u.role!=='admin'?' '+goalsPreviewText(u.profile)+(u.customPlan?' Atenção: ele tem ficha do print aprovada, que continua mandando sobre a ficha por foco/nível até você removê-la.':'')+' Gere um novo link para ele receber os dados atualizados.':''));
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
  wirePrintAreas(list);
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
    clearInviteLogin();
    auth.sessionUserId=user.id; saveAuth(); enterApp();
  });
  const loginOther=$('#loginOtherBtn');
  if(loginOther) loginOther.addEventListener('click',()=>{
    clearInviteLogin();
    const lu=$('#loginUsername'), lp=$('#loginPassword');
    if(lu){ lu.value=''; lu.focus(); }
    if(lp) lp.value='';
    authMsg('');
  });
  const loginBack=$('#loginBackSessionBtn');
  if(loginBack) loginBack.addEventListener('click',()=>{ clearInviteLogin(); enterApp(); });
  const invite=$('#inviteForm');
  if(invite) invite.addEventListener('submit',e=>{
    e.preventDefault();
    try{
      const result=importInvite(parseInvite($('#inviteCode').value));
      const session=currentUser();
      if(session && session.id===result.user.id){ clearInviteLogin(); enterApp(); return; }
      showGuestLogin(result.user,result);
    }catch(err){ authMsg(err.message||'Convite inválido.'); }
  });

  document.querySelectorAll('.invite-request-form').forEach(form=>{
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const nome=form.nome.value.trim(), email=form.email.value.trim(), objetivo=form.objetivo.value;
      const subject=encodeURIComponent('Quero um convite do BemVivIA — '+nome);
      const body=encodeURIComponent('Oi! Quero solicitar um convite para testar o BemVivIA.\n\nNome: '+nome+'\nE-mail para receber o convite: '+email+'\nObjetivo: '+objetivo+'\n\nObrigado!');
      location.href='mailto:bemvivia@gmail.com?subject='+subject+'&body='+body;
      authMsg('Abrimos seu e-mail com a solicitação pronta para bemvivia@gmail.com — é só enviar. Se aprovado, o convite chega no e-mail que você informou.',true);
    });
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
    clearInviteLogin();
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
    clampQueueForUser(u); // trocar foco/nível/frequência regenera a ficha na hora
    if(firstTime){
      state=defaultState();
      if(!state.weights.length) state.weights=[{date:todayISO(),kg:profile.weightKg,waist:null}];
      saveState();
    }
    enterApp();
    alert('Plano '+(firstTime?'criado':'atualizado')+', '+firstName()+'! Metas: '+u.goals.kcal.toLocaleString('pt-BR')+' kcal · '+u.goals.protein+' g de proteína · '+(u.goals.waterMl/1000).toLocaleString('pt-BR')+' L de água · '+u.goals.steps.toLocaleString('pt-BR')+' passos. '+planSummary()+(activeCustomPlan()?' Sua ficha do print continua mandando sobre a ficha por foco/nível.':'')+' Dieta na aba Dieta.');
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


/* ---------- Print do treino -> ficha personalizada (v18) ----------
   O print vai para o Coach Personal (backend) com task 'workout-print'; a IA
   devolve JSON, o app valida cada exercício contra a biblioteca de vídeos,
   mostra a proposta e SÓ aplica após aprovação. Aplicada na gestão, a ficha
   entra no próximo link de convite para chegar no celular do amigo. */
function printSelectionHtml(userId){
  const sel=printSelections[userId]||[];
  if(!sel.length) return '';
  return '<div class="print-selection"><p class="muted" aria-live="polite"><strong>'+sel.length+'/'+MAX_PRINTS+'</strong> print'+(sel.length>1?'s':'')+' selecionado'+(sel.length>1?'s':'')+' — confira a prévia e toque em ler. Dá para selecionar mais (até '+MAX_PRINTS+') ou remover algum.</p>'+
    '<div class="print-thumbs">'+sel.map((it,i)=>'<figure><img src="'+it.url+'" alt="Print '+(i+1)+'"><figcaption>'+(i+1)+'</figcaption><button type="button" class="print-thumb-remove" data-print-sel-remove="'+userId+'" data-print-sel-index="'+i+'" aria-label="Remover print '+(i+1)+'">×</button></figure>').join('')+'</div>'+
    '<div class="quick"><button type="button" data-print-send="'+userId+'">📷 Ler '+sel.length+' print'+(sel.length>1?'s':'')+' e montar proposta</button>'+
    '<button type="button" class="btn-ghost" data-print-sel-clear="'+userId+'">Limpar seleção</button></div></div>';
}
function printProposalHtml(userId){
  const prop=printProposals[userId];
  if(!prop) return printSelectionHtml(userId);
  if(prop.loading) return '<p class="muted" aria-live="polite">⏳ Lendo '+(prop.count>1?prop.count+' prints':'o print')+' e montando a ficha adaptada… pode demorar um pouco com muitos prints.</p>';
  if(prop.error) return '<p class="auth-msg" aria-live="polite">'+esc(prop.error)+'</p>'+printSelectionHtml(userId);
  if(prop.applied) return '<p class="auth-msg ok" aria-live="polite">'+esc(prop.applied)+'</p>';
  const plan=prop.plan; if(!plan) return '';
  return '<div class="print-proposal"><h4>Proposta: '+esc(plan.title)+'</h4>'+
    (plan.summary?'<p class="muted">'+esc(plan.summary)+'</p>':'')+
    plan.days.map(d=>'<p><strong>'+esc(d.title)+'</strong><br>'+d.exercises.map(e=>{
      const base=EXERCISE_CATALOG[e.id];
      return '• '+esc(base?base.name:e.id)+' — '+e.sets+'×'+esc(e.reps)+' · descanso '+e.rest+'s'+(e.note?' ('+esc(e.note)+')':'');
    }).join('<br>')+'</p>').join('')+
    '<p class="muted">Cardio final: esteira '+plan.cardioMinutes+' min. Todos os exercícios têm vídeo no app.</p>'+
    '<div class="quick"><button type="button" data-print-approve="'+userId+'">✅ Aprovar e aplicar esta ficha</button>'+
    '<button type="button" class="btn-ghost" data-print-discard="'+userId+'">Descartar proposta</button></div></div>';
}
function refreshPrintAreas(userId){
  document.querySelectorAll('[data-print-area="'+userId+'"]').forEach(el=>{ el.innerHTML=printProposalHtml(userId); });
  document.querySelectorAll('[data-print-area="'+userId+'"]').forEach(el=>wirePrintProposalButtons(el));
}
function clearPrintSelection(userId){
  (printSelections[userId]||[]).forEach(it=>{ try{ URL.revokeObjectURL(it.url); }catch(e){} });
  delete printSelections[userId];
}
function wirePrintProposalButtons(root){
  root.querySelectorAll('[data-print-send]').forEach(b=>b.addEventListener('click',()=>handlePrintFiles(b.dataset.printSend)));
  root.querySelectorAll('[data-print-sel-clear]').forEach(b=>b.addEventListener('click',()=>{
    clearPrintSelection(b.dataset.printSelClear); refreshPrintAreas(b.dataset.printSelClear);
  }));
  root.querySelectorAll('[data-print-sel-remove]').forEach(b=>b.addEventListener('click',()=>{
    const sel=printSelections[b.dataset.printSelRemove]||[];
    const removed=sel.splice(Number(b.dataset.printSelIndex),1)[0];
    if(removed){ try{ URL.revokeObjectURL(removed.url); }catch(e){} }
    if(!sel.length) delete printSelections[b.dataset.printSelRemove];
    refreshPrintAreas(b.dataset.printSelRemove);
  }));
  root.querySelectorAll('[data-print-approve]').forEach(b=>b.addEventListener('click',()=>applyPrintProposal(b.dataset.printApprove)));
  root.querySelectorAll('[data-print-discard]').forEach(b=>b.addEventListener('click',()=>{
    delete printProposals[b.dataset.printDiscard]; refreshPrintAreas(b.dataset.printDiscard);
  }));
}
function wirePrintAreas(root){
  if(!root) return;
  root.querySelectorAll('[data-print-file]').forEach(inp=>{
    inp.addEventListener('change',()=>{
      const files=Array.from(inp.files||[]); inp.value='';
      if(files.length) addPrintFiles(files,inp.dataset.printFile);
    });
  });
  root.querySelectorAll('[data-print-remove]').forEach(b=>b.addEventListener('click',()=>{
    const u=auth.users.find(x=>x.id===b.dataset.printRemove); if(!u) return;
    if(!confirm('Remover a ficha do print de '+u.displayName+' e voltar ao plano por objetivo?')) return;
    u.customPlan=null; saveAuth(); writeCustomPlanToStore(u,null);
    if(currentUser() && currentUser().id===u.id){ delete state.customPlan; state.queue.nextIndex=0; saveState(); }
    printProposals[u.id]={applied:'Ficha do print removida. '+(u.id===(currentUser()||{}).id?'Seu treino voltou ao plano por objetivo.':'Gere um novo link de convite para atualizar no celular dela/dele.')};
    renderAll();
  }));
  wirePrintProposalButtons(root);
}
function parsePrintReply(reply){
  const text=String(reply||'').replace(/```(?:json)?/gi,'').trim();
  const start=text.indexOf('{'), end=text.lastIndexOf('}');
  if(start<0||end<=start) throw new Error('A IA não devolveu a ficha em formato válido. Tente prints mais legíveis.');
  let raw;
  try{ raw=JSON.parse(text.slice(start,end+1)); }
  catch(e){ throw new Error('A IA devolveu a ficha quebrada. Tente enviar os prints de novo.'); }
  const plan=sanitizeCustomPlan(raw);
  if(!plan) throw new Error('Não reconheci exercícios da biblioteca nesses prints. Confira se os prints mostram os nomes dos exercícios e tente de novo.');
  return plan;
}
function addPrintFiles(files,userId){
  const images=files.filter(f=>!f.type||f.type.indexOf('image/')===0);
  if(!images.length){ printProposals[userId]={error:'Selecione imagens dos prints do treino.'}; refreshPrintAreas(userId); return; }
  const sel=printSelections[userId]||(printSelections[userId]=[]);
  const room=MAX_PRINTS-sel.length;
  if(room<=0){ printProposals[userId]={error:'Limite de '+MAX_PRINTS+' prints atingido. Remova algum ou limpe a seleção para trocar.'}; refreshPrintAreas(userId); return; }
  images.slice(0,room).forEach(f=>sel.push({file:f,url:URL.createObjectURL(f)}));
  delete printProposals[userId];
  refreshPrintAreas(userId);
  if(images.length>room) alert('Só cabem '+MAX_PRINTS+' prints por envio: entraram os primeiros '+room+' desta seleção ('+sel.length+'/'+MAX_PRINTS+' no total).');
}
async function handlePrintFiles(userId){
  const target=auth.users.find(u=>u.id===userId);
  if(!target) return;
  const sel=(printSelections[userId]||[]).slice(0,MAX_PRINTS);
  if(!sel.length) return;
  if(!target.profile){ printProposals[userId]={error:'Cadastre idade, altura, peso e foco de '+target.displayName+' antes de enviar os prints.'}; refreshPrintAreas(userId); return; }
  printProposals[userId]={loading:true,count:sel.length}; refreshPrintAreas(userId);
  try{
    const photos=[];
    for(const it of sel){
      photos.push(await compressPhoto(it.file,{maxDim:1024,quality:sel.length>10?0.75:0.82}));
    }
    const ids=Object.keys(EXERCISE_CATALOG).filter(id=>EXERCISE_CATALOG[id].hasVideo!==false).join(', ');
    const prompt='Estes são '+sel.length+' print(s) da ficha de treino atual de '+target.displayName+
      ' (foco: '+(GOAL_LABELS[target.profile.goal]||target.profile.goal)+', nível '+(LEVEL_LABELS[target.profile.level]||target.profile.level)+
      ', '+target.profile.frequency+'x/semana), na ordem enviada. Leia TODOS os prints juntos como partes da mesma ficha: junte os dias/exercícios, sem duplicar exercício ou dia repetido entre prints, preserve a divisão de dias e adapte séries, repetições, descanso e cardio ao foco dela/dele, incrementando onde fizer sentido. '+
      'Use SOMENTE estes ids de exercício da biblioteca do app: '+ids+', esteira-inclinada (só cardio, não liste como exercício). '+
      'Exercício do print sem id correspondente: escolha o equivalente mais próximo da lista e explique em note ("adaptado de ..."). '+
      'Responda SOMENTE com JSON válido, sem texto fora dele, neste formato: {"title":"...","summary":"...","cardioMinutes":20,"days":[{"title":"...","focus":"...","exercises":[{"id":"supino-reto","sets":3,"reps":"10-12","rest":75,"note":""}]}]}';
    const res=await fetch(COACH_API_URL,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({mode:'personal',task:'workout-print',profile:coachProfilePayload(target),
        messages:[{role:'user',content:prompt}],
        images:photos.map(p=>({base64:p.base64,mimeType:p.mimeType})),
        imageBase64:photos[0].base64,imageMimeType:photos[0].mimeType})
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok||!data.reply) throw new Error(data.error||('O servidor da IA não respondeu agora ('+res.status+'). Tente de novo em instantes.'));
    printProposals[userId]={plan:parsePrintReply(data.reply)};
    clearPrintSelection(userId);
  }catch(err){
    printProposals[userId]={error:err.message||'Não consegui ler esses prints. Tente outras imagens.'};
  }
  refreshPrintAreas(userId);
}
function applyPrintProposal(userId){
  const prop=printProposals[userId];
  const target=auth.users.find(u=>u.id===userId);
  if(!prop||!prop.plan||!target) return;
  target.customPlan=prop.plan; saveAuth();
  writeCustomPlanToStore(target,prop.plan);
  const me=currentUser();
  if(me && me.id===target.id){
    state.customPlan=prop.plan; state.queue.nextIndex=0; selectedDay=nextDay().id; saveState();
    printProposals[userId]={applied:'✅ Ficha do print aplicada! Ela já está na aba Treino, com vídeo em cada exercício.'};
    renderAll();
  }else{
    printProposals[userId]={applied:'✅ Ficha do print aplicada para '+target.displayName+'. Agora toque em “Gerar link de convite” aqui na gestão e mande o link novo para ela/ele: ao abrir, a ficha atualiza no celular dela/dele sem apagar registros nem a senha.'};
    renderProfile();
  }
}

function renderAll(){ GOALS=userGoals(); [renderWorkout,renderDiet,renderWeights,renderProfile,renderChat].forEach(fn=>{ try{ fn(); }catch(e){ console.error(e); } }); }

/* Init por ultimo: todas as const/let do arquivo ja inicializadas (evita TDZ no renderProfile/gestao ao reabrir logado). */
wireCoach();
wireAuth();
// Convite primeiro: se a URL traz link de convite, ele manda na abertura
// (tela do convidado), sem passar pela sessão/setup de outra conta.
if(!handleInviteFromUrl()) enterApp();
window.addEventListener('hashchange',()=>{ handleInviteFromUrl(); });

const APP_VERSION='v31 BemVivIA';
if('serviceWorker' in navigator){
  let refreshing=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(refreshing) return;
    if(sessionStorage.getItem('sw-reloaded-v31')) return;
    refreshing=true;
    sessionStorage.setItem('sw-reloaded-v31','1');
    window.location.reload();
  });
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('sw.js?v=31',{updateViaCache:'none'})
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
