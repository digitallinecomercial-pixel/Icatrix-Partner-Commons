# ICATRIX PARTNERS — preparação para publicação

Este documento registra o que está pronto no repositório e o que ainda depende do ambiente Lovable Cloud ou de validação operacional. Merge no GitHub não equivale à publicação no Lovable.

## Estado do código no GitHub

- [x] Módulos administrativos integrados à branch `main`.
- [x] Build de produção aprovado no GitHub Actions.
- [x] ESLint aprovado no GitHub Actions.
- [x] Suíte de testes aprovada no GitHub Actions.
- [x] Verificações SQL/políticas executadas no CI.
- [x] PR #1 integrado à `main` em 22/12/2026.
- [ ] Sincronização do repositório com o projeto Lovable confirmada pelo proprietário.
- [ ] Salvamento/publicação no Lovable executados pelo proprietário.
- [ ] Revisão funcional dos módulos com sessão autenticada.
- [ ] Verificação de permissões por papel e isolamento entre parceiros em ambiente conectado.

Último merge funcional verificado: `ebeacead0ed27c0ffdd3f2c19fa5b4485871761f`.

## Atenção de segurança — autorização de papéis

A função SQL `public.manage_user_role` atualmente autoriza a operação com `public.is_admin()`. A regra existente considera tanto `superadmin` quanto `administrador` como administradores. Portanto, a proteção não assegura que somente o Superadmin possa conceder/remover papéis.

- Não considerar a restrição visual da interface como proteção suficiente.
- Corrigir a autorização na função do banco, garantindo privilégio mínimo e trilha de auditoria.
- Validar tentativas com contas de administrador comum e parceiro.
- Esta correção não foi aplicada porque as migrations e o banco de produção são gerenciados pelo ambiente Lovable Cloud, e o projeto Supabase específico do PARTNERS não está disponível na conexão atual.
- Não executar SQL no projeto SLOTORA/ICATRIX principal.

## Provisionamento do primeiro Superadmin

**Pendente — depende do ambiente administrativo correto do ICATRIX PARTNERS.**

1. Não promover automaticamente o primeiro usuário cadastrado.
2. Não inserir papel privilegiado pelo navegador nem confiar em metadados controláveis pelo usuário.
3. Não expor chave service-role, token administrativo ou endpoint público de bootstrap.
4. Confirmar a identidade do proprietário por canal administrativo confiável.
5. Fazer a atribuição inicial por mecanismo administrativo seguro, com auditoria do executor, usuário-alvo, papel e horário.
6. Confirmar que usuário comum não consegue repetir a operação nem alterar `user_roles`.

Consulta somente leitura ao banco Lovable Cloud do projeto PARTNERS confirmou que digitallinecomercial@gmail.com já possui os papéis superadmin e parceiro_comercial e status approved. Não recriar nem duplicar a atribuição; preservar a trilha existente.

## Webhook Stripe

**Pendente — requer o segredo real do endpoint no ambiente que executa a aplicação.**

- Endpoint esperado: `/api/public/stripe-webhook`.
- Configurar `STRIPE_WEBHOOK_SECRET` no cofre de Secrets do ambiente Lovable Cloud.
- Usar o signing secret do endpoint (prefixo `whsec_`), não a chave secreta da API Stripe.
- Nunca colocar o segredo no Git, em arquivo versionado, issue, log ou frontend.
- Depois de configurar, testar assinatura inválida rejeitada, assinatura válida aceita e reenvio idempotente.
- Registrar ID do evento e resultado, nunca o segredo.

## Materiais oficiais e universidade

**Pendente — aguardando arquivos aprovados pelo responsável do programa.**

Organização recomendada para o bucket privado `partner-materials`:

- `/marca/` — logo oficial, manual de marca e arquivos autorizados.
- `/comercial/` — apresentação institucional, roteiro comercial e FAQ aprovado.
- `/produto/` — apresentação do ICATRIX, funcionalidades, planos e comparativos aprovados.
- `/treinamento/` — aulas, vídeos, PDFs e avaliações com gabarito.
- `/juridico/` — termos e políticas vigentes, somente versões aprovadas.

Para cada arquivo, registrar nome, categoria, versão, responsável, data de aprovação, público permitido e caminho de storage. Não publicar placeholders ou arquivos não aprovados. Confirmar bucket privado e downloads por URL assinada com expiração curta.

## Matriz de validação por perfil

Executar com contas reais de teste, separadas e autorizadas. Não criar usuários fictícios em produção.

| Perfil | Pode | Não pode |
|---|---|---|
| Superadmin | Administrar usuários, papéis, saques e configurações autorizadas | Ignorar trilha de auditoria |
| Administrador | Operar recursos administrativos delegados | Conceder Superadmin se não autorizado |
| Gerente comercial | Acompanhar indicadores e equipe no escopo permitido | Ler equipes fora do escopo |
| Líder comercial | Acompanhar sua equipe e oportunidades permitidas | Alterar dados de outras equipes |
| Parceiro comercial | Ver seus dados, indicações, CRM, comissões e materiais publicados | Ver dados de outro parceiro |
| Cliente indicado | Acessar apenas recursos destinados ao seu perfil | Acessar módulos internos de parceiros |

### Casos mínimos de aceite

- [ ] Parceiro A não consulta perfil, oportunidades, atividades, comissões ou saques do Parceiro B.
- [ ] Parceiro não chama RPC administrativa para mudar papel/status ou revisar saque.
- [ ] Líder não consulta equipe que não lidera.
- [ ] Administrador só executa operações permitidas pela política do backend.
- [ ] Administrador comum não concede/remove Superadmin.
- [ ] URLs assinadas expiram e não dão acesso a material não publicado.
- [ ] Tentativas negadas não vazam dados sensíveis.
- [ ] Saque, comissão e webhook preservam ledger imutável e idempotência.
- [ ] Exportação LGPD retorna apenas dados do titular autenticado.

## Checklist do proprietário no Lovable

1. Abrir o projeto ICATRIX PARTNERS, não o projeto principal ICATRIX.
2. Confirmar que o Lovable está sincronizado com o repositório correto e com a branch `main`.
3. Conferir as alterações recebidas e salvar/publicar pelo Lovable.
4. Configurar `STRIPE_WEBHOOK_SECRET` somente no cofre de Secrets do ambiente correto.
5. Provisionar o Superadmin pelo mecanismo administrativo seguro do ambiente.
6. Carregar os materiais oficiais aprovados no bucket privado.
7. Executar a matriz de testes por perfil antes de liberar operação real.

**Importante:** o código está integrado e o CI passou. Isso não comprova que o projeto Lovable sincronizou/publicou as alterações, nem que banco, secrets, arquivos e permissões em produção estejam validados.


## Atualização de implementação — 23/12/2026

As rotas de CRM, financeiro, saques administrativos, Universidade, equipes, campanhas, materiais e perfil estão presentes no código versionado. Isso confirma implementação de interface e chamadas de serviço, mas não substitui testes de execução com o banco após aplicar as migrações 0004–0010. A consulta ao banco Lovable Cloud confirmou quatro registros no journal `drizzle.__drizzle_migrations` e o proprietário já está aprovado com papel `superadmin`.
