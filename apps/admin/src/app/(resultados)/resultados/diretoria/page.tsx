import { ciclosDaVisao, exigirVisao } from '@/lib/escopo';
import { VisaoDiretoria } from '@/components/VisaoDiretoria';
import { SemResultado } from '@/components/SemResultado';

export const dynamic = 'force-dynamic';

/** Toda a instituição, por curso e por professor. */
export default async function Diretoria({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const escopo = await exigirVisao('diretoria');
  const ciclos = await ciclosDaVisao(escopo, 'diretoria');
  if (ciclos.length === 0) return <SemResultado />;

  const sp = await searchParams;
  const ciclo = ciclos.find((c) => c.id === sp.ciclo) ?? ciclos[0];

  return <VisaoDiretoria ciclo={ciclo} ciclos={ciclos} aoVivo={escopo.cpa} />;
}
