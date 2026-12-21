# PLENIUM 10.5.1 — implantação, validação e reversão

**Pacote consolidado de substituição.** Base de comparação PLENIUM-main(20261221-140949).zip. O anexo PLENIUM-main(20261221-142632).zip já continha cinco dos 13 arquivos anteriores. Os oito caminhos restantes foram incorporados e a revisão inclui os 13. Não instalar o ZIP incremental anterior em cima deste.

## Ordem obrigatória

1. Guardar o commit e a implantação estável anteriores à 10.5.1, exportar as definições atuais das funções do banco e garantir que haja backup recuperável. Fazer o primeiro ensaio em homologação. Conferir se há outros arquivos locais ainda não publicados.
2. No SQL Editor, executar inteiro e apenas o arquivo supabase/migrations/PLENIUM-10.5.1.sql com privilégio de migração. O script começa com comentários SQL e abre uma transação. O pré-requisito verifica presença e acesso às rotinas existentes, sem certificar todas as assinaturas ou o comportamento em produção. Em caso de erro, interromper a publicação e verificar a definição indicada. Nenhum arquivo .md ou .fixture deve ser executado no Supabase.
3. Extrair o ZIP sobre a raiz que contém package.json. Preparar localmente primeiro os arquivos de src/lib/commercial e src/lib/chatbot, depois src/app/portal/hotel-copy.mjs e hotel-copy.jsx, depois src/app/api/portal/hotelaria/copy.mjs e route.js, então hotelaria.jsx, hotel-rates.jsx e hotel-work.jsx na pasta portal. Adicionar os testes, a migração e os documentos. A ordem de preparação evita imports incompletos. Publicar os arquivos em **um único commit**.
4. Rodar npm run validate, node --test tests/*.mjs e npm run build. Publicar o commit somente após validar o banco de homologação e a compilação. Incluir o processo de mensagens se a execução estiver em implantação própria. Atualizar as abas abertas para retirar a interface antiga de gravação sequencial de circulação.
5. Cumprir o checklist abaixo. Não liberar para produção se o ensaio com as RPCs instaladas divergir. Não há necessidade de novas chaves no cliente, alteração de preços ou recadastro na Meta.

## Reversão

1. Suspender o uso de Duplicar durante a reversão. Restaurar a implantação estável anterior à 10.5.1, inclusive o executor de mensagens se publicado à parte. Atualizar as sessões abertas do portal. Evitar regressar ao pacote parcial com gravação em sequência.
2. Após retirar a versão nova de circulação, para bloquear a entrada de duplicação no banco, executar a instrução abaixo com o dono da função. A reinstalação do SQL consolidado restabelece a permissão.

```sql
revoke execute on function public.nexus_hotel_copy(uuid,uuid,uuid,uuid,jsonb) from service_role;
notify pgrst,'reload schema';
```

3. Conservar as tabelas novas com RLS e a função de leitura restrita. A versão anterior não depende delas. Exportar modelos e comprovantes antes de qualquer futura remoção de esquema. Transações rejeitadas não requerem limpeza. A reversão da aplicação preserva as cópias já confirmadas. Revisar individualmente eventuais cadastros válidos que devam ser desativados pelos mecanismos existentes. Não apagar históricos, reservas ou ordens.

## Checklist de homologação

- [ ] CORE sem painel novo. Gestor ECO com cópia individual. Operador sem acesso. INTEGRA com seleção apenas de unidades autorizadas.
- [ ] Acomodação com equipamento e capacidade fixa. Conferir prévia manual, prefixo, número inicial, quantidade, zeros e unidade. Validar colisão com nome existente. Cancelar a prévia sem gravar.
- [ ] Em homologação isolada, provocar falha no segundo item e no último vínculo tarifário. Conferir ausência de registros, lançamentos de auditoria e recibo da tentativa rejeitada. Repetir com duas sessões disputando a última vaga e reenviar uma confirmação com o mesmo identificador.
- [ ] Criar, renomear, substituir configuração, desativar, reativar e excluir modelo. Conferir em um segundo dispositivo da organização. Confirmar recusa com versão obsoleta, outra organização ou destino sem dependência. Modelos do protótipo local precisam ser salvos novamente enquanto houver uma origem válida.
- [ ] Copiar tarifa simples, período isolado, diária, pacote e regra. Replicar uma composição para a mesma unidade e outra unidade. Conferir IDs novos, serviços, categoria, modalidade, prioridades, datas e vínculos. Validar simulação tarifária e preservação de reservas antigas.
- [ ] Conferir produto, serviço, procedimento, critério, enxoval, material, equipamento, tipo de limpeza e manutenção, programação preventiva. Revisar antes de ativar. Nenhuma ordem deve nascer da duplicação.
- [ ] Repetir os cenários comerciais A–E do relatório. Pedir atendente, assumir atendimento, confirmar silêncio do chatbot e usar Encerrar e retomar chatbot. Verificar que a proposta anterior permanece intacta.
