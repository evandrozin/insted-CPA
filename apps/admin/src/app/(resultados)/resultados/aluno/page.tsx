import { prisma } from '@insted/database';
import { ciclosDaVisao, exigirVisao } from '@/lib/escopo';
import { VisaoAluno } from '@/components/VisaoAluno';
import { SemResultado } from '@/components/SemResultado';

export const dynamic = 'force-dynamic';

/**
 * Devolutiva do aluno. O curso vem das matrículas ativas da própria pessoa; um
 * `?curso=` de fora dessa lista é ignorado. A CPA, que não é aluna, escolhe o
 * curso para ver como cada devolutiva fica.
 */
export default async function Aluno({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const escopo = await exigirVisao('aluno');
  const ciclos = await ciclosDaVisao(escopo, 'aluno');
  if (ciclos.length === 0) return <SemResultado />;

  const cursos = escopo.cpa
    ? await prisma.course.findMany({
        select: { id: true, nome: true },
        orderBy: { nome: 'asc' },
      })
    : (
        await prisma.course.findMany({
          where: { turmas: { some: { matriculas: { some: { studentId: escopo.eu.id, ativo: true } } } } },
          select: { id: true, nome: true },
          orderBy: { nome: 'asc' },
        })
      );

  if (cursos.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16 text-center">
        <p className="font-medium text-brand-navy">Não encontramos o seu curso.</p>
        <p className="mt-2 text-sm text-slate-500">
          Sua matrícula ativa não aparece no sistema. Procure a CPA para conferir.
        </p>
      </div>
    );
  }

  const sp = await searchParams;
  const curso = cursos.find((c) => c.id === sp.curso) ?? cursos[0];
  const ciclo = ciclos.find((c) => c.id === sp.ciclo) ?? ciclos[0];

  return (
    <VisaoAluno curso={curso} cursos={cursos} ciclo={ciclo} ciclos={ciclos} aoVivo={escopo.cpa} />
  );
}
