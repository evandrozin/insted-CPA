/**
 * Peças de exibição dos resultados, compartilhadas pelo relatório da CPA e pelas
 * visões de diretoria, coordenação, professor e aluno.
 *
 * Os dados chegam já recortados pelo escopo (ver `lib/escopo.ts`): nada aqui
 * decide quem pode ver o quê.
 */
import Link from 'next/link';
import type { EstatisticaDaPergunta, MediaPorAlvo } from '@/lib/relatorio';

export const numero = (n: number) => new Intl.NumberFormat('pt-BR').format(n);
export const media = (n: number | null) => (n === null ? '—' : n.toFixed(2).replace('.', ','));

export const cartao = 'rounded-2xl border border-brand-navy/10 bg-white px-5 py-5';
export const eyebrow = 'text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400';

export function CartoesDeResumo({ itens }: { itens: { rotulo: string; valor: string }[] }) {
  return (
    <section className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {itens.map((c) => (
        <div key={c.rotulo} className={cartao}>
          <p className="font-brand text-2xl font-bold tabular-nums text-brand-navy">{c.valor}</p>
          <p className={`mt-1 ${eyebrow}`}>{c.rotulo}</p>
        </div>
      ))}
    </section>
  );
}

export function PerguntasDoCiclo({ perguntas }: { perguntas: EstatisticaDaPergunta[] }) {
  return (
    <section className="mt-10">
      <h2 className="font-brand text-lg font-bold text-brand-navy">Por pergunta</h2>

      <div className="mt-4 flex flex-col gap-2">
        {perguntas.map((q) => {
          const total = Object.values(q.distribuicao).reduce((t, n) => t + n, 0);
          const pontos = Object.keys(q.distribuicao)
            .map(Number)
            .sort((a, b) => a - b);

          return (
            <div key={q.questionId} className={cartao}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="min-w-0 flex-1 text-sm text-brand-navy">
                  <span className="mr-2 font-mono text-xs text-slate-300">
                    {q.blocoOrdem + 1}.{q.ordem + 1}
                  </span>
                  {q.enunciado}
                </p>
                {q.media !== null && (
                  <p className="shrink-0 font-brand text-xl font-bold tabular-nums text-brand-navy">
                    {media(q.media)}
                  </p>
                )}
              </div>

              {pontos.length > 0 && (
                <ul className="mt-3 flex flex-col gap-1">
                  {pontos.map((p) => {
                    const n = q.distribuicao[String(p)];
                    const pct = total > 0 ? Math.round((n / total) * 100) : 0;
                    return (
                      <li key={p} className="flex items-center gap-3 text-xs">
                        <span className="w-6 shrink-0 text-right font-mono text-slate-400">
                          {p}
                        </span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <span
                            className="block h-full rounded-full bg-brand-teal"
                            style={{ width: `${pct}%` }}
                          />
                        </span>
                        <span className="w-20 shrink-0 tabular-nums text-slate-400">
                          {numero(n)} · {pct}%
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}

              {q.alternativas.length > 0 && (
                <ul className="mt-3 flex flex-col gap-1">
                  {q.alternativas.map((a) => {
                    const somaAlt = q.alternativas.reduce((t, x) => t + x.total, 0);
                    const pct = somaAlt > 0 ? Math.round((a.total / somaAlt) * 100) : 0;
                    return (
                      <li key={a.rotulo} className="flex items-center gap-3 text-xs">
                        <span className="w-44 shrink-0 truncate text-slate-500" title={a.rotulo}>
                          {a.rotulo}
                        </span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <span
                            className="block h-full rounded-full bg-brand-blue"
                            style={{ width: `${pct}%` }}
                          />
                        </span>
                        <span className="w-20 shrink-0 tabular-nums text-slate-400">
                          {numero(a.total)} · {pct}%
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}

              <p className="mt-2 text-[11px] text-slate-400">
                {numero(q.respostas)} respostas
                {q.naoSeAplica > 0 && ` · ${numero(q.naoSeAplica)} marcaram "não se aplica"`}
                {q.peso === 0 && ' · informativa, fora da média'}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function TabelaDeAlvos({
  titulo,
  descricao,
  alvos,
  minimo,
  mostrarPoucos = false,
  href,
}: {
  titulo: string;
  descricao: string;
  alvos: MediaPorAlvo[];
  minimo: number;
  /** Lista também os alvos abaixo do mínimo, marcados. Só para quem administra. */
  mostrarPoucos?: boolean;
  /** Torna o nome do alvo um link (ex.: do curso para a visão dele). */
  href?: (alvo: MediaPorAlvo) => string;
}) {
  const visiveis = mostrarPoucos ? alvos : alvos.filter((a) => !a.suprimido);
  const ocultos = alvos.length - alvos.filter((a) => !a.suprimido).length;

  return (
    <section>
      <h2 className="font-brand text-lg font-bold text-brand-navy">{titulo}</h2>
      <p className="mt-1 text-xs text-slate-500">{descricao}</p>

      <div className="mt-4 overflow-hidden rounded-2xl border border-brand-navy/10 bg-white">
        {visiveis.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">Nada a exibir ainda.</p>
        ) : (
          <table className="w-full text-sm">
            <tbody>
              {visiveis.map((a) => (
                <tr key={a.refId} className="border-b border-slate-50 last:border-0">
                  <td className="px-5 py-2.5 text-brand-navy">
                    {href ? (
                      <Link href={href(a)} className="font-medium hover:text-brand-teal-hover">
                        {a.nome}
                      </Link>
                    ) : (
                      a.nome
                    )}
                    {a.detalhe && <span className="ml-2 text-xs text-slate-400">{a.detalhe}</span>}
                  </td>
                  <td className="px-5 py-2.5 text-right font-semibold tabular-nums text-brand-navy">
                    {media(a.media)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {ocultos > 0 && !mostrarPoucos && (
        <p className="mt-2 text-[11px] text-slate-400">
          {ocultos} {ocultos === 1 ? 'alvo ficou de fora' : 'alvos ficaram de fora'} por ter menos
          de {minimo} respostas — com tão poucas, a média deixa de ser anônima.
        </p>
      )}
    </section>
  );
}
