# BemVivIA — PWA standalone

App instalável de verdade (PWA), fora de qualquer artefato: ficha Upper/Lower 4x/semana na Academia Gaviões, vídeos reais de execução incorporados dentro do app, pré-baixados para uso offline (biblioteca livre wger.de CC-BY-SA 4.0, Wikimedia Commons domínio público e 4 gerados para a ficha; sem vídeo do YouTube), registro de séries/carga, peso/cintura e checklist de dieta. Tudo é salvo no aparelho, em `localStorage`; não há servidor, conta nem envio de dados.

Perfil embutido: Hiury, 29 anos, 1,82 m, 93 kg, objetivo perder gordura e ganhar massa magra, sem lesão, só academia. Metas iniciais: ~2.550 kcal/dia, 185 g de proteína, 3,3 L de água e 9 mil passos, com o almoço da empresa (frango, feijão macassar e arroz) no centro do plano.

## Arquivos

- `index.html` — página única (abas Treino, Dieta, Evolução, Instalar)
- `style.css` — visual mobile-first + animações SVG/CSS das demonstrações
- `app.js` — ficha, dieta, registro local, timer de descanso e instalação
- `manifest.webmanifest` — nome, ícones 192/512 (any + maskable), `display: standalone`
- `sw.js` — service worker com cache offline do app shell
- `icons/` — ícones gerados localmente (192, 512, maskable e Apple touch)
- `.nojekyll` — evita processamento do Jekyll no GitHub Pages

## Testar localmente

PWA exige contexto seguro: `http://localhost` serve para teste; abrir o arquivo direto (`file://`) não registra service worker nem instala.

```bash
cd treino-dieta-pwa
python3 -m http.server 8000
```

Abra `http://localhost:8000` no Chrome. Em DevTools → Application, confira:

- **Manifest**: “BemVivIA”, ícones sem erro, `display: standalone`.
- **Service Workers**: `sw.js` ativo; em **Cache Storage**, o cache `treino-dieta-hiu-v2` com o app shell.
- Recarregue com a rede desligada (DevTools → Network → Offline): o app deve abrir do cache.
- O botão **Instalar app** aparece quando o Chrome dispara `beforeinstallprompt` (em localhost e em HTTPS).

## Publicar no GitHub Pages

Nada foi publicado ainda; estes são os passos para quando o Hiury autorizar e tiver a conta/repositório:

1. Crie um repositório no GitHub, por exemplo `treino-dieta-pwa` (pode ser público; o app não contém segredos, e os registros ficam só no celular).
2. Envie **o conteúdo desta pasta** para a raiz do repositório (não a pasta dentro de outra pasta), incluindo `.nojekyll`, `manifest.webmanifest`, `sw.js` e `icons/`:

   ```bash
   cd treino-dieta-pwa
   git init
   git add .
   git commit -m "BemVivIA PWA"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/treino-dieta-pwa.git
   git push -u origin main
   ```

3. No GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch `main`, pasta `/ (root)`. Salve.
4. Aguarde a URL `https://SEU-USUARIO.github.io/treino-dieta-pwa/` ficar no ar (HTTPS, requisito de PWA).
5. No celular, abra essa URL no **Chrome**, toque em **Instalar app** (no app ou nos três pontinhos do Chrome). O ícone “BemVivIA” vai para a tela inicial e abre em tela cheia, sem baixar o app da Muse.
6. Abra uma vez com internet para o service worker guardar o cache; depois funciona offline na academia.

### Atualizações futuras

Ao mudar arquivos, suba o número da versão do cache em `sw.js` (`treino-dieta-hiu-v2`, `v3`…) e faça push. O app instalado busca a versão nova ao abrir com internet.

## Observações

