# ICATRIX PARTNERS — estado real da entrega

## Implementado no código do repositório
- [x] Vídeo do proprietário otimizado e vinculado à aula Demonstração do produto; reprodução e pausa verificadas dentro da Universidade no computador e no celular, com armazenamento privado.
- [x] Aplicação independente, identidade visual, páginas públicas e links de indicação.
- [x] Autenticação, cadastro, recuperação e redefinição de senha.
- [x] Perfis, papéis, aprovação de parceiros e administração.
- [x] CRM com oportunidades, etapas e histórico de atividades.
- [x] Financeiro do parceiro: resumo, ledger, solicitação de saque PIX e histórico.
- [x] Administração de saques: aprovação, rejeição e registro de comprovante.
- [x] Universidade: cursos, questionários, envio de respostas e progresso.
- [x] Equipes, campanhas e biblioteca de materiais.
- [x] Liderança de equipe: liberação com 10 clientes ativos, faixas de 2%/3%/5% em 1 nível, convite por link, painel do líder e visão da administração (migração 0016 aplicada).
- [x] Cartão de rua (`/cartao`): cartão digital do parceiro com QR Code, código, planos e envio do link pelo WhatsApp do cliente.
- [x] Perfil, exportação de dados e solicitação LGPD.
- [x] Endpoint de webhook Stripe com validação HMAC e registro idempotente.
- [x] Bridge autenticada para eventos de cobrança ICATRIX, isolada do produto principal.
- [x] Regras financeiras e trilha de auditoria no PostgreSQL; processamento de eventos sem conciliação completa fica em revisão, sem gerar comissão estimada.
- [x] Build e TypeScript aprovados na execução de validação registrada no GitHub em 23/12/2026.

## Estado real do banco PARTNERS
- [x] Banco Lovable Cloud independente habilitado.
- [x] Perfil de proprietário `digitallinecomercial@gmail.com` encontrado, aprovado e com papel `superadmin` confirmado por consulta somente leitura.
- [ ] A tabela `drizzle.__drizzle_migrations` contém quatro registros; as migrações versionadas 0004–0010 ainda precisam ser aplicadas pelo fluxo oficial do Lovable/Drizzle.
- [ ] Depois da aplicação, conferir journal Drizzle, funções/RPCs e políticas RLS.

## Pendências para liberação operacional
1. Aplicar as migrações 0004–0010 pelo ambiente Lovable Cloud. Não executar SQL avulso nem usar banco do ICATRIX principal.
2. Configurar `STRIPE_WEBHOOK_SECRET` no cofre de Secrets do projeto PARTNERS e validar evento de teste/live conforme a conta.
3. Configurar `ICATRIX_BRIDGE_SECRET` no mesmo cofre e combinar o formato do payload assinado com o serviço de cobrança do ICATRIX principal, sem conectar ou alterar seu banco.
4. Validar ponta a ponta com contas de teste separadas: cadastro, aprovação, indicação, CRM, conciliação, comissão líquida, reembolso proporcional, bloqueio de saque, saque e auditoria.
5. Carregar materiais oficiais aprovados no bucket privado e validar URLs assinadas.
6. Confirmar sincronização do commit final no Lovable, salvar/publicar e fazer smoke test no domínio/preview publicado.

## Regras financeiras obrigatórias
- Comissão de 30% sobre o valor efetivamente recebido pelo ICATRIX, após taxas de processamento; impostos identificados separadamente conforme conciliação aprovada.
- Não calcular comissão sobre valor bruto nem sobre payload não verificado.
- Reembolso/estorno deve gerar reversão proporcional e preservar o histórico imutável no ledger.
- Saque mínimo de R$ 100; pedido PIX é analisado e pago manualmente, não há transferência automática.

## Escopo e isolamento
- Este repositório e seu banco são exclusivos do ICATRIX PARTNERS.
- Não acessar, alterar ou migrar o repositório, Supabase, Stripe, autenticação ou tabelas do ICATRIX principal.
- Segredos nunca entram no Git, no frontend, em issues ou em mensagens.

## Configuração de e-mail — etapa atual
- [x] Preparar envio gerenciado e modelos de autenticação em português para notify.icatrix.com.
- [ ] Verificação de DNS do domínio (aguarda propagação/validação no provedor).
- [ ] Publicar as rotas de e-mail e confirmar uma entrega após a verificação.
