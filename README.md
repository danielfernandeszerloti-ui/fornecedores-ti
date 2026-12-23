# Zerbini Gestão TI · Grupo Zerbini

(Antes chamado **Fornecedores TI**. O endereço continua o mesmo.)

Sistema da TI para gerenciar **fornecedores, contratos, faturas, licenças, serviços, orçamento e incidentes**, com **indicadores para a diretoria**, **alertas automáticos** e **auditoria** de tudo o que é alterado. O visual segue o do **Zerbini Helpdesk**: fonte Poppins, cores e logotipo do Grupo Zerbini, cabeçalho com abas e tela de login com a mesma arte.

- **Endereço:** https://fornecedores.grupozerbini.com.br
- **Versão atual:** 1.3.1
- **Administrador inicial:** daniel.zerloti@grupozerbini.com.br

---

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Como funciona o acesso (login, senha forte e autenticador)](#2-como-funciona-o-acesso)
3. [Papéis e permissões](#3-papéis-e-permissões)
4. [Módulos](#4-módulos)
5. [Automações](#5-automações)
6. [Indicadores do Painel](#6-indicadores-do-painel)
7. [Arquitetura](#7-arquitetura)
8. [Instalação do zero](#8-instalação-do-zero)
9. [Configuração do e-mail (SMTP)](#9-configuração-do-e-mail-smtp)
10. [Publicação e domínio](#10-publicação-e-domínio)
11. [Primeiros passos depois de instalar](#11-primeiros-passos-depois-de-instalar)
12. [Rotina de uso](#12-rotina-de-uso)
13. [Administração do dia a dia](#13-administração-do-dia-a-dia)
14. [Como atualizar o sistema](#14-como-atualizar-o-sistema)
15. [Limites do plano gratuito do Supabase](#15-limites-do-plano-gratuito-do-supabase)
16. [Problemas comuns e soluções](#16-problemas-comuns-e-soluções)
17. [Consultas úteis (SQL)](#17-consultas-úteis-sql)
18. [Estrutura do banco](#18-estrutura-do-banco)
19. [Estrutura dos arquivos](#19-estrutura-dos-arquivos)
20. [Histórico de versões](#20-histórico-de-versões)

---

## 1. Visão geral

| O quê | Como |
|---|---|
| Site | Páginas estáticas (HTML + JavaScript), publicadas no **GitHub Pages** |
| Banco, login e arquivos | **Supabase**, no mesmo projeto do sistema de Compras (`ypegracrmbiuvvhlxzyh`), com tabelas próprias de prefixo `gf_` |
| E-mails | Pelo SMTP da empresa (Exchange hospedado, `smtp.emailexchangeonline.com`), usando a fila de e-mails do Compras |
| Automações | Rotina diária dentro do banco (`pg_cron`), às 7h de Brasília |
| Independência | Não depende do Helpdesk nem da Gestão de Ativos. Divide o projeto Supabase com o Compras, mas cada sistema tem sua própria lista de pessoas com acesso |

---

## 2. Como funciona o acesso

O login tem **três camadas**:

1. **E-mail corporativo** (`@grupozerbini.com.br`). Outros domínios são recusados pelo banco.
2. **Senha forte**, com todas estas regras:
   - 12 caracteres ou mais
   - pelo menos uma letra maiúscula e uma minúscula
   - pelo menos um número
   - pelo menos um símbolo (`! @ # $ % …`)
   - não pode conter o nome do e-mail (ex.: `daniel`)
3. **Código de 6 dígitos do app autenticador** (Microsoft Authenticator, Google Authenticator ou similar), que muda a cada 30 segundos.

### Regras importantes

- **A senha é a mesma do Compras.** Os dois sistemas usam as mesmas contas do Supabase. Trocar a senha em um troca no outro.
- **O acesso é separado.** Ter conta no Compras não dá acesso a este sistema. Só entra quem estiver em **Configurações → Equipe**.
- **O código do autenticador é pedido de novo a cada 7 dias**, mesmo com o navegador aberto.
- **Senha fraca obriga a troca.** Quem entra com uma senha que não segue as regras (por exemplo, uma senha antiga do Compras) é levado direto para a tela de troca.
- **A proteção é no banco, não só na tela.** Sem a segunda etapa confirmada (`aal2`), ou sem estar na equipe, o banco não devolve nem grava nenhum dado, mesmo que alguém tente acessar por fora do site.

### Primeiro acesso (passo a passo para o usuário)

1. Abrir https://fornecedores.grupozerbini.com.br e clicar em **Primeiro acesso ou esqueci a senha**.
2. Informar o e-mail corporativo e clicar em **Enviar código**.
3. Abrir o e-mail **"Código de acesso · Sistemas de TI Zerbini"** (olhar também o lixo eletrônico) e digitar os 6 números.
4. Criar a senha forte. A lista de regras fica verde conforme cada uma é cumprida.
5. Instalar o app autenticador no celular, tocar em **Adicionar conta** e ler o **QR Code** da tela. Se não conseguir ler, usar a chave em texto que aparece abaixo dele.
6. Digitar o código de 6 dígitos que aparece no app e clicar em **Ativar e entrar**.

Se a pessoa ainda não estiver na equipe, aparece a tela **"Sem acesso a este sistema"**. O administrador precisa incluí-la em Configurações → Equipe.

### Esqueci a senha

É o mesmo caminho do primeiro acesso. Como a pessoa já tem autenticador, depois do código do e-mail o sistema pede o código do app e só então deixa criar a senha nova.

### Perdi ou troquei o celular

O administrador abre **Configurações → Equipe** e clica em **Zerar autenticador** na linha da pessoa. No próximo login, ela entra com e-mail e senha e cadastra o app de novo pelo QR Code.

---

## 3. Papéis e permissões

| Ação | Administrador | Gestor de TI | Financeiro | Diretoria | Somente leitura |
|---|:-:|:-:|:-:|:-:|:-:|
| Ver tudo (painel, cadastros, relatórios, auditoria) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Cadastrar e editar fornecedores, contratos, licenças, serviços, incidentes | ✓ | ✓ | | | |
| Registrar reajustes e renegociações | ✓ | ✓ | | | |
| Lançar e editar faturas, anexar boleto e NF | ✓ | ✓ | ✓ | | |
| **Aprovar** faturas | ✓ | ✓ | | | |
| **Registrar pagamento** | ✓ | | ✓ | | |
| Editar orçamento | ✓ | ✓ | ✓ | | |
| Resolver alertas | ✓ | ✓ | ✓ | | |
| Recebe o relatório mensal por e-mail | ✓ | | | ✓ | |
| Equipe, configurações, zerar autenticador | ✓ | | | | |
| Excluir registros | ✓ | | | | |

Regras que o banco garante:
- **Ninguém aprova e paga sozinho** a mesma fatura sem passar pelo fluxo: só o gestor ou o administrador aprova, e só o Financeiro ou o administrador registra o pagamento.
- **Sempre existe pelo menos um administrador ativo.** O sistema recusa a remoção ou o bloqueio do último.
- **Tudo vai para a auditoria**, inclusive o que o administrador fizer.

---

## 4. Módulos

### Painel
Indicadores financeiros e operacionais do mês e do ano, com gráfico dos últimos 12 meses (realizado × previsto × orçado), custo por empresa, por centro de custo e por fornecedor, alertas e próximos vencimentos. Dá para filtrar por empresa. Veja os detalhes em [Indicadores do Painel](#6-indicadores-do-painel).

### Alertas
Lista de tudo o que as automações encontraram: vencimentos, renovações, prazos de cancelamento, faturas não recebidas, duplicadas, aumentos de valor e licenças ociosas. Cada alerta abre o registro relacionado. Dá para **Resolver** manualmente. Muitos se resolvem sozinhos quando a situação muda (ex.: a fatura foi paga). O administrador pode clicar em **Verificar agora** para rodar a rotina na hora.

### Fornecedores
- **Cadastro:** razão social, nome fantasia, **CNPJ** (com validação dos dígitos), categoria, site ou portal, responsável interno e observações.
- **Contatos:** vários por fornecedor (nome, cargo, e-mail e telefone).
- **Marcas:** **crítico** (a operação depende dele) e ativo ou inativo.
- **Avaliação:** notas de 1 a 5 para qualidade, prazo, suporte e custo, com comentário e histórico.
- **Ficha:** contratos, últimas faturas, incidentes, documentos e histórico de alterações do fornecedor.
- **Importar planilha:** carrega fornecedores de um CSV, por exemplo do sistema antigo. Ignora CNPJs já cadastrados.

### Contratos
- **Dados:** objeto, número, categoria, empresa e centro de custo.
- **Valores:** valor de cada cobrança e periodicidade (mensal, trimestral, semestral, anual ou pagamento único).
- **Prazos:** dia de vencimento das faturas, vigência (início e fim, ou prazo indeterminado), renovação automática e aviso prévio para cancelar (em dias).
- **Reajuste:** índice (IPCA, IGP-M, INPC, fixo ou sem reajuste) e mês do reajuste.
- **Outros:** SLA, gestor do contrato (recebe os alertas dele), situação (vigente, em renovação, encerrado ou cancelado) e documentos (contrato e aditivos).
- **Histórico de valor:** reajustes, renegociações e aditivos. Ao registrar, o valor do contrato e das faturas previstas é atualizado sozinho. **Renegociação com redução entra no indicador de economia.**
- **Avisos na lista:** quantos dias faltam para terminar, até quando dá para cancelar e se o mês de reajuste está chegando.

> Para mudar o valor de um contrato, use **Registrar** na ficha (reajuste ou renegociação), e não o botão Editar. Assim fica o histórico e a economia é contabilizada.

### Faturas
Fluxo: **Prevista → Recebida → Aprovada → Paga** (ou **Cancelada**).

| Situação | O que significa | Quem age |
|---|---|---|
| Prevista | Criada pela automação a partir do contrato. A cobrança ainda não chegou | Financeiro ou Gestor clica em **Lançar** quando o boleto ou a NF chegar |
| Recebida | Lançada com valor e NF. Falta aprovar | Gestor de TI clica em **Aprovar** |
| Aprovada | Liberada para pagamento | Financeiro clica em **Registrar pagamento** e informa a data |
| Paga | Concluída. Se a data do pagamento passar do vencimento, fica marcada **com atraso** | — |
| Cancelada | Cobrança indevida ou duplicada (o motivo vai para as observações) | — |

- **Campos:** competência (mês de referência), número da NF, valor cobrado, valor pelo contrato, emissão, vencimento, linha digitável do boleto (com botão **Copiar**), empresa, centro de custo e categoria.
- **Anexos:** boleto, nota fiscal e comprovante, até 20 MB por arquivo.
- **Contadores no topo:** previstas, a aprovar, a pagar, vencidas e com problema. Cada um funciona como filtro.
- **Gerar previsão do mês:** cria na hora as faturas previstas da competência escolhida.
- **Ao lançar uma fatura de contrato,** o sistema usa a prevista daquele mês em vez de criar outra.
- **Compra parcelada (um boleto por parcela):** em **Lançar fatura**, marque **Compra parcelada** e informe o número de parcelas e se o valor digitado é o total ou o de cada parcela. O sistema monta as parcelas mês a mês (competência e vencimento), e dá para ajustar data e valor de cada uma antes de salvar. Cada parcela vira uma fatura própria, com seu boleto, aprovação e pagamento. Na lista aparece **1/3, 2/3…**, e a tela da parcela mostra todas as parcelas da compra e o total. Parcelas com a mesma NF **não** são marcadas como duplicadas.
- **Avisos automáticos:**
  - **Acima do contratado:** o valor cobrado passou da tolerância (padrão: 2%) sobre o valor do contrato.
  - **Possível duplicada:** mesma NF do mesmo fornecedor, ou mesmo contrato, competência e valor. O sistema avisa antes de salvar e marca a fatura.

### Compras (integração com Solicitações de Compra)

A TI usa só este sistema; o Financeiro usa só o **Solicitações de Compra** (compras.grupozerbini.com.br). Os dois estão no **mesmo projeto Supabase** (`ypegracrmbiuvvhlxzyh`).

- **Pedir uma compra:** aba **Compras → Nova solicitação**. O formulário é o mesmo do Compras (itens, valores, justificativa, urgência, data, quem compra, assinatura mensal/anual e orçamentos anexos). A solicitação entra como **setor TI** na fila normal do Financeiro, que recebe o e-mail de sempre.
- **Acompanhar:** a aba mostra a situação de cada pedido, o próximo passo e o histórico. Quem pediu ajusta e reenvia (se reprovada), registra a compra (quando é ele quem compra), anexa o comprovante e cancela.
- **Quem vê:** cada pessoa vê as próprias solicitações; **administrador e gestor de TI** veem todas as do setor TI.
- **Faturas:** continuam como antes (lançar, anexar boleto e NF, o gestor aprova). Quando a TI **aprova** uma fatura, o Financeiro recebe e-mail e a fatura aparece no Compras, na tela **Faturas de TI**, com boleto, NF e linha digitável. O Financeiro registra o pagamento lá (data, observação e comprovante opcional); aqui a fatura passa para **paga**, a auditoria mostra quem pagou e o administrador e o gestor de TI recebem e-mail.
- **Login:** a sessão daqui (senha + autenticador) vale para as funções do Compras; no Compras, o Financeiro continua entrando com senha + código por e-mail.
- O pagamento pelo próprio Fornecedores (perfil Financeiro) continua existindo, mas o caminho normal agora é o Financeiro pagar pelo Compras.

### Licenças
Produto, fornecedor e contrato, tipo, **quantidade contratada, em uso e disponível**, custo por licença por mês, empresa e centro de custo, responsável e data da última contagem.
- A barra de uso fica vermelha abaixo de 70% e amarela abaixo de 90%.
- A coluna **Ocioso/mês** mostra quanto se paga por licenças sem uso.
- O botão **Atualizar uso** registra a contagem do dia. A partir de 30 dias sem contagem, aparece "revisar".

### Serviços
Sistemas e serviços contratados (internet, e-mail, ERP, backup…): fornecedor, contrato, **criticidade** (baixa, média, alta ou crítica), **disponibilidade meta e medida** (fica vermelha se estiver abaixo da meta), área usuária, situação (operacional, degradado, fora do ar ou desativado) e número de incidentes nos últimos 12 meses.

### Orçamento
- **Seleção:** ano e empresa.
- **Totais:** orçado no ano, realizado + previsto e saldo.
- **Tabela mês a mês:** orçado, realizado, diferença e percentual de execução.
- **Linhas do orçamento:** por empresa, centro de custo e categoria, com os 12 meses editáveis. O botão **Aplicar aos 12 meses** repete o mesmo valor.

### Incidentes
Histórico de problemas com fornecedores: título, fornecedor, serviço, severidade, início e fim (a duração é calculada), protocolo do fornecedor, **SLA violado**, **crédito ou multa obtida**, descrição, tratativa e documentos. Quem cadastra serviços também pode abrir um incidente pela ficha do serviço.

### Relatórios
- **Custos por** fornecedor, categoria, centro de custo ou empresa, num período livre (de mês a mês).
- **Opções:** visão mês a mês e "só faturas recebidas" (sem as previsões).
- **Exportar CSV**, que abre no Excel com vírgula decimal. O arquivo traz o resumo e a lista de faturas do período.
- **Imprimir.**
- **Relatório gerencial mensal:** lista dos já gerados. Dá para gerar o do mês anterior na hora e, sendo administrador, enviar por e-mail.

### Auditoria
As últimas 500 alterações: **quem, quando, o quê** e, nas alterações, **o valor antigo e o novo** de cada campo. Dá para filtrar por tipo de registro e por ação (criou, alterou, excluiu, aprovou, pagou, cancelou, zerou autenticador). Cada ficha (fornecedor, contrato, fatura) também mostra o próprio histórico.

### Configurações (só administrador)
- **Equipe:** adicionar pessoas, mudar o papel, bloquear o acesso, ligar ou desligar os e-mails de alerta e **zerar o autenticador**.
- **Listas:** empresas, centros de custo, categorias, outros e-mails que recebem o relatório mensal e feriados (`AAAA-MM-DD`, usados para achar o 1º dia útil).
- **Parâmetros:** tolerância de aumento (%), quantos dias antes do vencimento a fatura prevista vira "não recebida" e endereço do sistema (usado nos links dos e-mails).

---

## 5. Automações

A rotina `gf_rotina()` roda **todo dia às 07:00 (Brasília)** pelo agendamento `gf-rotina` do `pg_cron`. Cada alerta é criado **uma única vez** (não repete no dia seguinte) e enviado por e-mail a quem deve saber.

| Automação | Quando | Quem recebe o e-mail |
|---|---|---|
| **Previsão de faturas** | Diariamente garante as previstas do mês. A partir do dia 20, também as do mês seguinte. Também roda ao cadastrar um contrato novo | — (não envia e-mail) |
| **Vencimento de fatura** | 7, 3 e 1 dia antes, enquanto não estiver paga | Administrador, Financeiro, gestores e gestor do contrato |
| **Fatura não recebida** | A fatura prevista ainda não chegou X dias antes do vencimento (padrão: 5). Vira crítico após o vencimento | Administrador, Financeiro, gestores e gestor do contrato |
| **Renovação contratual** | 90, 60 e 30 dias antes do fim | Administrador, gestores e gestor do contrato |
| **Prazo de cancelamento** | Fim do contrato menos o aviso prévio: avisa 30, 15 e 7 dias antes e no último dia | Administrador, gestores e gestor do contrato |
| **Aumento de valor** | Na hora em que a fatura é lançada acima da tolerância | Administrador, gestores e gestor do contrato |
| **Fatura duplicada** | Na hora do lançamento | Administrador, gestores, Financeiro e gestor do contrato |
| **Licenças ociosas** | Revisão mensal (um alerta por licença por mês) | Administrador e gestores |
| **Revisar contagem de licenças** | Contagem com mais de 30 dias | Só na tela (informativo) |
| **Relatório gerencial** | No **1º dia útil** do mês (pula fim de semana e feriados cadastrados), com os números do mês anterior | Administrador, Diretoria e os e-mails extras das Configurações |

Só recebe e-mail quem está **ativo** na equipe e com **"Recebe alertas e relatório por e-mail"** marcado.

**Os alertas se resolvem sozinhos** quando:
- a fatura é paga ou cancelada (vencimento e não recebida);
- a fatura prevista é lançada (não recebida);
- o contrato é encerrado ou tem o fim alterado (renovação e cancelamento);
- as licenças deixam de estar ociosas, ou a contagem é atualizada.

---

## 6. Indicadores do Painel

| Indicador | Como é calculado |
|---|---|
| **Custo de TI no mês** | Soma das faturas da competência atual (valor cobrado ou, se ainda prevista, valor do contrato), com a variação em relação ao mês anterior |
| **Custo no ano** | Soma de janeiro até o mês atual, com projeção anual (média mensal × 12) |
| **Orçado × realizado** | Realizado no ano ÷ orçado até o mês atual |
| **Faturas pagas no prazo** | Faturas pagas no ano com data de pagamento até o vencimento ÷ total de pagas |
| **Economia com renegociações** | Soma das reduções mensais registradas como *renegociação* no ano, anualizada (× 12) |
| **Desperdício com licenças** | Σ (contratadas − em uso) × custo por licença, por mês |
| **Dependência de críticos** | Parte do custo dos últimos 12 meses que vai para fornecedores críticos (marcados como críticos ou com serviço de criticidade crítica), mais a concentração nos 3 maiores |
| **Alertas em aberto** | Alertas críticos e de aviso não resolvidos, mais os contratos que terminam em até 90 dias |

O Painel também mostra:
- **Evolução das despesas nos últimos 12 meses:** realizado (azul), previsto (verde-água) e orçado (linha rosa);
- **Custo de TI por empresa e por centro de custo** no mês;
- **Maiores fornecedores** dos últimos 12 meses (os críticos em rosa).

---

## 7. Arquitetura

```
Navegador ──HTTPS──► GitHub Pages (fornecedores.grupozerbini.com.br)
    │                    index.html · app.js · config.js
    │
    └──HTTPS──► Supabase (projeto do Compras: ypegracrmbiuvvhlxzyh)
                  ├─ Auth: e-mail + senha + MFA TOTP (aal2)
                  ├─ Postgres: tabelas gf_* com RLS
                  │    ├─ gatilhos: auditoria, duplicidade, divergência, reajuste
                  │    └─ pg_cron: gf-rotina (07:00) → alertas + relatório
                  ├─ Storage: bucket privado "ti-fornecedores"
                  └─ fila fc_emails → Edge Function "enviar-emails" → SMTP da empresa
```

- **Biblioteca:** o site usa `@supabase/supabase-js@2.49.4`, carregada do CDN jsDelivr.
- **Identidade visual:** logotipo (azul no tema claro, branco no escuro), ícone e arte do login vêm do site do Helpdesk (`https://chamados.grupozerbini.com.br/logo-z-azul.png`, `logo-z-branco.png`, `parede-tech.svg`). Para usar outros arquivos, informe `logoClaro`, `logoEscuro` e `arteLogin` no `config.js`.
- **Chave no navegador:** a chave em `config.js` é a **publishable**, feita para ficar no navegador. Quem protege os dados são as regras do banco (RLS) e o login.
- **Gravações:** o site grava direto nas tabelas, e o banco decide o que cada papel pode fazer. Aprovação e pagamento passam por um gatilho que confere o papel e a ordem do fluxo.
- **Documentos:** ficam no bucket privado `ti-fornecedores`, no caminho `{entidade}/{id}/{arquivo}`. Para abrir, o sistema gera um link temporário (2 minutos).

---

## 8. Instalação do zero

> Faça com a **conta Owner** da organização do Supabase do Compras. A conta `daniel.zerloti@...` está como **Developer** nessa organização (veja a [seção 15](#15-limites-do-plano-gratuito-do-supabase)) e não consegue mudar as configurações de autenticação.

### 8.1 Banco de dados
1. Supabase → projeto do Compras → **SQL Editor** → **New query**.
2. Cole o conteúdo inteiro de `supabase/instalar.sql` e clique em **Run**.
3. Vai aparecer o aviso **"Potential issues detected"**. Clique em **Run without RLS**:
   - *"destructive operations"*: o script retira permissões e define uma função que apaga autenticadores quando o administrador pede. Ele **não apaga nem altera nada do Compras**.
   - *"tables without RLS"*: o script ativa o RLS em todas as tabelas num bloco no final, que o verificador não enxerga.
4. O resultado esperado é uma tabela com `gf_gerar_previsoes` = `0` (ainda não há contratos).
5. Confira com a consulta da [seção 17.1](#171-conferir-a-instalação).

> Rode o script **uma vez só**. Rodar de novo dá erro de "já existe".

O script faz:
- cria as tabelas `gf_*`, os gatilhos, as funções e as regras de acesso;
- dá as permissões para o app (obrigatórias em projetos novos do Supabase);
- cria o bucket `ti-fornecedores`;
- cria o agendamento `gf-rotina`;
- cadastra o administrador inicial.

### 8.2 Autenticação
Em **Authentication**:

| Onde | O que configurar |
|---|---|
| **Sign In / Providers → Multi-Factor** (ou **Multi-Factor**) | **TOTP (App Authenticator)** ativado. Normalmente já vem ligado |
| **URL Configuration → Site URL** | `https://compras.grupozerbini.com.br` |
| **URL Configuration → Redirect URLs** | `https://compras.grupozerbini.com.br` e `https://fornecedores.grupozerbini.com.br` |
| **Emails → SMTP Settings** | Veja a [seção 9](#9-configuração-do-e-mail-smtp) |
| **Emails → Templates** | Veja a [seção 9.3](#93-modelo-do-e-mail-com-o-código) |
| **Providers → Email → Password requirements** (opcional) | Mínimo 12 caracteres e exigir maiúsculas, minúsculas, números e símbolos. Vale também para senhas novas do Compras |

### 8.3 Edge Function de e-mails
Os alertas e o relatório saem pela função `enviar-emails`, a mesma do Compras. Se o Compras já está enviando e-mails, nada a fazer. Se não estiver:
1. **Edge Functions → Deploy a new function → Via Editor**: nome `enviar-emails`, cole o código da função do Compras e publique.
2. Nos detalhes da função, **desligue a verificação de JWT**.
3. Em **Edge Functions → Secrets**, cadastre os dados do SMTP (veja a [seção 9.2](#92-secrets-das-edge-functions-alertas-e-relatório)).

---

## 9. Configuração do e-mail (SMTP)

O e-mail do grupozerbini.com.br é um **Exchange hospedado**, e **não** o Microsoft 365. O servidor de saída é o mesmo que aparece no Outlook: `smtp.emailexchangeonline.com`. Não use `smtp.office365.com`: a caixa não existe lá, e a política antispam (SPF) do domínio só autoriza envios pelos servidores do provedor.

Sem SMTP próprio, o Supabase:
- só entrega e-mails para quem é membro da organização no Supabase (os outros usuários não recebem o código);
- envia no máximo 2 e-mails por hora;
- não deixa editar os modelos de e-mail.

### 9.1 SMTP do login (Authentication → Emails → SMTP Settings)

| Campo | Valor |
|---|---|
| Enable custom SMTP | ligado |
| Host | `smtp.emailexchangeonline.com` |
| Port | a mesma do Outlook (Arquivo → Configurações da Conta → Mais configurações → Avançado). Normalmente `587` |
| Username | e-mail completo da caixa que envia (ex.: `ti@grupozerbini.com.br`) |
| Password | senha dessa caixa |
| Sender email | o **mesmo** e-mail do Username |
| Sender name | `TI Grupo Zerbini` |
| Minimum interval between emails | 60 segundos (padrão) |

### 9.2 Secrets das Edge Functions (alertas e relatório)

| Secret | Valor |
|---|---|
| `SMTP_HOST` | `smtp.emailexchangeonline.com` |
| `SMTP_PORT` | `587` (ou a porta do Outlook) |
| `SMTP_USER` | e-mail completo da caixa |
| `SMTP_PASS` | senha da caixa |
| `SMTP_FROM` | `TI Grupo Zerbini <ti@grupozerbini.com.br>` |

> A senha da caixa fica só no Supabase. Nunca a coloque no código, no GitHub ou em conversas.

### 9.3 Modelo do e-mail com o código

O sistema usa **código de 6 dígitos**, não link. Em **Authentication → Emails → Templates**, edite **Magic link or OTP** e **Confirm signup** com:

- **Subject:** `Código de acesso · Sistemas de TI Zerbini`
- **Body (Source):**

```html
<div style="background:#f3f4f8;padding:24px 12px;font-family:Segoe UI,Arial,sans-serif;color:#1f2233">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #e3e4ec">
    <div style="height:4px;background:#212f96;background-image:linear-gradient(90deg,#4be0db,#212f96,#f9518d)"></div>
    <div style="padding:22px 26px">
      <div style="font-size:12px;color:#6b7085;margin-bottom:6px">Sistemas de TI · Grupo Zerbini</div>
      <h2 style="margin:0 0 8px;font-size:19px;color:#16215e">Seu código para criar a senha</h2>
      <p style="margin:0 0 16px;font-size:14px;color:#3b4255">Digite este código na tela de primeiro acesso. Ele vale por pouco tempo.</p>
      <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#212f96;background:#f7f8fe;border-radius:8px;padding:14px 0;text-align:center">{{ .Token }}</div>
      <p style="margin:16px 0 0;font-size:13px;color:#6b7085">Se não foi você, ignore este e-mail.</p>
    </div>
  </div>
</div>
```

O texto é neutro porque o mesmo e-mail serve para o Compras e para o Fornecedores.

---

## 10. Publicação e domínio

### 10.1 Repositório
1. Crie o repositório no GitHub, por exemplo `fornecedores-ti`.
2. Envie para a **raiz** do repositório os arquivos da pasta `www/`: `index.html`, `app.js` e `config.js`. Opcionalmente, envie também `README.md` e a pasta `supabase/`.
3. **Settings → Pages → Build and deployment:** Source **Deploy from a branch**, branch **main**, pasta **/ (root)**, e clique em **Save**.

### 10.2 Domínio próprio
1. **DNS (Registro.br):** crie o registro
   | Tipo | Nome | Valor |
   |---|---|---|
   | CNAME | `fornecedores` | `danielfernandeszerloti-ui.github.io` |
2. **GitHub → Settings → Pages → Custom domain:** `fornecedores.grupozerbini.com.br` → **Save**. O GitHub cria um arquivo `CNAME` na raiz. **Não apague esse arquivo.**
3. Espere aparecer **"DNS check successful"** e depois marque **Enforce HTTPS**. O certificado pode levar de minutos a algumas horas.
4. Recomendado: em **Settings da conta → Pages → Add a domain**, verifique `grupozerbini.com.br` (registro TXT). Isso impede que outra conta use subdomínios da empresa.

> **Não faça login antes de o HTTPS estar ativo.** Sem o cadeado, a senha trafega sem criptografia.

---

## 11. Primeiros passos depois de instalar

1. **Entrar como administrador:** faça o [primeiro acesso](#primeiro-acesso-passo-a-passo-para-o-usuário) com `daniel.zerloti@grupozerbini.com.br`.
2. **Ajustar as configurações** (Configurações → Listas e parâmetros):
   - empresas do grupo;
   - centros de custo e categorias;
   - e-mails extras do relatório mensal;
   - feriados do ano;
   - endereço do sistema: `https://fornecedores.grupozerbini.com.br`.
3. **Montar a equipe:** em Configurações → Equipe, inclua cada pessoa com o papel certo. Cada uma faz o próprio primeiro acesso.
4. **Fornecedores:** importe a planilha (Fornecedores → Importar planilha) ou cadastre um a um.
   - Colunas reconhecidas: razão social, nome fantasia, CNPJ, categoria, responsável, site, crítico (sim/não), observações, contato, cargo, e-mail e telefone.
   - Aceita CSV separado por `;`, `,` ou tabulação, com cabeçalho.
5. **Contratos:** cadastre os contratos vigentes. As faturas previstas do mês são criadas na hora.
6. **Licenças e serviços:** cadastre as licenças e os serviços críticos.
7. **Orçamento:** em Orçamento, lance as linhas do ano.
8. **Teste a rotina:** em Alertas, clique em **Verificar agora** e confira se os alertas e e-mails chegam.

---

## 12. Rotina de uso

| Quando | Quem | O quê |
|---|---|---|
| Ao receber boleto ou NF | Financeiro ou Gestor | Faturas → **Lançar** a prevista (ou "Lançar fatura") e anexar boleto e NF |
| Diariamente | Gestor de TI | Faturas → filtro "Recebidas · a aprovar" → conferir e **Aprovar** |
| Ao pagar | Financeiro | **Registrar pagamento**, com a data real |
| Ao chegar um alerta | Responsável | Abrir pelo e-mail ou pela tela de Alertas e agir: cobrar o fornecedor, renegociar, cancelar ou renovar |
| Ao reajustar ou renegociar | Gestor de TI | Contrato → **Registrar** (reajuste ou renegociação) |
| Mensal | Gestor de TI | Licenças → **Atualizar uso** de cada produto |
| Ao ter um problema com fornecedor | Gestor de TI | Incidentes → registrar, com protocolo, duração e SLA |
| Semestral | Gestor de TI | Avaliar os fornecedores principais |
| 1º dia útil | Automático | Relatório gerencial para a diretoria |

---

## 13. Administração do dia a dia

| Tarefa | Onde |
|---|---|
| Liberar acesso para alguém | Configurações → Equipe → Adicionar pessoa |
| Bloquear um ex-colaborador | Configurações → Equipe → Editar → desmarcar "Acesso liberado" (fica o histórico) |
| Celular perdido ou trocado | Configurações → Equipe → **Zerar autenticador** |
| Pessoa esqueceu a senha | Ela mesma usa "Primeiro acesso ou esqueci a senha" |
| Rodar as verificações agora | Alertas → **Verificar agora** |
| Ver quem alterou algo | Auditoria, ou o histórico dentro da ficha |
| Reenviar o relatório mensal | Relatórios → **Gerar e enviar por e-mail** |

**Backup:** o plano gratuito do Supabase **não faz backup**. Exporte os dados periodicamente, no mínimo uma vez por mês:
- Relatórios → **Exportar CSV**, para as faturas;
- ou, pelo computador, `pg_dump` do banco, usando a connection string em Project Settings → Database.

---

## 14. Como atualizar o sistema

1. Substitua os arquivos alterados no repositório (Add file → Upload files, ou edite pelo GitHub). O Pages publica em 1 ou 2 minutos.
2. Mantenha o arquivo `CNAME` na raiz.
3. Quando houver mudança no banco, a versão nova traz um SQL próprio de atualização. **Não rode o `instalar.sql` de novo.**
4. Peça aos usuários um **Ctrl + F5** se a tela antiga continuar aparecendo. O `index.html` carrega o `app.js` com a versão no endereço (`app.js?v=1.3.0`), o que força a atualização.

---

## 15. Limites do plano gratuito do Supabase

- **2 projetos ativos por pessoa**, contados em **todas** as organizações onde a pessoa é **Owner ou Administrator**. Projetos pausados não contam.
- **Pausa por inatividade:** um projeto com pouca atividade por 7 dias é pausado. Para voltar: painel → projeto → **Resume project**.
- **Espaço:** 500 MB de banco e 1 GB de arquivos por projeto, divididos entre o Compras e o Fornecedores. Uma NF ou boleto tem uns 200 KB, então cabem alguns milhares.
- **Sem backups automáticos.**

### Situação atual (dezembro de 2026)
- `daniel.zerloti@grupozerbini.com.br` já tem 2 projetos contados em outras organizações (Formulário de Reenvios, gestao-ativos-ti e Métricas Marketplace).
- Para reativar o projeto do Compras, o papel dele na organização do Compras foi mudado para **Developer**. Assim, esse projeto conta só para a conta Owner daquela organização.
- **Consequência:** configurações de Authentication (SMTP, modelos, URLs) e da organização precisam ser feitas **entrando com a conta Owner**.
- **Não volte** o papel de `daniel.zerloti@...` para Owner ou Admin nessa organização. Se fizer isso, o limite estoura e o projeto pode ser pausado.
- **Se assinar o Pro** (a partir de US$ 25/mês por organização, com um projeto Micro incluído), os projetos dessa organização não pausam mais e passam a ter backup diário.

---

## 16. Problemas comuns e soluções

| Sintoma | Causa | Solução |
|---|---|---|
| E-mail de primeiro acesso chega com **link** que abre `localhost` | Modelo padrão do Supabase e Site URL não configurados | Configurar o SMTP, o modelo com `{{ .Token }}` e o Site URL ([seções 8.2](#82-autenticação) e [9](#9-configuração-do-e-mail-smtp)) |
| Não consigo editar os modelos de e-mail ("Set up custom SMTP to edit templates") | Regra do Supabase para projetos gratuitos novos | Configurar o SMTP primeiro |
| Botão do SMTP bloqueado | O usuário logado é Developer na organização | Entrar com a conta **Owner** |
| Tela mostra `{}` ou "O envio demorou" ao pedir o código | O servidor de e-mail demorou a responder e a conexão do navegador caiu antes. O e-mail costuma chegar mesmo assim | Ver o e-mail (e o lixo eletrônico) e digitar o código. Conferir o SMTP (host certo: `smtp.emailexchangeonline.com`) |
| Código do e-mail não chega para outras pessoas | SMTP próprio não configurado (o padrão só envia para membros da organização no Supabase) | Configurar o SMTP |
| "Aguarde um minuto antes de pedir outro código" | Intervalo mínimo de 60 segundos entre e-mails | Esperar e usar o código mais recente |
| "Código incorreto ou vencido" no autenticador | Relógio do celular errado ou código já trocado | Ajustar o horário do celular para automático e usar o código novo |
| "Sem acesso a este sistema" | A pessoa não está na equipe ou está bloqueada | Administrador inclui ou libera em Configurações → Equipe |
| Pede o código do autenticador de novo | Passaram 7 dias desde a última confirmação | Digitar o código. É esperado |
| Tela carrega mas não mostra dados ("Você não tem permissão") | Faltam as permissões do app no banco (projetos novos do Supabase exigem) | Conferir com a [seção 17.1](#171-conferir-a-instalação). Se der 0, rodar o bloco "acesso pelo app (Data API)" do `instalar.sql` |
| GitHub: "DNS check unsuccessful" ou "not eligible for HTTPS" | O GitHub ainda não viu o DNS novo, ou o domínio continua preso a outro repositório | Remover o domínio do repositório antigo, depois Remove e Save no novo, e aguardar |
| Projeto pausado ("Unable to resume project") | Limite de 2 projetos por Owner/Admin | Ver a [seção 15](#15-limites-do-plano-gratuito-do-supabase) |
| Alertas não chegam por e-mail | Secrets das Edge Functions ausentes ou errados, ou pessoa sem "Recebe alertas" | Conferir a [seção 9.2](#92-secrets-das-edge-functions-alertas-e-relatório) e a [consulta 17.4](#174-e-mails-com-erro) |
| Fatura marcada "acima do contratado" por centavos | Tolerância muito baixa | Ajustar a tolerância em Configurações |

---

## 17. Consultas úteis (SQL)

Rode no **SQL Editor** do Supabase.

### 17.1 Conferir a instalação
```sql
select
  (select count(*) from information_schema.role_table_grants
    where grantee = 'authenticated' and table_name like 'gf\_%') as permissoes_app,   -- esperado: 56
  (select schedule from cron.job where jobname = 'gf-rotina')    as agendamento,      -- esperado: 0 10 * * *
  (select count(*) from gf_membros where papel = 'admin' and ativo) as admins;        -- esperado: 1 ou mais
```

### 17.2 Últimas execuções da rotina diária
```sql
select start_time, status, return_message
from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'gf-rotina')
order by start_time desc limit 10;
```

### 17.3 Rodar a rotina manualmente
```sql
select gf_rotina();
```

### 17.4 E-mails com erro
```sql
select id, criado_em, assunto, destinatarios, status, erro
from fc_emails where tipo = 'gf_ti' order by id desc limit 20;
```

### 17.5 Alterar o endereço usado nos links dos e-mails
```sql
update gf_config set valor = '"https://fornecedores.grupozerbini.com.br"' where chave = 'site_url';
```

### 17.6 Incluir um administrador direto pelo banco
```sql
insert into gf_membros (email, nome, papel)
values ('nome@grupozerbini.com.br', 'Nome Sobrenome', 'admin')
on conflict (email) do update set papel = 'admin', ativo = true;
```

---

## 18. Estrutura do banco

| Tabela | Conteúdo |
|---|---|
| `gf_membros` | Equipe com acesso: e-mail, nome, papel, ativo e se recebe e-mail |
| `gf_config` | Listas e parâmetros (empresas, centros de custo, categorias, tolerância, feriados…) |
| `gf_fornecedores` | Fornecedores, com contatos em JSON |
| `gf_avaliacoes` | Notas de qualidade, prazo, suporte e custo |
| `gf_contratos` | Contratos |
| `gf_alteracoes_valor` | Reajustes, renegociações e aditivos |
| `gf_faturas` | Faturas (previstas e lançadas), com divergência, duplicidade e aprovação |
| `gf_licencas` | Licenças contratadas e em uso |
| `gf_servicos` | Serviços, criticidade e disponibilidade |
| `gf_orcamento` | Orçamento por ano, mês, empresa, centro de custo e categoria |
| `gf_incidentes` | Incidentes com fornecedores |
| `gf_anexos` | Registro dos documentos guardados no bucket |
| `gf_alertas` | Alertas das automações (únicos por chave) |
| `gf_relatorios` | Relatórios gerenciais mensais gerados |
| `gf_auditoria` | Histórico de alterações (antes e depois) |

**Principais funções:**

| Função | O que faz |
|---|---|
| `gf_email()` / `gf_mfa_ok()` | Identificam a pessoa só com o autenticador confirmado nos últimos 7 dias |
| `gf_papel()` / `gf_pode(ação)` | Usadas pelas regras de acesso (RLS) |
| `gf_gerar_previsoes(mês)` | Cria as faturas previstas |
| `gf_rotina()` | Rotina diária: previsões, alertas e relatório |
| `gf_relatorio_mensal(mês, enviar)` | Gera o relatório gerencial e, se pedido, envia |
| `gf_mfa_resetar(email)` | Zera o autenticador de uma pessoa (só administrador) |

**Gatilhos:**

| Gatilho | O que faz |
|---|---|
| `gf_auditar` | Registra todas as alterações na auditoria |
| `gf_fatura_antes` / `gf_fatura_depois` | Fluxo de aprovação e pagamento, duplicidade, divergência e alertas |
| `gf_alteracao_valor` | Atualiza o valor do contrato e das faturas previstas |
| `gf_membros_guarda` | Mantém pelo menos um administrador ativo |

---

## 19. Estrutura dos arquivos

```
fornecedores-ti/
├── index.html          # página, estilos (mesmo visual do Compras) e ícones
├── app.js              # todas as telas, login com autenticador e regras de tela
├── config.js           # endereço e chave publishable do Supabase, logotipo
├── CNAME               # criado pelo GitHub Pages (fornecedores.grupozerbini.com.br)
├── README.md           # este guia
└── supabase/
    ├── instalar.sql          # instalação do banco do zero (rodar uma vez)
    ├── atualizar-1.1.0.sql   # atualização de quem já tinha instalado a 1.0 (compras parceladas)
    └── atualizar-1.3.0.sql   # integração com o Solicitações de Compra (rodar depois do instalar.sql do Compras)
```

---

## 20. Histórico de versões

| Versão | Data | Mudanças |
|---|---|---|
| 1.3.1 | 23/12/2026 | Novo nome: **Zerbini Gestão TI** (tela de login, cabeçalho, título da aba, e-mails e Hub). Quem já tem o autenticador continua vendo "Fornecedores TI" no app, e funciona igual |
| 1.3.0 | 23/12/2026 | Integração com o Solicitações de Compra, no mesmo banco: aba **Compras** (pedir, acompanhar, anexar comprovante, cancelar), faturas aprovadas vão para a tela **Faturas de TI** do Compras, onde o Financeiro registra o pagamento; e-mails de aviso nos dois sentidos. Exige `supabase/atualizar-1.3.0.sql` (já aplicado no projeto) |
| 1.2.0 | 22/12/2026 | Novo visual, igual ao do Zerbini Helpdesk: fonte Poppins, cores, logotipo, cabeçalho com abas no topo, etiquetas e tela de login com a arte do Helpdesk. Nenhuma mudança no banco |
| 1.1.0 | 09/12/2026 | Compra parcelada: lança todas as parcelas de uma vez (um boleto por parcela), mostra "parcela X de Y" e as demais parcelas da compra. A regra de duplicidade passa a aceitar a mesma NF em parcelas diferentes. Exige rodar `supabase/atualizar-1.1.0.sql` |
| 1.0.2 | 09/12/2026 | Faturas abrem mostrando todos os meses (em aberto primeiro, pelo vencimento mais próximo; depois as pagas, das mais recentes). Botão "Ver todos os meses" para limpar o filtro de competência |
| 1.0.1 | 08/12/2026 | Mensagem clara quando o envio do código por e-mail falha ou demora. A tela de código abre mesmo se a resposta do servidor não chegar. Permissões explícitas do app no banco (exigência dos projetos novos do Supabase) |
| 1.0.0 | 07/12/2026 | Primeira versão: 10 módulos, login com senha forte e autenticador, automações diárias, relatório gerencial e auditoria |