- Cada exercício tem vídeo MP4 real incorporado (`videos/`, ~20 MB no total), tocando dentro do app em loop. O service worker pré-baixa os vídeos na primeira abertura com internet; depois tocam offline na academia. Fontes: wger.de (autor Goulart, CC-BY-SA 4.0), cadeira extensora do Wikimedia Commons (domínio público) e prancha/esteira/crucifixo/terra romeno gerados para a ficha. Não há download de vídeos do YouTube nem link externo como caminho principal.
- Valores de calorias/proteína das refeições são estimativas para acompanhar a meta, não prescrição médica ou nutricional. Dor, tontura ou qualquer sintoma: pare e procure um profissional.
- Backup: na aba **Evolução** dá para exportar/importar os registros em JSON, útil ao trocar de celular.

## v15 — login, gestão e usuários de teste

- Tela de login antes do app. No primeiro acesso neste aparelho, o Hiury cria o acesso de administrador (login sugerido `hiury`, senha escolhida por ele — nenhuma senha vem embutida no código) e os registros antigos são copiados para a conta dele.
- Aba **Perfil → Gestão de usuários de teste** (só admin): criar/editar/desativar usuários, definir/redefinir senha inicial e gerar **código de convite**.
- Amigo no celular dele: cola o código na tela de login, entra com login + senha inicial, troca a senha e preenche onboarding (idade, altura, peso, sexo, foco, nível, frequência, lesão). O app gera metas (Mifflin-St Jeor + ajuste pelo foco), checklist de dieta escalado e ficha Upper/Lower adaptada por nível; o Coach IA recebe o perfil de quem está logado.
- Senhas: só salt + hash PBKDF2-SHA256 no `localStorage`, nunca texto puro nem no código público. O convite carrega salt+hash da senha inicial, nunca a senha.
- Limitação honesta: contas e dados vivem em cada aparelho/navegador, isolados por usuário, **sem sincronização** entre celulares. Conta de verdade multiaparelho exige backend com banco (fase monetização/assinatura).

## v16 — gestão completa + link de convite clicável

- Na gestão, o Hiury cadastra o amigo completo: nome, login, senha inicial, idade, altura, peso, sexo, foco marcável (perder peso/gordura, ganhar massa, recomposição = perder gordura + ganhar massa, manter), nível e frequência. As metas geradas aparecem na tela para conferir antes de criar.
- O convite vira **link clicável** (`#convite=TREINO2.…`) com mensagem pronta para o WhatsApp (link + login + senha inicial). O amigo abre o link e só entra com login e senha, troca a senha e já cai no plano pronto — sem onboarding. Ele pode editar perfil/metas depois em Perfil → Editar perfil e metas.
- Editar um usuário na gestão também permite corrigir idade/altura/peso/foco e gerar novo link com os dados atualizados; reabrir o link no aparelho do amigo preserva a senha já trocada e os registros.
- Códigos `TREINO1.` da v15 continuam aceitos colando na tela de login.

## v17 — troca da senha inicial opcional (não prende)

- Ao entrar com senha inicial, o app pede a troca, mas com saída: **Trocar agora**, **Agora não — continuar sem trocar** (entra no app normalmente) e **Voltar ao login**.
- Adiar não cancela o pedido: fica um lembrete discreto em Perfil, com botão **Trocar senha inicial agora**; no próximo login o pedido reaparece, sempre adiável.

## v18 — Coach por modo, treino por objetivo e print da ficha

- **Bug da foto corrigido:** a foto pendente pertence ao especialista em que foi anexada. Na Nutricionista, foto é só refeição; no Personal, só equipamento/exercício. Trocar de especialista descarta a foto pendente do outro modo e limpa a mensagem sugerida do campo (o app não preenche mais o campo com texto sugerido; o preview diz de qual especialista é a foto).
- **Treino por objetivo:** cada foco tem ficha própria com vídeos da biblioteca — perder gordura (descanso curto, reps altas, esteira 20–30 min), ganhar massa (básicos pesados, descanso longo, esteira 10–15 min), recomposição (ficha original) e manter (volume moderado, esteira 15–20 min). Vale para usuários novos e já criados (ex.: Juliana): a ficha segue o foco cadastrado na gestão; editar o foco troca a ficha.
- **Print do treino:** em Perfil (próprio usuário) e na Gestão (cada amigo), botão “Enviar print do treino”. O Personal IA lê o print no backend (`task: "workout-print"`), adapta ao foco/nível e devolve JSON; o app valida os exercícios contra a biblioteca de vídeos, mostra a proposta e só aplica após aprovação. Aplicada na gestão, a ficha vai no próximo link de convite e atualiza no celular do amigo sem apagar registros/senha. Dá para remover e voltar ao plano por objetivo.
- QA: limpar conversa apaga só o especialista atual; foto/mensagem sugerida não vazam entre usuários nem entre modos; fila/anel semanal respeitam frequência e fichas com número de dias diferente.

