## Novidades da V2.19

- **Mais tempo para o bloco no ar**: no RELÓGIO, embaixo do PRÓXIMO BLOCO, os botões **−1 MIN**, **+1 MIN** e **+5 MIN** tiram ou dão tempo ao bloco que está no ar, e **⏱ DEFINIR TEMPO** diz quanto falta (atalhos de 1 a 30 min, ou digite `7` para 7 minutos e `2:30` para 2min30).
- Funciona no **link do diretor**: deixe o relógio aberto no notebook dele e ele mesmo vai dando ou tirando tempo. Também aparece na janela destacada (⧉ DESTACAR).
- Muda o roteiro de verdade: no modo DURAÇÃO a duração do bloco; no modo HORA DO DIA os horários dos blocos seguintes andam juntos. Os blocos com **📌 hora fixa** não saem do lugar (o bloco antes deles encolhe). Se o próximo bloco tiver 📌, aparece um aviso de que o tempo não pode crescer.
- **⏱ CRONÔMETRO**: sem roteiro montado, o mesmo DEFINIR vira uma contagem regressiva avulsa (palestra, intervalo).
- Stream Deck/Companion: `GET /api/rundown/add?min=1`, `add?min=-1` e `left?min=5`.
- O editor do roteiro acompanha as mudanças feitas em outro aparelho (diretor, Stream Deck), em vez de ficar com a versão antiga na tela.
- Cada ajuste fica registrado na LINHA DO TEMPO (ex.: "+2 min no bloco PAINEL").

## Da V2.18

- **Roteiro por foto**: no editor do roteiro (RELÓGIO), **📷 FOTO / TEXTO → TIRAR OU ESCOLHER FOTO**. Fotografe o rundown impresso (pelo celular também, inclusive pelo link do diretor) e a IA lê os blocos, horários e durações. Ela percebe sozinha se o roteiro é por hora do dia ou por duração e avisa o que ficou ilegível.
- Antes de usar, aparece a lista para **conferir**: **✓ USAR ESTE ROTEIRO** troca o roteiro, **+ ADICIONAR NO FIM** junta ao que já existe. Depois dá para corrigir qualquer bloco no editor.
- A foto precisa de internet e de uma **chave da API da Anthropic** (CONFIGURAÇÃO → ROTEIRO POR FOTO). A chave fica só no computador do rack e nunca é mostrada de volta. Cada foto custa poucos centavos de dólar.
- **Sem internet ou sem chave**: cole o texto do roteiro na mesma janela (Texto ao Vivo do iPhone, Google Lens no Android, WhatsApp, Word ou Excel) e aperte **MONTAR A PARTIR DO TEXTO**. Entende linhas como `20:15 ABERTURA`, `ABERTURA 10:00`, `PAINEL 1 — 30 min` e colunas copiadas do Excel.

## Da V2.17.1

- **Corrigido: o painel travava depois de rolar a página** em outro computador ou no tablet (arrastando a barra de rolagem ou rolando com o dedo). O relógio e os equipamentos paravam de atualizar até recarregar a página. Agora rolar não trava mais nada.

## Da V2.17

- **Link do diretor**: em CONFIGURAÇÃO → ACESSO PELA REDE, **⏱ CRIAR LINK DO DIRETOR** gera um endereço (ex.: `http://192.168.0.10:8787/d/…`) que abre **só o RELÓGIO e o ROTEIRO**. O diretor muda blocos, horários e aperta PRÓXIMO, e não vê mais nada: o monitor só manda o roteiro para esse aparelho e recusa qualquer outro pedido. Botões para copiar e mandar pelo WhatsApp. **NOVO LINK** derruba o anterior e **DESLIGAR LINK** tira o acesso na hora.
- **Senha do painel** (opcional): com ela, os outros aparelhos da rede (tablets, celulares, telão) pedem a senha uma vez e ficam lembrados. O computador do rack nunca pede. **Ela é necessária para o bloqueio do diretor valer**: sem ela, qualquer um na rede ainda abre o painel normal. Trocar a senha desconecta os aparelhos que já tinham entrado.
- Os atalhos do Companion/Stream Deck (próximo bloco, marcador, checklist, vigilância) continuam funcionando sem senha. Só a leitura de `/api/companion` pelo Generic HTTP passa a exigir a senha.

