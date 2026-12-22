# ICATRIX PARTNERS — plano de fechamento operacional

Este documento acompanha a branch de implementação. Não substitui validação em ambiente conectado e não autoriza publicação.

## O que já pode ser validado pelo repositório

- [x] Build de produção executado com sucesso no CI em 22/12/2026.
- [ ] ESLint após auto-fix no CI.
- [ ] Suíte Vitest no CI.
- [ ] Revisão funcional dos módulos com sessão autenticada.
- [ ] Verificação de permissões por papel e isolamento entre parceiros.

## Provisionamento do primeiro superadministrador

**Status: depende do proprietário do ambiente Lovable Cloud.**

Regras obrigatórias:
1. Não promover automaticamente o primeiro usuário que se cadastrar.
2. Não inserir papel privilegiado pelo navegador nem confiar em metadados de usuário controláveis pelo usuário.
3. Não expor chave service-role, token administrativo ou endpoint de bootstrap público.
4. Confirmar primeiro a identidade do proprietário por canal administrativo confiável.
5. Executar uma única atribuição inicial pelo mecanismo administrativo seguro já suportado pelo backend, com auditoria do usuário executor, usuário alvo, papel e horário.
6. Confirmar que a operação não pode ser repetida por usuário comum e que nenhum parceiro consegue alterar user_roles.

O repositório não contém uma credencial administrativa de backend e não deve armazená-la. Nenhuma conta foi promovida por esta implementação.

## Segredo do webhook Stripe

**Status: depende do segredo real do endpoint configurado na conta Stripe e do ambiente Lovable Cloud.**

- Endpoint esperado pela aplicação: /api/public/stripe-webhook.
- Configurar a variável STRIPE_WEBHOOK_SECRET no cofre de Secrets do ambiente que executa a aplicação.
- O valor deve ser o signing secret do endpoint correto (prefixo whsec_), não a chave secreta da API Stripe.
- Não colocar o valor em Git, arquivo .env versionado, issue, log ou frontend.
- Fazer entrega de evento de teste em ambiente controlado; verificar assinatura inválida rejeitada, assinatura válida aceita e reenvio idempotente.
- Registrar o ID do evento e resultado, nunca o segredo.

## Materiais oficiais e universidade

**Status: aguardando os arquivos aprovados pelo responsável do programa.**

Estrutura recomendada para organizar os arquivos antes de carregar no bucket privado partner-materials:

- /marca/ — logo oficial, manual de marca e arquivos de uso autorizado.
- /comercial/ — apresentação institucional, roteiro comercial e FAQ aprovado.
- /produto/ — apresentação do ICATRIX, funcionalidades, planos e comparativos aprovados.
- /treinamento/ — aulas, vídeos, PDFs e avaliações com gabarito.
- /juridico/ — termos e políticas vigentes, somente versões aprovadas.

Para cada arquivo, registrar: nome, categoria, versão, responsável, data de aprovação, público permitido e caminho de storage. Não publicar placeholders, arquivos fictícios ou material não aprovado. Confirmar que o bucket é privado e que downloads são entregues por URL assinada com expiração curta.

## Matriz de testes por perfil

Usar contas de teste reais, separadas e autorizadas. Não criar usuários falsos em produção.

| Perfil | Pode | Não pode |
|---|---|---|
| Superadmin | Administrar usuários, papéis, saques e configurações autorizadas | Ignorar trilha de auditoria |
| Administrador | Operar recursos administrativos delegados | Conceder superadmin se não autorizado |
| Gerente comercial | Acompanhar indicadores e equipe no escopo permitido | Ler equipes fora do escopo |
| Líder comercial | Acompanhar sua equipe e oportunidades permitidas | Alterar dados de outras equipes |
| Parceiro comercial | Ver seus dados, indicações, CRM, comissões e materiais publicados | Ver dados financeiros/CRM de outro parceiro |
| Cliente indicado | Acessar apenas recursos destinados ao seu perfil | Acessar módulos internos de parceiros |

### Casos mínimos de aceite
- [ ] Parceiro A não consegue consultar perfil, oportunidades, atividades, comissões ou saques do Parceiro B.
- [ ] Parceiro não consegue chamar RPC administrativa para mudar papel/status ou revisar saque.
- [ ] Líder não consegue consultar equipe que não lidera.
- [ ] Administrador só executa operações permitidas pela política do backend.
- [ ] URLs assinadas expiram e não permitem acesso a material não publicado.
- [ ] Tentativas negadas não vazam dados sensíveis.
- [ ] Saque, comissão e webhook preservam ledger imutável e idempotência.
- [ ] Exportação LGPD retorna apenas os dados do titular autenticado.

## Critério para liberar o PR

Manter o PR em rascunho até que build, lint e testes passem; as permissões sejam verificadas com contas de cada papel; o bootstrap seja executado pelo proprietário; o webhook Stripe seja validado com assinatura real; e os materiais oficiais aprovados estejam no bucket privado. Só então realizar revisão final e solicitar autorização expressa para merge/publicação.