## v19 — layout mobile sem corte

- O selo de versão longo com `white-space:nowrap` estourava a topbar em telas de 360–430px e empurrava a página inteira para fora da tela (app "cortado" na lateral). Selo agora é curto (`v19 · layout`) e encolhível com reticências.
- Trava de overflow horizontal (`overflow-x:clip` em html/body), grades com `minmax(0,1fr)` e `min-width:0` nos filhos de flex/grid (gestão, séries, semana/calendário, chat, nav inferior), hero/anel e nav inferior ajustados para 360–430px, e espaço inferior do conteúdo considerando a safe-area para a nav não cobrir o fim da página.

## v20 — card do Coach por especialista

- Na aba Coach, o card de ação acompanha o especialista: **Nutricionista** mostra “🥗 Vai comer agora? / 📷 Foto da refeição”; **Personal** mostra “🏋️ Máquina nova na academia? / 📷 Foto do equipamento”. Perguntas rápidas, placeholder, saudação e legenda da foto já seguiam o modo e foram conferidos.
- Causa do bug da v19: `.equipment-card{display:grid}` anulava o atributo `hidden`, então o card do Personal aparecia mesmo com a Nutricionista selecionada. Correção global: `[hidden]{display:none!important}`.

## v21 — novo nome: BoraTreInAr

