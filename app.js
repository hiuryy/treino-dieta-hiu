'use strict';
/* Treino e Dieta do Hiu - PWA standalone, dados locais (localStorage). */
const GOALS = { kcal: 2550, protein: 185, waterMl: 3300, steps: 9000 };
const STORE_KEY = 'treino-dieta-hiu-v1';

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

const MEALS = [
  { id:'cafe', name:'Café da manhã', desc:'Ex.: 3 ovos mexidos + 2 fatias de pão integral ou tapioca + fruta + café.', kcal:600, protein:38 },
  { id:'almoco', name:'Almoço na empresa', desc:'Frango (porção generosa) + feijão macassar + arroz moderado + salada/legumes se tiver. Evite repetir só o arroz.', kcal:800, protein:62 },
  { id:'lanche', name:'Lanche da tarde / pós-treino', desc:'Ex.: iogurte grego ou whey + banana/aveia, ou sanduíche de frango/atum.', kcal:500, protein:42 },
  { id:'jantar', name:'Jantar', desc:'Ex.: frango, peixe ou ovos + arroz/batata em porção moderada + legumes.', kcal:650, protein:43 },
  { id:'ceia', name:'Ceia (opcional)', desc:'Ex.: leite, iogurte ou queijo cottage. Use como troca de parte do lanche/jantar, ou só se ainda faltar proteína no dia.', kcal:150, protein:12 }
];

/* ---------- Estado local ---------- */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function ensureQueue(st){
  if(!st.queue || typeof st.queue!=='object') st.queue={nextIndex:0,history:[],postponements:[]};
  if(!Number.isInteger(st.queue.nextIndex) || st.queue.nextIndex<0 || st.queue.nextIndex>=DAYS.length) st.queue.nextIndex=0;
  if(!Array.isArray(st.queue.history)) st.queue.history=[];
  if(!Array.isArray(st.queue.postponements)) st.queue.postponements=[];
  return st;
}
function loadState(){
  try{ const raw=localStorage.getItem(STORE_KEY); if(raw) return ensureQueue(Object.assign({sets:{},days:{},weights:[{date:todayISO(),kg:93,waist:null}]},JSON.parse(raw))); }catch(e){}
  return ensureQueue({sets:{},days:{},weights:[{date:todayISO(),kg:93,waist:null}]});
}
let state=loadState();
function saveState(){ try{ localStorage.setItem(STORE_KEY,JSON.stringify(state)); }catch(e){} }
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
    const rows=Array.from({length:ex.sets},(_,i)=>{
      const key=date+'|'+ex.id+'|'+i; const v=state.sets[key]||{};
      return '<div class="set-row"><strong>Série '+(i+1)+'</strong>'+
        '<label>Carga (kg)<input type="number" step="0.5" min="0" inputmode="decimal" data-set="'+key+'" data-field="load" value="'+(v.load||'')+'" placeholder="'+(prev||'0')+'"></label>'+
        '<label>Reps<input type="text" inputmode="numeric" data-set="'+key+'" data-field="reps" value="'+(v.reps||'')+'" placeholder="'+ex.reps+'"></label>'+
        '<input type="checkbox" aria-label="Série feita" data-set="'+key+'" data-field="done" '+(v.done?'checked':'')+'></div>';
    }).join('');
    return '<details class="exercise"><summary><div><h3>'+(idx+1)+'. '+ex.name+'</h3><div class="meta">'+ex.sets+' séries × '+ex.reps+(ex.rest?' · descanso '+ex.rest+'s':'')+'</div></div><span class="badge">Ver execução</span></summary>'+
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
  const ds=dayState(todayISO());
  const eaten=MEALS.filter(m=>ds.meals[m.id]);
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
  $('#meals').innerHTML=MEALS.map(m=>'<label class="meal"><input type="checkbox" data-meal="'+m.id+'" '+(ds.meals[m.id]?'checked':'')+'><span><h3>'+m.name+'</h3><p>'+m.desc+'</p></span><span class="vals">'+m.kcal+' kcal<small>'+m.protein+' g proteína</small></span></label>').join('');
  document.querySelectorAll('[data-meal]').forEach(c=>c.addEventListener('change',()=>{ dayState(todayISO()).meals[c.dataset.meal]=c.checked; saveState(); renderDiet(); }));
}
$('#waterBtn').addEventListener('click',()=>{ const ds=dayState(todayISO()); ds.waterMl=Math.min(GOALS.waterMl,ds.waterMl+250); saveState(); renderDiet(); });
$('#stepsInput').addEventListener('change',e=>{ dayState(todayISO()).steps=Number(e.target.value)||0; saveState(); renderDiet(); });

/* ---------- Evolucao ---------- */
function renderWeights(){
  const list=[...state.weights].sort((a,b)=>a.date.localeCompare(b.date));
  $('#weightDate').value=todayISO();
  if(list.length<2){ $('#weightChart').textContent='Registre o peso em dias diferentes para ver a curva aqui. Peso inicial: 93 kg.'; }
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
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='treino-dieta-hiu-backup.json'; a.click(); URL.revokeObjectURL(a.href);
});
$('#importInput').addEventListener('change',async e=>{
  const file=e.target.files[0]; if(!file) return;
  try{ const data=JSON.parse(await file.text()); state=ensureQueue(Object.assign({sets:{},days:{},weights:[]},data)); selectedDay=DAYS[state.queue.nextIndex].id; saveState(); renderAll(); alert('Backup importado.'); }
  catch(err){ alert('Arquivo inválido.'); }
});
$('#resetBtn').addEventListener('click',()=>{ if(confirm('Apagar todos os registros deste aparelho?')){ localStorage.removeItem(STORE_KEY); state=loadState(); renderAll(); } });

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
const COACH_QUICK = {
  nutri: ['Analisar foto do meu prato 📷','O que comer antes do treino?','Como bater 185 g de proteína?','Posso trocar o arroz do almoço?'],
  personal: ['📷 Foto do equipamento','Aparelho ocupado, troco por qual?','Quando aumento a carga?','Senti o ombro no supino, e agora?','Vale treinar hoje cansado?']
};
const COACH_GREETING = {
  nutri: 'Oi, Hiu! Sou sua Nutricionista IA. Pergunte sobre refeições ou mande a foto do prato que eu estimo calorias e macros e encaixo nas suas metas (2.550 kcal · 185 g de proteína).',
  personal: 'Bora, Hiu! Sou seu Personal IA. Pergunte sobre técnica, carga e troca de exercício — ou toque em “📷 Foto do equipamento”, mande a foto da máquina e eu explico como executar, com vídeo da sua ficha quando o exercício corresponder.'
};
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
    g.className = 'chat-msg assistant'; g.textContent = COACH_GREETING[coach.mode];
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
    COACH_QUICK[coach.mode].forEach(q => {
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
      pushChat('assistant', 'Sua pergunta ficou salva aqui no chat, Hiu. Falta só conectar o servidor da IA (um passo: publicar o backend e colar a URL dele no app) para eu responder direto aqui dentro, sem WhatsApp. Assim que conectar, é só reenviar.');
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


function renderAll(){ renderWorkout(); renderDiet(); renderWeights(); }
renderAll();

const APP_VERSION='v14 foto do equipamento + vídeo no chat';
if('serviceWorker' in navigator){
  let refreshing=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(refreshing) return;
    if(sessionStorage.getItem('sw-reloaded-v14')) return;
    refreshing=true;
    sessionStorage.setItem('sw-reloaded-v14','1');
    window.location.reload();
  });
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('sw.js?v=14',{updateViaCache:'none'})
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
