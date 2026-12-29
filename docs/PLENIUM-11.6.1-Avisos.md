# Avisos automáticos de reservas online

## Instalação

1. Use uma base com o módulo de reservas, SQL 11.5.3, franquia transacional e conexão de cliente já operacionais. Execute PLENIUM-11.6.1-Avisos.sql no Supabase. A rotina não importa pedidos antigos.
2. Publique o conteúdo do ZIP na raiz do projeto. Preserve as variáveis existentes do chatbot. Configure BOOKING_NOTICES_ENABLED=true no servidor de produção e confirme que CRON_SECRET está definido. Faça novo deploy após alterações de variáveis.
3. Ative pg_net e pg_cron no Supabase. No Vault, crie plenium_cron_secret com o mesmo valor de CRON_SECRET. Não cole o segredo no editor SQL nem no repositório. Confira o domínio de produção no arquivo PLENIUM-11.6.1-Agendador.sql, que deve servir o POST diretamente sem redirecionamento. Execute esse arquivo. O agendador consulta a fila a cada minuto e chama o portal quando há eventos devidos.
4. Em Configurações → Chatbot → Notificações automáticas, escolha os eventos. Use um modelo de utilidade aprovado no WhatsApp Manager, idioma pt_BR, somente corpo, variáveis posicionais. Copie o corpo numerado da prévia para cadastrar o modelo. O texto deve coincidir exatamente, inclusive espaços e pontuação. O token do canal precisa permitir a leitura dos modelos e o envio. Desative as opções sem modelo. Revise textos antigos sobre reembolso conforme a política da empresa.
5. Habilite o chatbot e os dois controles de notificações e salve. Para interromper novos avisos desative o envio automático. Para um pedido específico use Interromper avisos automáticos em Pré-reservas. Uma tentativa já aceita ou em andamento pode chegar ao destinatário.

## Homologação

Use inicialmente apenas Pré-reserva recebida e uma reserva nova com telefone sob seu controle. Um envio real consome a franquia e pode gerar cobrança da Meta. Aceite o recebimento de avisos e finalize a solicitação. Uma seleção temporária de datas não gera aviso. Feche o portal e verifique o WhatsApp. Consulte Envios automáticos da empresa. Repita sem consentimento e confira a ausência de disparo. Para o cartão o evento de pagamento aguarda o link. Para Pix o texto padrão direciona à página do pedido. O evento de pagamento informado depende do campo reported, sem inferir quitação a partir de uma imagem.

## Operação

O trabalhador busca até oito avisos por chamada. Um evento vale uma vez por pedido. A primeira alteração de datas gera aviso se habilitado. A agenda ainda pendente é recalculada. Avisos com atraso superior a três horas são descartados. Datas seguem o fuso da hospedagem, e o prazo da mensagem usa o horário de Brasília. Os avisos exigem um único canal em modo normal, contrato, configuração e franquia disponíveis. Conversa em atendimento humano ou pausada impede envio. Mensagens manuais continuam independentes. Não envie manualmente sem consultar a fila.

- template indica modelo ausente, divergente ou inacessível.
- channel e credential indicam conexão ou autorização indisponível.
- wallet e contract indicam problema de franquia ou contrato.
- human indica conversa pausada ou com atendente.
- Em processamento prolongado ou Conferir envio exige conciliação antes de qualquer nova mensagem. Não reenvie automaticamente.
- Aceito pela Meta indica aceite da API. O histórico desta versão não acompanha entrega ou leitura.

Para parar o agendador execute apenas se necessário `select cron.unschedule('plenium-booking-notices');`. Desligue também o controle de envio no portal. Não exclua a fila ou o histórico financeiro.
