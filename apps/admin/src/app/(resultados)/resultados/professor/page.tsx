import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@insted/database';
import { ciclosDaVisao, exigirVisao } from '@/lib/escopo';
import { VisaoProfessor } from '@/components/VisaoProfessor';
import { SemResultado } from '@/components/SemResultado';
import { eyebrow } from '@/components/ResultadoView';

export const dynamic = 'force-dynamic';

/**
 * Resultados de um professor. O professor só enxerga o PRÓPRIO: o identificador
 * vem da sessão, nunca da URL. A CPA, para conferir antes de liberar, escolhe
 * um professor com `?prof=`.
 */
export default async function MeusResultados({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const escopo = await exigirVisao('professor');
  const sp = await searchParams;

  const ciclos = await ciclosDaVisao(escopo, 'professor');
  if (ciclos.length === 0) return <SemResultado />;
  const ciclo = ciclos.find((c) => c.id === sp.ciclo) ?? ciclos[0];

  if (!escopo.cpa) {
    return (
      <VisaoProfessor
        professorId={escopo.eu.id}
        nomeProfessor={escopo.eu.nome}
        ciclo={ciclo}
        ciclos={ciclos}
        base="/resultados/professor"
      />
    );
  }

  // --- CPA: pré-visualização
  const escolhido = typeof sp.prof === 'string' ? sp.prof : '';
  if (!escolhido) {
    const professores = await prisma.user.findMany({
      where: { role: 'PROFESSOR', respostasRecebidas: { some: { periodId: ciclo.id } } },
      select: { id: true, nome: true },
      orderBy: { nome: 'asc' },
    });
    return (
      <div className="mx-auto max-w-3xl px-6 py-10 lg:px-8">
        <p className={eyebrow}>Pré-visualização da CPA</p>
        <h1 className="mt-2 font-brand text-2xl font-bold text-brand-navy">
          Escolha um professor para ver como ele enxerga
        </h1>
        <ul className="mt-6 grid gap-1 sm:grid-cols-2">
          {professores.map((p) => (
            <li key={p.id}>
              <Link
                href={`/resultados/professor?prof=${p.id}&ciclo=${ciclo.id}`}
                className="block rounded-xl border border-brand-navy/10 bg-white px-4 py-2 text-sm text-brand-navy hover:border-brand-teal/50"
              >
                {p.nome}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const prof = await prisma.user.findFirst({
    where: { id: escolhido, role: 'PROFESSOR' },
    select: { id: true, nome: true },
  });
  if (!prof) notFound();

  return (
    <VisaoProfessor
      professorId={prof.id}
      nomeProfessor={prof.nome}
      ciclo={ciclo}
      ciclos={ciclos}
      base={`/resultados/professor?prof=${prof.id}`}
    />
  );
}
