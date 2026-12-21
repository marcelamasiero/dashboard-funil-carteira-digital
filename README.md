# Dashboard do funil de adesão à carteira digital (Google Apps Script)

> Projeto de portfólio. O banco, o **Cartão Aurora**, os canais e todos os números são **fictícios**, gerados pelo próprio código.

Web app em **Google Apps Script** que acompanha o funil de adesão de um cartão de crédito à carteira digital do celular: quantas pessoas veem a oferta, quantas clicam, quantas têm o token aprovado e quantas fazem a primeira compra por aproximação.

É o formato que uso no dia a dia para dashboards de produto: uma página HTML servida pelo Apps Script, lendo os dados do BigQuery (aqui, de um gerador de dados fictícios), com alerta automático no Google Chat.

**[Ver a demonstração](https://marcelamasiero.github.io/dashboard-funil-carteira-digital/demo/)**: a mesma página, rodando no navegador com os dados fictícios.

## O que o dashboard mostra

| Bloco | Para que serve |
|---|---|
| **Indicadores** | Cartões adicionados, conversão total, aprovação do token e ativação em 30 dias, sempre dizendo contra o quê a variação foi calculada |
| **Funil do período** | As 7 etapas, a conversão de cada uma e a etapa com a maior perda destacada |
| **Destaques** | Frases geradas automaticamente: maior perda, variação, melhor e pior canal, picos de recusa técnica e efeito da nova tela de adesão |
| **Evolução** | Cartões adicionados e conversão total ao longo do tempo, com os acontecimentos marcados (campanha, nova tela, instabilidade) |
| **Conversão por canal e por perfil** | Mapa de calor com a conversão de cada etapa, para ver onde cada canal perde gente |
| **Recusas do token** | Motivos agrupados em validação do cliente, validação do cartão e erros técnicos, e a taxa de recusa técnica com alerta de pico |

Abas **diária** (30 dias), **semanal** (12 semanas) e **mensal** (12 meses), com filtros de canal e de perfil do cliente. Funciona em modo claro e escuro, e cada gráfico tem a opção "Ver em tabela".

## As etapas do funil

| # | Etapa | Origem |
|---|---|---|
| 1 | Acessou a área do cartão | eventos do app |
| 2 | Viu a oferta da carteira | eventos do app |
| 3 | Clicou em Adicionar à carteira | eventos do app |
| 4 | Iniciou a adesão | eventos do app |
| 5 | Token solicitado | base transacional |
| 6 | **Cartão adicionado (token aprovado)** | base transacional |
| 7 | 1ª compra por aproximação em até 30 dias | base transacional |

## Decisões de análise

- **Sucesso é o token aprovado na base transacional**, nunca uma tela de "tudo certo" no app. A tela pode não carregar, e o cliente pode fechar o app antes dela.
- **Toda variação diz contra o quê foi calculada**: no diário, o mesmo dia da semana anterior (para não comparar segunda com domingo); no semanal e no mensal, o período anterior.
- **A ativação só é calculada para safras com 30 dias completos**. Os dias mais recentes ainda não tiveram tempo de fazer a primeira compra, e incluí-los faria a ativação parecer cair.
- **As recusas são agrupadas pelo que dá para fazer com elas**: problema do cadastro do cliente, situação do cartão ou instabilidade técnica. Um salto nas recusas técnicas vira alerta, porque costuma ser falha de sistema, e não comportamento do cliente.
- **As semanas são blocos de 7 dias terminando no último dia com dados**, para nunca comparar uma semana incompleta.

## Como publicar no Google Apps Script

1. Crie um projeto em [script.google.com](https://script.google.com).
2. Copie os arquivos da pasta `apps-script/`: `Code.gs`, `Dados.gs`, `Index.html` e `appsscript.json` (este último aparece em Configurações do projeto > Mostrar o arquivo de manifesto).
3. Clique em **Implantar > Nova implantação > Aplicativo da Web** e abra o link.

Opcional:

- `criarPlanilhaExemplo()` grava os dados fictícios numa planilha Google. Com `CONFIG.fonte = 'planilha'`, o dashboard passa a ler dela.
- `consultarBigQuery_()` mostra como seria a consulta em produção (eventos do app exportados para o BigQuery + base de tokens), com nomes de tabela de exemplo.
- Com `CONFIG.webhookChat` preenchido e `criarGatilhoDiario()` rodado uma vez, o script avisa no Google Chat quando os cartões adicionados caem 15% ou mais contra o mesmo dia da semana anterior.

## Estrutura

```
├── apps-script/
│   ├── Code.gs            # servidor: entrega a página, lê os dados, alerta no Google Chat
│   ├── Dados.gs           # gerador dos dados fictícios (JavaScript puro)
│   ├── Index.html         # a página: CSS, gráficos em SVG e toda a lógica de agregação
│   └── appsscript.json    # manifesto do projeto
├── demo/index.html        # a mesma página com os dados embutidos, para abrir no navegador
└── scripts/montar_demo.py # gera a demo a partir dos arquivos do Apps Script
```

Os gráficos são desenhados em SVG, sem bibliotecas externas, para a página carregar rápido dentro do Apps Script.

---
Feito por [Marcela Masiero](https://github.com/marcelamasiero) · [LinkedIn](https://www.linkedin.com/in/marcelacmasiero)
