/**
 * Boletim fixo: números de diretoria e alunos, fotografados uma vez.
 *
 * Diretoria e alunos são os públicos largos. A média que a diretoria leu na
 * segunda-feira não pode mudar na terça porque a CPA corrigiu um cadastro, e a
 * devolutiva que o aluno viu não pode divergir da que o colega vê horas depois.
 *
 * Como funciona: a primeira leitura depois da liberação calcula, grava e devolve;
 * as seguintes devolvem o que foi gravado. Liberar, reagendar ou recolher descarta
 * a fotografia (ver `definirLiberacao`), e a próxima abertura tira outra. Num
 * agendamento, a fotografia é tirada na primeira leitura depois do horário.
 *
 * A CPA (ADMIN/GESTOR) vê sempre ao vivo, sem gravar nada: é a prévia de conferência.
 *
 * Coordenação e professor ficam ao vivo de propósito: recebem comentários, e um
 * comentário aprovado depois da liberação deve aparecer.
 */
import { Prisma, prisma } from '@insted/database';

export type VisaoFixa = 'diretoria' | 'aluno';

export type Boletim<T> = {
  dados: T;
  /** Quando os números foram fechados. Nulo na prévia ao vivo da CPA. */
  geradoEm: Date | null;
};

export async function boletim<T>(
  { periodId, visao, chave = '', aoVivo }: {
    periodId: string;
    visao: VisaoFixa;
    chave?: string;
    aoVivo: boolean;
  },
  calcular: () => Promise<T>,
): Promise<Boletim<T>> {
  if (aoVivo) return { dados: await calcular(), geradoEm: null };

  const onde = { periodId_visao_chave: { periodId, visao, chave } };
  const existente = await prisma.resultadoCongelado.findUnique({ where: onde });
  if (existente) return { dados: existente.dados as T, geradoEm: existente.geradoEm };

  const dados = await calcular();
  try {
    const criado = await prisma.resultadoCongelado.create({
      data: { periodId, visao, chave, dados: dados as Prisma.InputJsonValue },
    });
    return { dados, geradoEm: criado.geradoEm };
  } catch (e) {
    // Duas leituras ao mesmo tempo: a outra gravou primeiro, e vale a dela.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const outra = await prisma.resultadoCongelado.findUnique({ where: onde });
      if (outra) return { dados: outra.dados as T, geradoEm: outra.geradoEm };
    }
    throw e;
  }
}

export const dataDoBoletim = (d: Date) =>
  new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Cuiaba',
  }).format(d);