- O app foi renomeado para **BoraTreInAr** (o **I** e o **A** em destaque já indicam o Coach IA): título da página, manifest (`name`/`short_name`), ícone **B** com selo **IA**, cabeçalho, tela de login/gestão, mensagem de convite e textos/prompts do Coach.
- URL e repositório **não mudaram** (`hiuryy/treino-dieta-hiu`, https://hiuryy.github.io/treino-dieta-hiu/) para não quebrar convites já enviados nem a instalação; contas, dados locais e convites `TREINO1.`/`TREINO2.` continuam válidos. Chaves internas de `localStorage` e o Worker `treino-hiu-coach` também foram mantidos de propósito.

## v22 — Gestão e Sair de volta para o admin

- Causa do bug: ao reabrir o app já logado, `enterApp()` rodava no meio do `app.js`, antes de `const printProposals` ser inicializada. O `renderProfile()` quebrava (TDZ), o card de Perfil nunca era montado (sem botão Sair) e o `renderAdmin()` nunca era chamado (Gestão escondida) — mesmo logado como admin.
- Correção: init (`wireCoach/wireAuth/enterApp/handleInviteFromUrl`) movido para o fim do arquivo, `printProposals` declarado antes do init, `renderAll()` isola cada seção com try/catch e admin reconhecido pela flag da conta (`role:'admin'`/`isAdmin`), nunca pelo nome/login. Gestão visível só para admin; Sair visível para todos.
- Aba Perfil reordenada: Perfil e metas → Gestão (admin) → Instalar.

## v23 — novo nome: BemVivIA

- O app foi renomeado de BoraTreInAr para **BemVivIA** (bem-viver + **IA** em destaque): título da página, manifest (`name`/`short_name`), cabeçalho, login/gestão, convite e textos/prompts do Coach. O ícone **B** com selo **IA** foi mantido.
- URL e repositório **não mudaram** (`hiuryy/treino-dieta-hiu`, https://hiuryy.github.io/treino-dieta-hiu/); contas, dados locais, convites `TREINO1.`/`TREINO2.` e chaves internas de `localStorage` continuam válidos. O Worker continua `treino-hiu-coach` (só os prompts mudaram de nome).

## v24 — até 20 prints do treino de uma vez

- O envio do print (Perfil e Gestão) agora aceita **seleção múltipla de até 20 imagens** de uma vez — e dá para ir adicionando mais até fechar 20. Antes era 1 imagem por envio.
- Ao selecionar, o app mostra **prévia em miniaturas com contagem (ex.: 19/20)**, permite remover prints individuais ou limpar a seleção, e só envia ao tocar em “Ler N prints e montar proposta”.
- Cada print é comprimido no aparelho (máx. 1024px, JPEG) e todos vão juntos ao backend (`images: [...]`, mantendo `imageBase64` da primeira por compatibilidade). O Worker aceita até 20 imagens, valida tamanho por imagem e total, e o prompt manda ler todos como partes da mesma ficha, sem duplicar dias/exercícios repetidos.
- A proposta continua precisando de **aprovação** antes de aplicar. Requer republicar o Worker (`backend/worker.js`) para a leitura conjunta funcionar; sem isso, só o primeiro print é lido.

## v25 — identificação de equipamento mais criteriosa

- Foto de equipamento no Personal: o prompt do backend (`backend/worker.js`) agora manda descrever só o que se vê na foto (estrutura, banco/encosto, rolos/apoios, cabos/polias, pinos/alavancas/pegadas, plataforma e posição do corpo), comparar 2–3 máquinas candidatas eliminando quem contradiz detalhe visível, e declarar confiança ALTA/MÉDIA/BAIXA antes de concluir.
- Com confiança MÉDIA/BAIXA, a IA não afirma um nome só: apresenta as duas possibilidades, o detalhe que diferencia e o que conferir/fotografar de outro ângulo; execução só condicional/curta. Vídeo `[[VIDEO:id]]` só com confiança ALTA.
- Foto no Coach usa temperatura baixa (0,2) no Gemini para reduzir chute; Personal com foto ganha mais tokens de saída. No app, o prompt sugerido da foto pede essa análise e o card orienta fotografar a máquina inteira mostrando banco, rolos e cabos.
- Requer republicar o Worker (`backend/worker.js`) para a análise criteriosa valer; o app v25 sozinho já manda o pedido reforçado.

## v26 — botão "Quero um convite"

- Tela de entrada (primeiro acesso e login) ganhou **"Quero um convite"**: a pessoa informa nome, e-mail e objetivo, e o app abre o e-mail dela já preenchido para **bemvivia@gmail.com** (assunto "Quero um convite do BemVivIA — [nome]"). Se aprovado, o Hiury gera o link de convite na Gestão e envia para o e-mail informado.
- Conta **bemvivia@gmail.com** criada em 22/12/2026 para receber as solicitações. Quando o domínio `bemvivia.com.br` estiver pago/configurado, o destino migra para `convites@bemvivia.com.br` (troca de uma linha no `app.js` e nos textos do `index.html`).

## v27 — link de convite abre na tela do convidado

- Bug relatado em 22/12/2026 (João Santiago): ao clicar no link de convite, abria a tela "Primeiro acesso do Hiury" com nome/login do Hiury, e o amigo precisava recriar o usuário para entrar. Causas: (1) o código do convite é gerado sem o padding `=` do base64 e navegadores/WebViews estritos recusam `atob()` sem padding — qualquer falha de leitura do convite caía no setup do admin; (2) com sessão ativa de outra conta, o convite era só um `alert`, sem levar à tela do convidado; (3) o init rodava `enterApp()` antes de tratar o convite.
- Correção: link de convite tem **prioridade total** na abertura (antes do `enterApp()`, e também via `hashchange` com o app já aberto): importa/atualiza o perfil e abre direto a **tela de entrada do convidado** — "Oi, \<nome\>!", login criado pelo admin já preenchido e travado (autopreenchimento não sobrescreve), foco na senha, só digitar a senha inicial. Com sessão de outra conta, mostra a tela do convidado com "Voltar para minha conta (@…)" e "Entrar com outra conta", sem apagar a sessão.
- Leitura do convite tolerante: restaura o padding base64, aceita link inteiro colado e código com espaços/quebras de linha; `TREINO1.` e `TREINO2.` continuam válidos — **links já enviados funcionam, não precisa gerar novo**. Convite inválido/cortado mostra mensagem clara na tela de login (nunca no setup do Hiury) e abre "Recebi um convite" para colar o código.
- Quem já tinha recriado a conta como admin por causa do bug: ao abrir o link de novo, a conta volta a ser de convidado, o perfil é corrigido para o cadastrado na Gestão e vale a **senha inicial do convite** (registros preservados). Quem já entrou direito e trocou a senha mantém a senha atual ao reabrir o link.
- O hash do convite é limpo da URL após importar (recarregar não reimporta nem vaza o código).

## v28 — treino específico por foco × nível × frequência

Pedido do Hiury (22/12/2026): ao criar usuário novo e mudar a meta, a pessoa via sempre os mesmos treinos — só mudavam reps/descanso/cardio. Agora o motor de fichas (`generatedPlanDays` em `app.js`) monta a ficha pela matriz **foco × nível × frequência**, com exercícios e estrutura diferentes de verdade:

- **Nível muda os exercícios:** iniciante usa máquinas guiadas e movimentos simples/seguros (supino na máquina, leg press, puxada frontal, remada baixa, mesa flexora, ponte de glúteo, step-up...), sessões mais curtas e técnica primeiro — nada de agachamento livre com barra, terra romeno/convencional, búlgaro, remada curvada, paralelas ou supino reto logo de cara. Intermediário mistura máquinas + livres (supino reto/inclinado, remada unilateral, desenvolvimento com halteres, agachamento livre, hip thrust). Avançado usa livres compostos e variações (levantamento terra, hack machine, remada curvada, barra fixa, afundo caminhando, crucifixo no cabo, flexora em pé, abdução no cabo, paralelas), mais volume, pausa de 1s nos compostos e drop set na última série dos isoladores.
- **Foco muda os exercícios e a estrutura:** perder gordura = multiarticulares de maior gasto, supersets (intermediário/avançado), reps 12–15, descanso curto, core frequente, esteira 20–25 (iniciante) a 25–30 min (avançado). Ganhar massa = compostos pesados primeiro, reps 6–10 (iniciante 10–12 em máquina), descanso longo, progressão de carga explícita (+2,5 kg ao fechar o topo das reps), isoladores de braço, esteira 10–15 min. Recomposição = força + volume equilibrados, esteira 15–20 min. Manter = volume moderado, postura/variedade, esteira 15–20 min. A mesma pessoa mudando só o foco — ou só o nível — vê exercícios diferentes (testado: diferença mínima de 4 exercícios entre focos e de 10 entre níveis na ficha 4x).
- **Frequência muda a divisão:** 2–3x full body A/B/C diferentes entre si, 4x upper/lower, 5x push/pull/legs + upper/lower, 6x push/pull/legs A/B. A fila continua sequencial sem dia fixo (feito/não foi hoje, semana seg–dom, calendário de feriados).
- **Ficha do Hiury intacta:** recomposição/intermediário/4x continua sendo exatamente Upper A → Lower A → Upper B → Lower B original, com aquecimento específico e esteira 15–20 min no fim de todo treino dele.
- **Altura/peso/idade/lesão entram de forma honesta:** metas de kcal/proteína/água seguem calculadas do perfil; cada exercício sem carga registrada mostra carga inicial sugerida conservadora pelo peso corporal e nível ("comece leve e ajuste"); altura extrema gera nota de ajuste de máquina; cardio de baixo impacto (esteira inclinada caminhando, sem correr e sem rótulo) quando o peso pede cuidado com as articulações; 50+ ganha aquecimento mais longo e +15s de descanso; lesão relatada (joelho/ombro/lombar) troca os exercícios que forçam a região por versões mais amigáveis, com a troca explicada na nota. Percentual de gordura não é coletado nem inventado.
- **Tela do treino** mostra o selo "Perder gordura · Iniciante · 3x/semana" + objetivo da sessão; a prévia da Gestão mostra a mesma ficha (divisão, treinos e cardio) antes de criar/editar o usuário.
- **Troca de foco/nível/frequência** no perfil ou na Gestão regenera a ficha na hora, preservando registros de cargas/peso/dieta e a posição da fila (módulo do novo tamanho). Usuários já criados passam a ver a ficha nova conforme o cadastro, sem perder dados. **Ficha do print aprovado continua mandando** sobre a gerada e nunca é sobrescrita — o app avisa ao salvar.
- Exercícios fora da biblioteca de vídeos entram só com passo a passo em texto + demonstração animada, identificados como "sem vídeo na biblioteca ainda" — nunca vídeo inventado nem link externo. Todo plano gerado tem maioria de exercícios com vídeo (pior caso testado: 55%).
- **Coach Personal** recebe a ficha atual do aluno no payload e o prompt do Worker (`backend/worker.js`) descreve a matriz v28 sem presumir Upper/Lower para todo mundo. **Requer republicar o Worker** (colar o `worker.js` integral no editor da Cloudflare e Deploy, sem tocar secret/variáveis) para o prompt novo valer; sem isso, o Worker antigo ignora o campo novo e segue respondendo com a descrição anterior.

## v29 — Coach limpo: sugestões somem ao conversar

Pedido do Hiury (22/12/2026): no Coach (Nutricionista e Personal), as mensagens sugeridas/perguntas rápidas ficavam tampando a visão das mensagens e das respostas da IA, principalmente ao enviar foto do prato ou da máquina. Causa: os chips eram renderizados sempre, abaixo da área de mensagens, ocupando várias linhas e empurrando o compositor em telas pequenas.

- Sugestões só aparecem em **conversa vazia** daquele especialista e **sem foto pendente**. Ao anexar/enviar imagem ou enviar qualquer mensagem, somem e fica só a conversa; ao limpar a conversa, voltam.
- Vale para Nutricionista e Personal, cada um com seu estado: trocar de especialista continua isolando foto pendente e mensagem sugerida (v18), apagar mensagem (v13) e vídeo incorporado do Personal seguem iguais.
- Área de mensagens ganhou respiro inferior (`padding-bottom`/`scroll-padding-bottom`) e altura maior (56vh); foto enviada rola para o fim ao carregar, para a última mensagem aparecer inteira.

## v30 — Máquina certa: identificação de equipamento por foto

Pedido do Hiury (22/12/2026): o Personal continuava errando a máquina na foto; ele comparou com o Google Lens, que achou a máquina correta. Limite honesto: o backend usa Gemini gratuito via Cloudflare Worker — não há acesso ao Google Lens nem a busca visual. O que foi feito de verdade:

- **Modelo de visão mais forte para foto de equipamento:** requisição do Personal com imagem tenta primeiro um modelo flash completo (não-lite; padrão `gemini-3.6-flash`, trocável pela variável opcional `GEMINI_VISION_MODEL`) e cai para o modelo padrão/reserva em erro ou limite. Chat de texto segue no modelo leve, para não estourar o nível gratuito.
- **Identificação em duas passadas** (Worker): 1ª passada só descreve/identifica — texto/adesivo visível, candidatos, eliminação por detalhe, confiança ALTA/MÉDIA/BAIXA, temperatura 0. 2ª passada gera a explicação completa respeitando a identificação; com confiança média/baixa, apresenta as duas possibilidades, pede o detalhe/foto que fecha e **não** mostra vídeo. Vídeo `[[VIDEO:id]]` continua só com confiança ALTA e id da biblioteca.
- **Checklist visual expandido** das máquinas mais confundíveis (extensora × mesa flexora × abdutora/adutora; puxada × remada baixa × crossover; supino máquina × crucifixo × desenvolvimento máquina; leg press × hack × panturrilha sentado; smith × agachamento guiado; graviton × paralelas assistidas; elevação pélvica máquina × hip thrust; panturrilha em pé × sentado; rosca scott máquina × livre; tríceps máquina × mergulho) com pistas decisivas: posição do rolo, direção dos cabos, onde o corpo senta/deita, plataforma, pegadas, torre de pesos e leitura de adesivo/nome/marca impresso.
- **App:** card do Personal orienta foto da máquina inteira de lado, com banco/rolos/cabos/pegadas e adesivo com nome se houver, sem corte nem contra a luz. Foto de equipamento vai em resolução maior (até 1600px, JPEG 0.88; recomprime se passar do limite do Worker); refeição mantém a compressão atual. Resposta com confiança média/baixa ganha botão **"📷 Tirar outra foto da máquina"** já no modo Personal.
- **Requer republicar o Worker** (colar `backend/worker.js` integral no editor da Cloudflare e Deploy, sem tocar secret/variáveis) para modelo/prompt novos valerem; o app v30 funciona com o Worker anterior, só sem a identificação reforçada.

## v31 — Coach rápido: foto de equipamento sem demora

Pedido do Hiury (22/12/2026, 20:39): análise da foto do equipamento demorava muito, às vezes dava erro no servidor e a resposta anterior veio sem o vídeo. Meta dele: no máximo 15 segundos.

- **Causa raiz (medida, não chutada):** teste real no Worker publicado com frame de máquina (1280px, ~56 KB) levou **29,5 s** (texto simples: 5,3 s) e voltou confiança BAIXA, sem vídeo. A v30 tinha piorado: **duas passadas sequenciais** ao Gemini, começando pelo flash completo `gemini-3.6-flash` (lento/instável no nível gratuito naquele dia), até 3 tentativas × 3 modelos, **sem timeout** por tentativa, saída de até 900+2200 tokens e histórico inteiro da conversa em cada foto. Sem vídeo porque a confiança veio baixa — regra correta, mas a resposta não deixava o motivo tão claro.
- **Worker (`backend/worker.js`):** foto de equipamento agora é **uma passada só**, prompt estruturado enxuto (identificar → confiança → explicação), modelo rápido/estável primeiro (`gemini-3.5-flash-lite`), flash completo só como **fallback único**, orçamento total de ~14 s com timeout por tentativa (9 s + 4,5 s), no máximo 1 retry curto nos demais chats, saída de equipamento limitada a 1400 tokens e só a última mensagem + foto (sem histórico). Checklist de máquinas confundíveis e leitura de adesivo mantidos. Marcador `[[VIDEO:id]]` é **obrigatório** com confiança ALTA e exercício da biblioteca — e o Worker completa o marcador se o modelo esquecer num exercício conhecido, ou remove com explicação se a confiança for média/baixa. **Requer republicar o Worker** (colar o arquivo integral no editor da Cloudflare e Deploy, sem tocar secret/variáveis; `GEMINI_VISION_MODEL` continua opcional, agora como fallback).
- **App:** foto de equipamento em 1280px/JPEG 0.8 (antes 1600/0.88); progresso honesto "Identificando a máquina… Ns" com botão **Cancelar**; erro/timeout/cancelamento mostra mensagem clara e botão **"↻ Tentar de novo (mesma foto)"** sem precisar anexar de novo; conversa nunca trava. Sugestões só em conversa vazia (v29), convite (v26/v27) e matriz foco×nível (v28) preservados.
- **Testes:** Worker com provedor simulado 12/12 (1 passada, lite primeiro, só última mensagem, marcador alta × média, fallback em 503, travamento total erra em 13,9 s); app em jsdom 14/14 (progresso, cancelar, retry com a mesma foto, vídeo renderiza, sugestões). O tempo "depois" só mede após republicar o Worker.
