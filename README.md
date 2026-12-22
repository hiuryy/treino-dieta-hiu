# Treino e Dieta do Hiu — PWA standalone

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

- **Manifest**: “Treino e Dieta do Hiu”, ícones sem erro, `display: standalone`.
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
   git commit -m "Treino e Dieta do Hiu PWA"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/treino-dieta-pwa.git
   git push -u origin main
   ```

3. No GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch `main`, pasta `/ (root)`. Salve.
4. Aguarde a URL `https://SEU-USUARIO.github.io/treino-dieta-pwa/` ficar no ar (HTTPS, requisito de PWA).
5. No celular, abra essa URL no **Chrome**, toque em **Instalar app** (no app ou nos três pontinhos do Chrome). O ícone “Treino Hiu” vai para a tela inicial e abre em tela cheia, sem baixar o app da Muse.
6. Abra uma vez com internet para o service worker guardar o cache; depois funciona offline na academia.

### Atualizações futuras

Ao mudar arquivos, suba o número da versão do cache em `sw.js` (`treino-dieta-hiu-v2`, `v3`…) e faça push. O app instalado busca a versão nova ao abrir com internet.

## Observações

- Cada exercício tem vídeo MP4 real incorporado (`videos/`, ~20 MB no total), tocando dentro do app em loop. O service worker pré-baixa os vídeos na primeira abertura com internet; depois tocam offline na academia. Fontes: wger.de (autor Goulart, CC-BY-SA 4.0), cadeira extensora do Wikimedia Commons (domínio público) e prancha/esteira/crucifixo/terra romeno gerados para a ficha. Não há download de vídeos do YouTube nem link externo como caminho principal.
- Valores de calorias/proteína das refeições são estimativas para acompanhar a meta, não prescrição médica ou nutricional. Dor, tontura ou qualquer sintoma: pare e procure um profissional.
- Backup: na aba **Evolução** dá para exportar/importar os registros em JSON, útil ao trocar de celular.

## Publicação (GitHub Pages)
Versão publicada em https://hiuryy.github.io/treino-dieta-hiu/ a partir da branch `main` (raiz).
Os vídeos são MP4 comprimidos (640px, sem áudio) codificados em base64 (`videos/*.mp4.b64`) e decodificados no próprio app para Blob — tocam incorporados e ficam em cache offline pelo service worker. Ícones: SVG + PNG em data URI no manifest.

## v16 — gestão completa + link de convite clicável

- Na gestão, o Hiury cadastra o amigo completo: nome, login, senha inicial, idade, altura, peso, sexo, foco marcável (perder peso/gordura, ganhar massa, recomposição = perder gordura + ganhar massa, manter), nível e frequência. As metas geradas aparecem na tela para conferir antes de criar.
- O convite vira **link clicável** (`#convite=TREINO2.…`) com mensagem pronta para o WhatsApp (link + login + senha inicial). O amigo abre o link e só entra com login e senha, troca a senha e já cai no plano pronto — sem onboarding. Ele pode editar perfil/metas depois em Perfil → Editar perfil e metas.
- Editar um usuário na gestão também permite corrigir idade/altura/peso/foco e gerar novo link com os dados atualizados; reabrir o link no aparelho do amigo preserva a senha já trocada e os registros.
- Códigos `TREINO1.` da v15 continuam aceitos colando na tela de login.

## v17 — troca da senha inicial opcional (não prende)

- Ao entrar com senha inicial, o app pede a troca, mas com saída: **Trocar agora**, **Agora não — continuar sem trocar** (entra no app normalmente) e **Voltar ao login**.
- Adiar não cancela o pedido: fica um lembrete discreto em Perfil, com botão **Trocar senha inicial agora**; no próximo login o pedido reaparece, sempre adiável.
