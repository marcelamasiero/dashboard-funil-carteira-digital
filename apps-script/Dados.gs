/**
 * Dados.gs
 * Gera os dados FICTÍCIOS do dashboard: 365 dias de funil de adesão do
 * "Cartão Aurora" (cartão inventado de um banco inventado) à carteira digital.
 *
 * O arquivo é JavaScript puro, sem serviços do Apps Script, para rodar tanto no
 * servidor do Apps Script quanto no navegador (versão de demonstração).
 *
 * Cada linha é um dia x canal x perfil, com a contagem de cada etapa do funil e
 * as recusas de token por motivo. Em produção, essas linhas viriam de uma
 * consulta ao BigQuery (veja Code.gs).
 */

var FUNIL_CONFIG = {
  dataFinal: '2026-11-30',
  dias: 365,
  semente: 20261130,

  // Etapas 1 a 4 vêm dos eventos do app; 5 a 7, da base transacional.
  etapas: [
    { chave: 'acessos',   nome: 'Acessou a área do cartão',       origem: 'app' },
    { chave: 'viu',       nome: 'Viu a oferta da carteira',       origem: 'app' },
    { chave: 'clicou',    nome: 'Clicou em Adicionar à carteira', origem: 'app' },
    { chave: 'iniciou',   nome: 'Iniciou a adesão',               origem: 'app' },
    { chave: 'solicitou', nome: 'Token solicitado',               origem: 'transacional' },
    { chave: 'aprovado',  nome: 'Cartão adicionado',              origem: 'transacional' },
    { chave: 'compra',    nome: '1ª compra por aproximação',      origem: 'transacional' }
  ],

  // Acessos por dia e probabilidade de passar de uma etapa para a próxima
  canais: [
    { nome: 'Banner na home',           acessos: 17000, p: [0.92, 0.045, 0.62, 0.88, 0.86, 0.55] },
    { nome: 'Tela do cartão',           acessos: 9000,  p: [0.85, 0.110, 0.70, 0.90, 0.87, 0.60] },
    { nome: 'Push',                     acessos: 3800,  p: [0.95, 0.160, 0.66, 0.89, 0.86, 0.50] },
    { nome: 'E-mail',                   acessos: 2400,  p: [0.90, 0.070, 0.60, 0.87, 0.85, 0.45] },
    { nome: 'Desbloqueio de cartão novo', acessos: 1500, p: [0.97, 0.380, 0.78, 0.92, 0.84, 0.68] }
  ],

  perfis: ['Cartão novo (até 30 dias)', 'Cliente antigo'],

  // Motivos de recusa do token, agrupados como no acompanhamento do dia a dia
  motivos: [
    { nome: 'Dados cadastrais divergentes',       grupo: 'Validação do cliente', peso: 0.30 },
    { nome: 'Verificação de identidade não concluída', grupo: 'Validação do cliente', peso: 0.18 },
    { nome: 'Cartão bloqueado',                   grupo: 'Validação do cartão',  peso: 0.14 },
    { nome: 'Cartão vencido ou cancelado',        grupo: 'Validação do cartão',  peso: 0.08 },
    { nome: 'Limite de dispositivos atingido',    grupo: 'Validação do cartão',  peso: 0.07 },
    { nome: 'Tempo esgotado na comunicação',      grupo: 'Erros técnicos',       peso: 0.15 },
    { nome: 'Erro no emissor',                    grupo: 'Erros técnicos',       peso: 0.08 }
  ],

  // Acontecimentos simulados, para o dashboard ter o que mostrar
  eventos: {
    novaTelaAdesao: '2026-09-15',                 // nova tela: mais gente inicia a adesão
    campanhaPush: ['2026-06-01', '2026-06-14'],   // campanha de push: 3x acessos
    incidenteTecnico: ['2026-11-18', '2026-11-19'] // instabilidade: mais recusas técnicas
  }
};

