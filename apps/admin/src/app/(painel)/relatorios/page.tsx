/**
 * Relatório de um ciclo.
 *
 * Mostra o que a CPA precisa ler sem abrir planilha: média por bloco, por
 * pergunta, por curso e por professor. Quem for cruzar dado usa a exportação —
 * esta tela é para a leitura corrida e para a reunião.
 *
 * O que ela não faz, deliberadamente: ranking de professor. A média por
 * docente aparece em ordem alfabética, não ordenada por nota. Ordenar por nota
 * transforma um instrumento de melhoria em placar, e é o uso que mais
 * depressa faz um corpo docente deixar de confiar na avaliação.
 */
import Link from 'next/link';
import { prisma } from '@insted/database';
import { exigirPainel } from '@/lib/sessao';
import {
  cartao,
  eyebrow,
  numero,
  PerguntasDoCiclo,
  TabelaDeAlvos,
} from '@/components/ResultadoView';
import {
  mediasPorBloco,
  mediasPorCurso,
  mediasPorProfessor,
  estatisticasPorPergunta,
} from '@/lib/relatorio';

export const dynamic = 'force-dynamic';


export default async function Relatorios({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const eu = await exigirPainel();
  // Quem administra a avaliação (CPA) vê a nota de professor com poucas respostas,
  // marcada. O gestor continua sem ela: a média de uma ou duas pessoas, numa lista
  // que pode chegar à coordenação, é a opinião de alguém identificável.
  const verPoucos = eu.role === 'ADMIN';
  const sp = await searchParams;
  const escolhido = typeof sp.ciclo === 'string' ? sp.ciclo : '';

  const ciclos = await prisma.evaluationPeriod.findMany({
    orderBy: [{ ano: 'desc' }, { criadoEm: 'desc' }],
    select: { id: true, nome: true, ano: true, status: true, minimoRespostasExibicao: true },
  });

  if (ciclos.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-10 lg:px-8">
        <h1 className="font-brand text-3xl font-bold text-brand-navy">Relatórios</h1>
        <p className="mt-4 text-sm text-slate-500">
          Nenhum ciclo cadastrado.{' '}
          <Link href="/periodos" className="font-semibold text-brand-teal">
            Criar o primeiro →
          </Link>
        </p>
      </div>
    );
  }

  const ciclo = ciclos.find((c) => c.id === escolhido) ?? ciclos[0];
  const minimo = ciclo.minimoRespostasExibicao;

  const [blocos, perguntas, cursos, professores, comentarios, tarefas, concluidas] =
    await Promise.all([
      mediasPorBloco(ciclo.id),
      estatisticasPorPergunta(ciclo.id),
      mediasPorCurso(ciclo.id, minimo),
      mediasPorProfessor(ciclo.id, minimo),
      prisma.answer.count({
        where: {
          responseSet: { periodId: ciclo.id },
          question: { tipo: 'TEXTO_LIVRE' },
          valorTexto: { not: null },
          moderacao: 'APROVADO',
        },
      }),
      prisma.evaluationTask.count({
        where: { periodId: ciclo.id, status: { not: 'DISPENSADA' } },
      }),
      prisma.evaluationTask.count({ where: { periodId: ciclo.id, status: 'CONCLUIDA' } }),
    ]);

  const respostas = blocos.reduce((t, b) => t + b.respostas, 0);
  const adesao = tarefas > 0 ? Math.round((concluidas / tarefas) * 100) : 0;
  const ocultos =
    cursos.filter((a) => a.suprimido).length +
    (verPoucos ? 0 : professores.filter((a) => a.suprimido).length);

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 lg:px-8">
      <header>
        <p className={eyebrow}>Resultados</p>
        <h1 className="mt-2 font-brand text-3xl font-bold tracking-tight text-brand-navy">
          {ciclo.nome}
        </h1>
        <p className="mt-2 text-slate-500">
          {ciclo.ano} · ciclo {ciclo.status.toLowerCase()} · mínimo de {minimo} respostas para
          exibir um alvo
        </p>

        {ciclos.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {ciclos.map((c) => (
              <Link
                key={c.id}
                href={`/relatorios?ciclo=${c.id}`}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  c.id === ciclo.id
                    ? 'border-brand-teal bg-brand-teal/10 text-brand-teal-hover'
                    : 'border-brand-navy/10 bg-white text-slate-500 hover:border-brand-teal/40'
                }`}
              >
                {c.nome}
              </Link>
            ))}
          </div>
        )}
      </header>

      <section className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { rotulo: 'Adesão', valor: `${adesao}%` },
          { rotulo: 'Respostas na média', valor: numero(respostas) },
          { rotulo: 'Comentários liberados', valor: numero(comentarios) },
          { rotulo: 'Alvos ocultados', valor: numero(ocultos) },
        ].map((c) => (
          <div key={c.rotulo} className={cartao}>
            <p className="font-brand text-2xl font-bold tabular-nums text-brand-navy">{c.valor}</p>
            <p className={`mt-1 ${eyebrow}`}>{c.rotulo}</p>
          </div>
        ))}
      </section>

      {respostas === 0 && (
        <p className="mt-6 rounded-2xl border border-brand-navy/10 bg-white px-5 py-6 text-sm text-slate-500">
          Ainda não há resposta numérica neste ciclo. Perguntas de escolha e comentários não entram
          em média — elas aparecem abaixo, por pergunta, em contagem.
        </p>
      )}

      <PerguntasDoCiclo perguntas={perguntas} />

      {/* ------------------------------------------- por curso e professor */}
      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <TabelaDeAlvos
          titulo="Por curso"
          descricao="Média das respostas de quem é daquele curso."
          alvos={cursos}
          minimo={minimo}
        />
        <TabelaDeAlvos
          titulo="Por professor"
          descricao="Ordem alfabética, de propósito: a avaliação serve à melhoria, não a um placar."
          alvos={professores}
          minimo={minimo}
          mostrarPoucos={verPoucos}
        />
      </div>

      <p className="mt-8 text-xs text-slate-400">
        Comentários liberados pela moderação aparecem no relatório final.{' '}
        <Link
          href={`/relatorios/comentarios?ciclo=${ciclo.id}`}
          className="font-semibold text-brand-teal"
        >
          Ir para a moderação →
        </Link>
      </p>
    </div>
  );
}
