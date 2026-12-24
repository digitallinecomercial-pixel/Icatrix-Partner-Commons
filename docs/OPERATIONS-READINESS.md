# ICATRIX PARTNERS — preparação para produção

Este documento separa o que está implementado no repositório do que ainda depende de execução no Lovable Cloud ou de validação operacional. Merge no GitHub não aplica migrations nem configura secrets.

## Pronto no código versionado

- [x] Aplicação React/TanStack Start e rotas dos módulos de parceiro e administração.
- [x] Build, typecheck, lint e testes automatizados executados pelo workflow `Build, typecheck, lint and tests`.
- [x] RLS e políticas SQL versionadas nas migrations existentes.
- [x] Ledger financeiro com proteção contra UPDATE/DELETE e processamento idempotente previsto nas migrations.
- [x] Correção para não desmontar telas/formulários em renovações de token do mesmo usuário.
- [x] Migration versionada `0013_save_signup_segments.sql` para persistir os segmentos do cadastro em `profiles.segments`.

## Pendente — execução fora do GitHub

1. **Banco de produção (Lovable Cloud):** aplicar e verificar as migrations `0004` a `0013`. Isso inclui trava do Superadmin e proteção do gabarito da Universidade, criação automática de oportunidades no CRM, pontes de cobrança/reembolso/cadastro, consentimento e persistência dos segmentos. A migration `0013` é nova neste PR; as migrations `0000` a `0012` permanecem intocadas.
2. **Secrets do ambiente Lovable Cloud:** configurar `STRIPE_WEBHOOK_SECRET` (signing secret do endpoint Stripe, prefixo `whsec_`) e `ICATRIX_BRIDGE_SECRET` no cofre do projeto PARTNERS. Nunca inserir esses valores no GitHub, código, logs ou chat.
3. **E-mail:** configurar e validar o domínio próprio de envio, SPF, DKIM e DMARC, além dos remetentes usados pelo programa.
4. **Universidade:** enviar e validar os vídeos dos 12 treinamentos, conteúdos, provas e materiais associados.
5. **Materiais oficiais:** enviar os arquivos aprovados dos 8 materiais para o bucket privado, conferindo permissões e URLs assinadas.
6. **Contas de teste:** revisar e limpar contas de teste aprovadas somente após identificar cada conta e preservar o proprietário e os registros financeiros/auditáveis.
7. **Teste ponta a ponta:** validar cadastro com segmentos, clique de indicação, atribuição e oportunidade no CRM, assinatura, reembolso, comissão líquida de 30% após taxas Stripe e impostos identificados separadamente, saque mínimo de R$ 100,00 e envio/recebimento de e-mails.

## Segurança e regras financeiras que não podem ser alteradas

- Comissão de 30% sobre o valor efetivamente recebido, descontando taxas de processamento Stripe e impostos identificados separadamente.
- Reembolsos e estornos devem gerar reversões proporcionais, preservando o histórico no ledger imutável.
- Saque mínimo de R$ 100,00; não simular pagamento PIX como transferência concluída.
- Papéis ficam em `user_roles`, protegidos por RLS e autorização no banco.
- Eventos de cobrança devem ser validados e processados de forma idempotente.
- Não conceder privilégios automaticamente ao primeiro usuário cadastrado.

## Matriz mínima de aceite antes da operação real

- [ ] Parceiro A não consulta dados, oportunidades, atividades, comissões ou saques do Parceiro B.
- [ ] Parceiro não executa RPC administrativa nem altera papéis/status.
- [ ] Administrador comum não concede nem remove Superadmin.
- [ ] Gabaritos das provas não são legíveis diretamente pelo cliente.
- [ ] Materiais privados só são acessíveis a parceiros autorizados e por URLs assinadas com expiração.
- [ ] Cadastro salva segmentos sem aceitar estruturas inesperadas ou conteúdo ilimitado.
- [ ] Webhooks rejeitam assinatura inválida e não duplicam lançamentos em reenvios.
- [ ] Reembolsos preservam o ledger e fazem a reversão proporcional correta.
- [ ] Exportação LGPD retorna somente dados do titular autenticado.

**Atenção:** CI verde comprova a qualidade do código testado, não comprova que as migrations foram aplicadas no Lovable Cloud, que secrets foram configurados ou que os testes reais de integração passaram.