function gerarDadosFicticios() {
  var cfg = FUNIL_CONFIG;
  var rnd = criarAleatorio_(cfg.semente);
  var fim = paraData_(cfg.dataFinal);
  var linhas = [];

  for (var i = cfg.dias - 1; i >= 0; i--) {
    var dia = new Date(fim.getTime() - i * 86400000);
    var d = paraTexto_(dia);
    var diaSemana = dia.getUTCDay();
    var fimDeSemana = diaSemana === 0 || diaSemana === 6;
    var meses = (cfg.dias - 1 - i) / 30.4;
    var tendencia = Math.pow(1.006, meses);
    var maturacao = Math.min(1, Math.max(0, i / 30)); // dias recentes ainda não tiveram 30 dias para a 1ª compra
    var novaTela = d >= cfg.eventos.novaTelaAdesao;
    var campanha = d >= cfg.eventos.campanhaPush[0] && d <= cfg.eventos.campanhaPush[1];
    var incidente = d >= cfg.eventos.incidenteTecnico[0] && d <= cfg.eventos.incidenteTecnico[1];

    for (var c = 0; c < cfg.canais.length; c++) {
      var canal = cfg.canais[c];
      var base = canal.acessos * tendencia * (fimDeSemana ? 0.8 : 1) * (1 + normal_(rnd) * 0.06);
      if (campanha && canal.nome === 'Push') base *= 3;

      for (var k = 0; k < cfg.perfis.length; k++) {
        var novo = k === 0;
        var parcela = canal.nome === 'Desbloqueio de cartão novo' ? (novo ? 1 : 0) : (novo ? 0.2 : 0.8);
        if (parcela === 0) continue;

        var p = canal.p.slice();
        if (novo) { p[1] *= 1.4; p[4] *= 0.95; p[5] *= 1.1; }
        if (novaTela) p[2] *= 1.12;

        var acessos = Math.round(base * parcela);
        var viu = binomial_(rnd, acessos, p[0]);
        var clicou = binomial_(rnd, viu, p[1]);
        var iniciou = binomial_(rnd, clicou, Math.min(p[2], 0.97));
        var solicitou = binomial_(rnd, iniciou, p[3]);
        var pAprov = p[4] * (incidente ? 0.72 : 1);
        var aprovado = binomial_(rnd, solicitou, pAprov);
        var compra = binomial_(rnd, aprovado, p[5] * Math.pow(maturacao, 0.7));

        // Recusas: divididas por motivo; no incidente, o excesso vai para erro técnico
        var recusas = solicitou - aprovado;
        var normais = incidente ? Math.round(solicitou * (1 - p[4])) : recusas;
        var r = distribuirRecusas_(rnd, normais, novo);
        if (incidente) {
          var extra = recusas - normais;
          var timeout = Math.round(extra * 0.75);
          r[5] += timeout;
          r[6] += extra - timeout;
        }

        linhas.push({
          d: d, canal: canal.nome, perfil: cfg.perfis[k],
          acessos: acessos, viu: viu, clicou: clicou, iniciou: iniciou,
          solicitou: solicitou, aprovado: aprovado, compra: compra,
          maturado: i >= 30,
          recusas: r
        });
      }
    }
  }

  return {
    geradoEm: cfg.dataFinal,
    etapas: cfg.etapas,
    motivos: cfg.motivos.map(function (m) { return { nome: m.nome, grupo: m.grupo }; }),
    linhas: linhas
  };
}

/* ------------------------------------------------------------ auxiliares */

function distribuirRecusas_(rnd, total, novo) {
  var pesos = FUNIL_CONFIG.motivos.map(function (m, i) {
    return i === 0 && novo ? m.peso * 1.5 : m.peso; // cartão novo erra mais o cadastro
  });
  var soma = pesos.reduce(function (a, b) { return a + b; }, 0);
  var r = [];
  var restante = total;
  for (var i = 0; i < pesos.length; i++) {
    var n = i === pesos.length - 1 ? restante : Math.min(restante, binomial_(rnd, total, pesos[i] / soma));
    r.push(n);
    restante -= n;
  }
  return r;
}

function criarAleatorio_(semente) {
  var a = semente >>> 0;
  return function () { // mulberry32
    a = (a + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal_(rnd) {
  var u = 1 - rnd(), v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function binomial_(rnd, n, p) {
  if (n <= 0 || p <= 0) return 0;
  if (p >= 1) return n;
  var media = n * p;
  var x = Math.round(media + normal_(rnd) * Math.sqrt(media * (1 - p)));
  return Math.max(0, Math.min(n, x));
}

function paraData_(texto) {
  var p = texto.split('-');
  return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
}

function paraTexto_(data) {
  return data.toISOString().slice(0, 10);
}
