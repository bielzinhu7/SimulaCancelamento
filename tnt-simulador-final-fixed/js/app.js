// js/app.js
// Simulador de Cancelamento de Plano - TNT FIT

const formSimulador = document.querySelector('#formSimulador');
const resultadoContainer = document.querySelector('#resultado');
const resultadoDetalhes = document.querySelector('#resultadoDetalhes');
const resumoMensagem = document.querySelector('#resumoMensagem');

const MESES_PLANO_PADRAO = 12;
const MENSALIDADE_TNT_FIT = 119.90;

const formatarMoeda = (valor) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);

/**
 * Normaliza string yyyy-mm-dd para Date sem risco de fuso.
 */
function criarDataLocal(valor) {
  if (!valor) return null;
  // força meia-noite local
  return new Date(`${valor}T00:00:00`);
}

/**
 * Diferença em dias inteiros entre duas datas (A - B)
 */
function diferencaEmDias(dataA, dataB) {
  const msPorDia = 1000 * 60 * 60 * 24;
  const diffMs = dataA.getTime() - dataB.getTime();
  return Math.floor(diffMs / msPorDia);
}

/**
 * Calcula quantas mensalidades faltam até o fim do plano (12 meses)
 * a partir da data de cancelamento.
 */
function calcularMensalidadesRestantes(dataInicioStr, dataCancelamentoStr) {
  const inicio = criarDataLocal(dataInicioStr);
  const cancel = criarDataLocal(dataCancelamentoStr);

  if (!inicio || !cancel) return 0;

  const fimPlano = new Date(inicio);
  fimPlano.setMonth(fimPlano.getMonth() + MESES_PLANO_PADRAO);

  if (cancel >= fimPlano) {
    return 0;
  }

  let mesesRestantes =
    (fimPlano.getFullYear() - cancel.getFullYear()) * 12 +
    (fimPlano.getMonth() - cancel.getMonth());

  if (mesesRestantes < 0) mesesRestantes = 0;
  return mesesRestantes;
}

/**
 * Regra de próxima mensalidade:
 * 1) Se cancelar em até 7 dias após o início do plano -> NÃO será cobrada (direito de arrependimento).
 * 2) Senão:
 *    - Se cancelar até 3 dias após o último vencimento -> NÃO será cobrada.
 *    - Caso contrário -> SERÁ cobrada.
 */
function avaliarProximaMensalidade(dataVencimentoStr, dataCancelamentoStr, dataInicioStr) {
  const ultimoVenc = criarDataLocal(dataVencimentoStr);
  const cancel = criarDataLocal(dataCancelamentoStr);
  const inicioPlano = criarDataLocal(dataInicioStr);

  if (!ultimoVenc || !cancel) {
    return {
      seraCobrada: null,
      motivo: 'Datas inválidas para avaliar a próxima mensalidade.',
    };
  }

  // 1) Regra de arrependimento: até 7 dias após o início do plano
  if (inicioPlano) {
    const diasDesdeInicio = diferencaEmDias(cancel, inicioPlano); // cancel - início

    if (diasDesdeInicio >= 0 && diasDesdeInicio <= 7) {
      return {
        seraCobrada: false,
        motivo:
          'Cancelamento realizado em até 7 dias após o início do plano (direito de arrependimento). A próxima mensalidade não será cobrada.',
      };
    }
  }

  // 2) Regra dos 3 dias após o último vencimento
  const dias = diferencaEmDias(cancel, ultimoVenc);

  if (dias >= 0 && dias <= 3) {
    return {
      seraCobrada: false,
      motivo:
        'Cancelamento realizado em até 3 dias após o último vencimento. Pela regra, a próxima mensalidade não será cobrada.',
    };
  }

  if (dias < 0) {
    return {
      seraCobrada: true,
      motivo:
        'Data de cancelamento é anterior ao último vencimento. A próxima mensalidade permanece programada para cobrança.',
    };
  }

  return {
    seraCobrada: true,
    motivo:
      'Cancelamento realizado fora da janela de 3 dias após o último vencimento. Pela regra, a próxima mensalidade será cobrada.',
  };
}

/**
 * Regra específica do plano TNT Fit:
 * multa = 10% do valor total das mensalidades restantes.
 * NOVO: se a próxima mensalidade SERÁ cobrada, desconta 1 mês da multa.
 */
