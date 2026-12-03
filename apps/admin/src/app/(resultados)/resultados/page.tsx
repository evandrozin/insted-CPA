import { redirect } from 'next/navigation';
import { ciclosDaVisao, escopoAtual } from '@/lib/escopo';

export const dynamic = 'force-dynamic';

/** Porta de entrada: leva à primeira visão que já tem resultado liberado. */
export default async function Resultados() {
  const escopo = await escopoAtual();

  for (const visao of ['diretoria', 'coordenacao', 'professor', 'aluno'] as const) {
    if (visao !== 'coordenacao') continue; // as demais entram conforme forem construídas
    if (!escopo.visoes.includes(visao)) continue;
    if ((await ciclosDaVisao(escopo, visao)).length > 0) redirect(`/resultados/${visao}`);
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-16 text-center">
      <p className="font-medium text-brand-navy">Os resultados ainda não foram liberados.</p>
      <p className="mt-2 text-sm text-slate-500">
        Quando a CPA liberar, eles aparecem aqui.
      </p>
    </div>
  );
}
