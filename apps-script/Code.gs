/**
 * Code.gs
 * Dashboard do funil de adesão do Cartão Aurora à carteira digital.
 * Web app em Google Apps Script: o servidor entrega a página (Index.html) e os dados.
 *
 * Todos os nomes (banco, cartão, projeto, tabelas) e todos os números são FICTÍCIOS.
 *
 * Como publicar:
 *   1. Crie um projeto em script.google.com e copie Code.gs, Dados.gs, Index.html e appsscript.json.
 *   2. Implantar > Nova implantação > Aplicativo da Web.
 *   3. Abra o link gerado.
 */

var CONFIG = {
  titulo: 'Funil da carteira digital · Cartão Aurora',
  // Fonte dos dados: 'ficticio' (gerado em Dados.gs), 'planilha' ou 'bigquery'
  fonte: 'ficticio',
  idPlanilha: '',                  // usado quando fonte = 'planilha'
  projetoBigQuery: 'meu-projeto',  // usado quando fonte = 'bigquery' (nome de exemplo)
  // Alerta de queda: webhook de um espaço do Google Chat (deixe vazio para não enviar)
  webhookChat: '',
  quedaMinimaAlerta: 0.15          // alerta se os cartões adicionados caírem 15% ou mais
};

function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle(CONFIG.titulo)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Chamado pela página com google.script.run.obterDados() */
function obterDados() {
  var cache = CacheService.getScriptCache();
  var guardado = cache.get('dados_funil');
  if (guardado) return guardado;

  var dados;
  if (CONFIG.fonte === 'planilha') dados = lerPlanilha_();
  else if (CONFIG.fonte === 'bigquery') dados = consultarBigQuery_();
  else dados = gerarDadosFicticios();

  var texto = JSON.stringify(dados);
  if (texto.length < 100000) cache.put('dados_funil', texto, 3600); // o cache aceita até 100 KB por chave
  return texto;
}

/* ------------------------------------------------------------ fontes de dados */

/**
 * Exemplo de como a consulta ficaria em produção, lendo eventos do app (GA4 exportado
 * para o BigQuery) e a base transacional de tokens. Os nomes de projeto, dataset e
 * tabelas são de exemplo. Requer o serviço avançado "BigQuery" ativado.
 */
function consultarBigQuery_() {
  var sql = [
    'WITH app AS (',
    '  SELECT DATE(TIMESTAMP_MICROS(event_timestamp), "America/Sao_Paulo") AS d,',
    '         canal_origem AS canal, perfil_cliente AS perfil,',
    '         COUNT(DISTINCT IF(event_name = "acessou_area_cartao", user_pseudo_id, NULL)) AS acessos,',
    '         COUNT(DISTINCT IF(event_name = "viu_oferta_carteira", user_pseudo_id, NULL)) AS viu,',
    '         COUNT(DISTINCT IF(event_name = "clicou_adicionar_carteira", user_pseudo_id, NULL)) AS clicou,',
    '         COUNT(DISTINCT IF(event_name = "iniciou_adesao", user_pseudo_id, NULL)) AS iniciou',
    '  FROM `meu-projeto.analytics.eventos_app`',
    '  WHERE _TABLE_SUFFIX >= FORMAT_DATE("%Y%m%d", DATE_SUB(CURRENT_DATE(), INTERVAL 365 DAY))',
    '  GROUP BY 1, 2, 3',
    '), tokens AS (',
    '  -- Sucesso é sempre o token aprovado na base transacional, não uma tela do app',
    '  SELECT DATE(data_solicitacao) AS d, canal_origem AS canal, perfil_cliente AS perfil,',
    '         COUNT(*) AS solicitou,',
    '         COUNTIF(status = "APROVADO") AS aprovado,',
    '         COUNTIF(primeira_compra_30d) AS compra',
    '  FROM `meu-projeto.cartoes.tokens_carteira`',
    '  WHERE data_solicitacao >= DATE_SUB(CURRENT_DATE(), INTERVAL 365 DAY)',
    '  GROUP BY 1, 2, 3',
    ')',
    'SELECT * FROM app LEFT JOIN tokens USING (d, canal, perfil) ORDER BY d'
  ].join('\n');

  var resposta = BigQuery.Jobs.query({ query: sql, useLegacySql: false }, CONFIG.projetoBigQuery);
  // ... converter resposta.rows para o mesmo formato de gerarDadosFicticios()
  throw new Error('Exemplo ilustrativo: ajuste a conversão para as suas tabelas.');
}

function lerPlanilha_() {
  var aba = SpreadsheetApp.openById(CONFIG.idPlanilha).getSheetByName('funil');
  var valores = aba.getDataRange().getValues();
  var cab = valores.shift();
  var base = gerarDadosFicticios(); // reaproveita a lista de etapas e motivos
  base.linhas = valores.map(function (v) {
    var o = {};
    cab.forEach(function (c, i) { o[c] = v[i]; });
    o.d = Utilities.formatDate(new Date(o.d), 'America/Sao_Paulo', 'yyyy-MM-dd');
    o.recusas = String(o.recusas).split('|').map(Number);
    o.maturado = o.maturado === true || o.maturado === 'TRUE';
    return o;
  });
  return base;
}

/** Cria uma planilha de exemplo com os dados fictícios (rode uma vez pelo editor). */
function criarPlanilhaExemplo() {
  var dados = gerarDadosFicticios();
  var cab = ['d', 'canal', 'perfil', 'acessos', 'viu', 'clicou', 'iniciou', 'solicitou', 'aprovado', 'compra', 'maturado', 'recusas'];
  var linhas = dados.linhas.map(function (l) {
    return cab.map(function (c) { return c === 'recusas' ? l.recusas.join('|') : l[c]; });
  });
  var planilha = SpreadsheetApp.create('Funil carteira digital (dados fictícios)');
  var aba = planilha.getSheets()[0].setName('funil');
  aba.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
  aba.getRange(2, 1, linhas.length, cab.length).setValues(linhas);
  Logger.log('Planilha criada: ' + planilha.getUrl());
}

/* ------------------------------------------------------------ alerta de queda */

/**
 * Compara os cartões adicionados de ontem com o mesmo dia da semana anterior e
 * avisa no Google Chat se a queda passar do limite. Agende com criarGatilhoDiario().
 */
function verificarQuedaEEnviarAlerta() {
  if (!CONFIG.webhookChat) return;
  var dados = JSON.parse(obterDados());
  var porDia = {};
  dados.linhas.forEach(function (l) { porDia[l.d] = (porDia[l.d] || 0) + l.aprovado; });
  var dias = Object.keys(porDia).sort();
  var ontem = dias[dias.length - 1];
  var semanaPassada = dias[dias.length - 8];
  var variacao = porDia[ontem] / porDia[semanaPassada] - 1;
  if (variacao > -CONFIG.quedaMinimaAlerta) return;

  var texto = '⚠️ *Carteira digital:* ' + porDia[ontem].toLocaleString('pt-BR') +
    ' cartões adicionados em ' + ontem + ', ' + Math.round(variacao * 100) +
    '% contra o mesmo dia da semana anterior. Vale olhar as recusas técnicas no dashboard.';
  UrlFetchApp.fetch(CONFIG.webhookChat, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ text: texto })
  });
}

function criarGatilhoDiario() {
  ScriptApp.newTrigger('verificarQuedaEEnviarAlerta').timeBased().everyDays(1).atHour(8).create();
}