function calcularMultaTntFit(dataInicioStr, dataCancelamentoStr, proximaMensalidadeSeraCobrada) {
  let mesesRestantes = calcularMensalidadesRestantes(dataInicioStr, dataCancelamentoStr);

  // se a próxima mensalidade será cobrada, desconta 1 mês da multa
  if (proximaMensalidadeSeraCobrada === true && mesesRestantes > 0) {
    mesesRestantes = mesesRestantes - 1;
  }

  const valorTotalRestante = mesesRestantes * MENSALIDADE_TNT_FIT;
  const multa = valorTotalRestante * 0.10;

  if (mesesRestantes <= 0 || valorTotalRestante <= 0) {
    return {
      temMulta: false,
      mesesRestantes,
      valorTotalRestante: 0,
      multa: 0,
      motivo:
        'O plano já completou (ou está completando) os 12 meses de fidelidade após o ajuste. Não há multa de cancelamento.',
    };
  }

  let motivoBase =
    `Plano TNT Fit com fidelidade de 12 meses. Após o ajuste, restam ${mesesRestantes} mensalidade(s). ` +
    `A multa é de 10% do valor total das mensalidades restantes.`;

  if (proximaMensalidadeSeraCobrada === true) {
    motivoBase =
      'Como a próxima mensalidade será cobrada, 1 mês foi descontado do cálculo da multa. ' +
      motivoBase;
  }

  return {
    temMulta: multa > 0,
    mesesRestantes,
    valorTotalRestante,
    multa,
    motivo: motivoBase,
  };
}

function limparResultado() {
  resultadoDetalhes.innerHTML = '';
}

function exibirResultado({ resumoProxima, resumoMulta }) {
  limparResultado();

  const itens = [];

  // Próxima mensalidade
  if (resumoProxima.seraCobrada === true) {
    itens.push('Próxima mensalidade: SERÁ cobrada.');
  } else if (resumoProxima.seraCobrada === false) {
    itens.push('Próxima mensalidade: NÃO será cobrada.');
  } else {
    itens.push('Não foi possível determinar a cobrança da próxima mensalidade.');
  }

  itens.push(`Motivo: ${resumoProxima.motivo}`);

  // Multa (apenas se houver contexto)
  if (resumoMulta) {
    if (resumoMulta.temMulta) {
      itens.push(
        `Mensalidades consideradas para multa até o fim do plano: ${resumoMulta.mesesRestantes}`
      );
      itens.push(
        `Valor total das mensalidades consideradas: ${formatarMoeda(
          resumoMulta.valorTotalRestante
        )}`
      );
      itens.push(
        `Multa de cancelamento (10% do total considerado): ${formatarMoeda(
          resumoMulta.multa
        )}`
      );
      itens.push(`Motivo da multa: ${resumoMulta.motivo}`);
    } else {
      itens.push('Multa de cancelamento: NÃO há multa.');
      itens.push(`Motivo: ${resumoMulta.motivo}`);
    }
  }

  itens.forEach((texto) => {
    const li = document.createElement('li');
    li.textContent = texto;
    resultadoDetalhes.appendChild(li);
  });

  resumoMensagem.textContent = 'Simulação concluída com base nas regras de cancelamento.';
  resultadoContainer.classList.add('card-resultado--ativo');
}

formSimulador.addEventListener('submit', (event) => {
  event.preventDefault();

  const plano = document.querySelector('#plano').value;
  const dataInicio = document.querySelector('#dataInicio').value;
  const dataVencimento = document.querySelector('#dataVencimento').value;
  const dataCancelamento = document.querySelector('#dataCancelamento').value;

  if (!plano || !dataInicio || !dataVencimento || !dataCancelamento) {
    alert('Preencha todos os campos para simular o cancelamento.');
    return;
  }

  // AGORA PASSANDO A DATA DE INÍCIO TAMBÉM
  const resumoProxima = avaliarProximaMensalidade(
    dataVencimento,
    dataCancelamento,
    dataInicio
  );

  let resumoMulta = null;

  if (plano === 'tnt-fit') {
    resumoMulta = calcularMultaTntFit(
      dataInicio,
      dataCancelamento,
      resumoProxima.seraCobrada
    );
  }

  exibirResultado({ resumoProxima, resumoMulta });
});

console.log('Simulador TNT Fit carregado.');
