# Ordem obrigatória de publicação

1. Registrar o commit e deployment estáveis da 10.5.3 e assegurar backup do banco. Guardar a definição de nexus_hotel_copy_matrix da 10.5.3. Trabalhar primeiro em homologação.
2. Executar no editor SQL somente supabase/migrations/PLENIUM-11.1.sql. A migração é transacional. Se falhar, interromper e conferir as dependências. Não executar relatórios, scripts Node ou testes no editor SQL. Não reaplicar o SQL 10.5.3 após a nova migração.
3. Extrair o pacote na raiz do projeto. Executar na raiz a limpeza abaixo. Ela só exclui os dois arquivos da versão conhecida e interrompe se houver divergência. Se estiver usando apenas o GitHub pelo navegador, remover os dois arquivos listados em ARQUIVOS.txt na mesma branch antes de fazer merge.
4. Preparar primeiro os novos módulos hotel-sales.mjs, hotel-sales.css e hotel-sales.jsx com as dependências de formulário e PDF. Depois incluir as telas, rota, catálogo, page.jsx, testes e documentação. Conferir inclusões, alterações e exclusões. Usar um único commit ou merge para a aplicação. Não publicar cada arquivo separadamente.
5. Executar a validação, os testes e o build. Depois do checklist, repetir a ordem no ambiente de destino, em janela de manutenção. Entre o SQL e a nova aplicação, a antiga ação de duplicar diárias já não estará disponível.

~~~bash
node scripts/retirar-copia-diarias.mjs
npm run validate
node --test tests/*.mjs
npm run build
~~~

## Checklist de homologação

- [ ] CORE sem Comercial e com API bloqueada. Testar um gestor ECO, um operador e uma unidade não autorizada.
- [ ] Confirmar ausência da cópia de diárias, editar e gravar um preço de teste na matriz. Conferir ações de tarifa, período e alertas no celular.
- [ ] Elaborar orçamento com duas alternativas em período com regras, pacote, inclusão e serviço adicional. Comparar cada composição com a cotação do mesmo quarto no fluxo comum. Conferir ausência de bloqueio, reserva ou lançamento.
- [ ] Revisar e abrir a versão anterior. Testar motivo obrigatório, validade, aprovação de uma alternativa e ajuste autorizado. Conferir que gerar PDF não altera a situação.
- [ ] Alterar um preço ou ocupar o quarto antes da conversão. Verificar bloqueio e divergência. Converter proposta válida em duas abas. Conferir uma reserva, hóspede, vínculo e preço.
- [ ] Consultar voucher direto e convertido. Verificar dados do hotel, política, PDF, impressão, contatos, pagamento parcial, estorno e bloqueio após cancelamento. Conferir o texto antes de qualquer envio manual.
- [ ] Conferir período e unidade do painel, uma proposta por negociação, vencimentos e separação entre potencial, valor convertido e recebimento.

## Reversão

Suspender novas conversões e registrar os números já convertidos. Restaurar o commit e o deployment anteriores, inclusive os dois arquivos removidos. Aplicar a função antiga pelo SQL da 10.5.3 somente na reversão. Após verificar que o portal 11.1 não está recebendo requisições, retirar a nova RPC com o trecho abaixo. Preservar a tabela, as restrições e a auditoria. A reversão não cancela reservas nem estorna valores.

~~~sql
begin;
drop function if exists public.nexus_hotel_sales(uuid,uuid,uuid,jsonb);
notify pgrst,'reload schema';
commit;
~~~
