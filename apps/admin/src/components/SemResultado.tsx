/** Nada liberado (ou nada a mostrar) para esta pessoa neste momento. */
export function SemResultado() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-16 text-center">
      <p className="font-medium text-brand-navy">Os resultados ainda não foram liberados.</p>
      <p className="mt-2 text-sm text-slate-500">Quando a CPA liberar, eles aparecem aqui.</p>
    </div>
  );
}