## Da V2.16

- **Roteiro que se ajusta sozinho**: arraste os blocos pelo ⠿ (mouse ou dedo) ou use ↑ ↓ para mudar a ordem; ＋ insere um bloco logo abaixo; ✕ apaga. No modo HORA DO DIA os horários seguintes andam juntos, e a duração de cada bloco também pode ser editada (os de depois se ajustam).
- Mudar a hora de um bloco empurra os blocos de depois. Mudar a hora do 1º bloco leva o programa inteiro.
- **📌 Hora fixa**: marque blocos que não podem sair do horário (intervalo comercial, link ao vivo). O bloco antes dele estica ou encolhe. Se não couber, o 📌 é empurrado com aviso e volta sozinho para a hora fixa quando couber de novo.
- **Dá para mexer com o programa no ar**: o bloco que está no ar continua o mesmo (marcado como NO AR no editor) e o histórico de inícios acompanha a nova ordem.
- Corrigido: a HORA grande do relógio ficava cortada em telas médias.

## Da V2.15

- **Destacar o relógio em outra janela**: o botão **⧉ DESTACAR** (no RELÓGIO e no quadro do PAINEL) abre só o relógio numa janela separada, chamada "RELÓGIO · RACK MONITOR". Dá para compartilhar só essa janela (Zoom, Meet, Teams, OBS, telão) e continuar usando as outras telas do painel no notebook.
- A janela destacada não mostra menu, faixas de alerta, avisos nem toca som. Os botões (◀, PRÓXIMO, ESCONDER LISTA, TELA CHEIA) ficam bem apagados e acendem quando o mouse passa por cima. O tamanho do relógio acompanha o tamanho da janela.
- Clicar de novo em DESTACAR reaproveita a mesma janela, sem abrir outra.

## Da V2.14

- **Relógio por DURAÇÃO ou por HORA DO DIA**: no RELÓGIO, em CONTAR POR, escolha **⏱ DURAÇÃO** (como antes: cada bloco tem uma duração e o relógio conta a partir do INICIAR) ou **🕐 HORA DO DIA** (cada bloco tem a hora em que entra, ex.: 20:15; aceita também 2015 ou 20h15).
- No modo HORA DO DIA o relógio conta **até a hora do próximo bloco**, mostra **quanto falta para o programa começar**, avisa quando **já passou da hora**, e o ritmo compara com a grade (bloco que começou atrasado ou estourou o horário). A lista mostra quanto cada bloco entrou fora da hora.
- Mudar a hora do 1º bloco empurra o programa inteiro. FIM DO PROGRAMA é opcional (vazio = último bloco conta para cima). Atravessa a meia-noite normalmente.
- Trocar de modo converte o roteiro (durações viram horários e vice-versa). O COPIAR DE OUTRO DIA leva o modo e os horários junto.

## Da V2.13

- **Relógio do roteiro na tela PAINEL**: entre ALERTAS ATIVOS e ÚLTIMOS EVENTOS aparece o quadro RELÓGIO · ROTEIRO com a hora, o bloco atual e o tempo restante (amarelo perto do fim, vermelho se estourar, com barra de progresso), há quanto tempo está no ar, o ritmo (no tempo / atrasado / adiantado) e o próximo bloco. Botões para iniciar o programa e passar de bloco sem sair do PAINEL.
- **Liga e desliga em cada aparelho**: o ✕ esconde o quadro naquele computador, tablet ou celular (os outros não mudam). Para mostrar de novo, clique em ⏱ RELÓGIO ao lado de ÚLTIMOS EVENTOS.

## Da V2.12.1

- **A tela recarrega sozinha depois de uma atualização**: antes, o navegador que já estava aberto continuava com a tela da versão anterior (por exemplo, sem o botão novo do RELÓGIO) até alguém apertar Ctrl+Shift+R. Agora o painel percebe que o monitor mudou de versão e recarrega sozinho, em todos os aparelhos (PC do rack, tablets, celulares, telão).

## Da V2.12

