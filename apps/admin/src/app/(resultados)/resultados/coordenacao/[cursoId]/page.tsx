import { notFound } from 'next/navigation';
import { ciclosDaVisao, cursosDaCoordenacao, exigirVisao } from '@/lib/escopo';
import { VisaoCoordenacao } from '@/components/VisaoCoordenacao';
import { SemResultado } from '@/components/SemResultado';

export const dynamic = 'force-dynamic';

/**
 * Um curso. O curso da URL só vale se estiver entre os que a pessoa coordena:
 * trocar o endereço por outro curso dá "não encontrado", igual a um curso que
 * não existe — não revela que o outro existe.
 */
export default async function CoordenacaoDoCurso({
  params,
  searchParams,
}: {
  params: Promise<{ cursoId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const escopo = await exigirVisao('coordenacao');
  const { cursoId } = await params;
  const cursos = await cursosDaCoordenacao(escopo);
  const curso = cursos.find((c) => c.id === cursoId);
  if (!curso) notFound();

  const ciclos = await ciclosDaVisao(escopo, 'coordenacao');
  if (ciclos.length === 0) return <SemResultado />;

  const sp = await searchParams;
  const ciclo = ciclos.find((c) => c.id === sp.ciclo) ?? ciclos[0];

  return (
    <VisaoCoordenacao
      titulo={curso.nome}
      cursoIds={[curso.id]}
      cursos={cursos}
      cursoAtual={curso.id}
      ciclo={ciclo}
      ciclos={ciclos}
    />
  );
}
