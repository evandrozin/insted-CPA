import { ciclosDaVisao, cursosDaCoordenacao, exigirVisao } from '@/lib/escopo';
import { VisaoCoordenacao } from '@/components/VisaoCoordenacao';
import { SemResultado } from '@/components/SemResultado';

export const dynamic = 'force-dynamic';

/** Visão geral: todos os cursos que a pessoa coordena. */
export default async function CoordenacaoGeral({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const escopo = await exigirVisao('coordenacao');
  const cursos = await cursosDaCoordenacao(escopo);
  const ciclos = await ciclosDaVisao(escopo, 'coordenacao');
  if (ciclos.length === 0 || cursos.length === 0) return <SemResultado />;

  const sp = await searchParams;
  const ciclo = ciclos.find((c) => c.id === sp.ciclo) ?? ciclos[0];

  return (
    <VisaoCoordenacao
      titulo={cursos.length === 1 ? cursos[0].nome : 'Todos os seus cursos'}
      cursoIds={cursos.map((c) => c.id)}
      cursos={cursos}
      cursoAtual={null}
      ciclo={ciclo}
      ciclos={ciclos}
    />
  );
}
