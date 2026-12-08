/**
 * Apresentação das tarefas complementares (ver `GeradorDeAlvos.complementar`).
 *
 * Só elas mostram o prazo com dia e HORA. As demais tarefas seguem com o texto
 * de sempre ("N dias restantes"): a CPA pediu o horário exato apenas onde há um
 * prazo curto, sem mexer no que os outros respondentes já veem.
 */
import { PREFIXO_COMPLEMENTO } from '@insted/avaliacao';

/** Horário da instituição. O servidor roda em UTC; o aluno lê o relógio dele. */
const FUSO = 'America/Cuiaba';

export const ehFormularioComplemento = (nomeDoFormulario: string): boolean =>
  nomeDoFormulario.startsWith(PREFIXO_COMPLEMENTO);

/** Até quando a tarefa aceita envio: o prazo do formulário, se houver, ou o do ciclo. */
export const prazoDaTarefa = (t: {
  periodForm: { fechaEm: Date | null };
  period: { fechaEm: Date };
}): Date => t.periodForm.fechaEm ?? t.period.fechaEm;

/** "04/12/2026 às 23:59". */
export function prazoComHora(d: Date): string {
  const texto = d.toLocaleString('pt-BR', {
    timeZone: FUSO,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return texto.replace(', ', ' às ');
}