- **Copiar roteiro de outro dia**: no RELÓGIO, o botão **⧉ COPIAR DE OUTRO DIA** lista os roteiros dos jobs anteriores (com busca por job, cliente ou local) e copia os blocos e tempos para o job atual. Dá para **usar o roteiro inteiro** ou **adicionar no fim** do atual. Depois é só ajustar o que mudou.
- Corrigido: dois jobs abertos no mesmo segundo caíam na mesma pasta e o segundo apagava o primeiro.

## Da V2.11

- **Senha de administrador**: para alterar a configuração por outro aparelho da rede (tablet, celular, outro PC) é preciso digitar a senha definida no computador do rack. Sem senha definida, só o computador do rack altera a configuração. Todos continuam vendo o painel normalmente.
- **Formatar exige o PIN de comandos.**
- **Senhas protegidas**: a senha do e-mail e o token do Telegram não são mais enviados para o navegador.
- **Proteção contra sites maliciosos**: um site aberto no navegador do rack não consegue mais mandar comandos para o monitor (nem por DNS rebinding). Acesso por nome DNS próprio: inclua o nome em `allowedHosts` no config.json.
- **Atualização assinada**: o monitor só instala versões com assinatura digital válida.
- **Volta automática**: se a versão nova não abrir, ou cair nos primeiros minutos, o monitor volta sozinho para a anterior.
- **Instalar sozinho** espera também a vigilância desarmada e longe dos horários da agenda.
- **Canal beta** opcional para testar versões antes de liberar para todos.
- **Keys e DSK das ATEMs**: a aba ATEM mostra cada upstream key (USK) de cada M/E com o tipo (LUMA, CHROMA, PATTERN, DVE/PIP), a fonte de fill/key, se está NO AR e se entra ou sai no próximo CUT/AUTO; e cada DSK com a fonte, NO AR e TIE. Na tela PAINEL, o que está no ar aparece embaixo de cada ATEM. A linha do tempo registra a fonte quando um key entra ou sai, e o Companion ganha as variáveis `meN_keyN`, `meN_keyN_src`, `dskN` e `dskN_src`.
- **Visual novo com a identidade DON**: logo DON Broadcast Engineer no topo, nos relatórios, no ícone do programa (Windows e Mac) e no ícone do navegador; verde neon e prata no painel. Vermelho continua só para alerta, REC e PGM.
- Atalhos do Windows criados sem PowerShell (menos alarmes de antivírus).
- Corrigido: opções de atualização e modelo de nome dos clipes não eram salvos.

## Da V2.10.2

- **Corrigido "102 invalid value" ao formatar**: o exFAT aceita no máximo **11 caracteres** no nome do cartão e o nome sugerido era maior. Agora o nome é ajustado sozinho (exFAT 11, HFS+ 27) e, se o gravador ainda recusar o nome, formata mantendo o nome atual do cartão.
- A lista de formatação mostra só os slots **com cartão montado** e marca qual está ATIVO.

## Da V2.10.1

- **Formatar cartão/SSD também no modo "Via Companion"**: quando o Companion ocupa a conexão do HyperDeck, a formatação agora vai pela **REST API** do HyperDeck (canal separado — não derruba o Companion). O botão **⌫ FORMATAR CARTÃO / SSD** aparece no card do gravador (com comandos liberados) e lista as mídias com nome, espaço livre e qual está ativa.
- Requer firmware do HyperDeck 8.4 ou mais novo.

## Da V2.10

- **Atualização automática pelo GitHub**: o monitor procura versão nova ao abrir e a cada 6 horas. Quando tem, aparece **⬆ NOVA VERSÃO** no topo — um clique e ele baixa, confere (SHA-256) e reinicia sozinho. Sem desinstalar, sem instalar de novo. Configuração, jobs e relatórios são mantidos.
- Opção de instalar sozinho (só quando nenhum gravador estiver em REC): CONFIGURAÇÃO → SISTEMA → ATUALIZAÇÕES.

### Da V2.9
- Painel mostra todas as M/E de cada ATEM.
- Nome automático nos clipes (REC pelo monitor).
- Inventário de cartões por job (imprimir/PDF/CSV).
- Alarme "ESQUECEU DE GRAVAR?".
