/**
 * "Meus resultados": o que UM professor vê sobre si.
 *
 * Só as notas dele, com duas réguas ao lado (a média do curso e a da
 * instituição) para dar sentido ao número, e os comentários moderados. Nunca
 * traz nome ou nota de outro professor — a comparação é sempre uma média.
 *
 * Regra do mínimo: se o total de respondentes dele ficar abaixo do mínimo do
 * ciclo, a tela não mostra nota nenhuma — com tão poucas respostas, a média é a
 * opinião de alguém identificável.
 */
import Link from 'next/link';
import {
  cursosDoProfessor,
  comentariosDoProfessor,
  estatisticasPorPergunta,
  mediaDosProfessores,
  mediasPorOferta,
  mediasPorProfessor,
} from '@/lib/relatorio';
import {
  CartoesDeResumo,
  cartao,
  eyebrow,
  media,
  numero,
  PerguntasDoCiclo,
  TabelaDeAlvos,
} from '@/components/ResultadoView';

type Ciclo = { id: string; nome: string; ano: number; minimoRespostasExibicao: number };

export async function VisaoProfessor({
  professorId,
  nomeProfessor,
  ciclo,
  ciclos,
  base,
}: {
  professorId: string;
  nomeProfessor: string;
  ciclo: Ciclo;
  ciclos: Ciclo[];
  /** Endereço desta tela, sem o ciclo (pode já carregar `?prof=`). */
  base: string;
}) {
  const minimo = ciclo.minimoRespostasExibicao;
  const [[total], ofertas, cursos] = await Promise.all([
    mediasPorProfessor(ciclo.id, minimo, { professorId }),
    mediasPorOferta(ciclo.id, minimo, professorId),
    cursosDoProfessor(ciclo.id, professorId),
  ]);

  const suficiente = Boolean(total) && !total.suprimido;
  const [doCurso, daInstituicao, perguntas, comentarios] = suficiente
    ? await Promise.all([
        mediaDosProfessores(ciclo.id, { cursoIds: cursos.map((c) => c.id) }),
        mediaDosProfessores(ciclo.id),
        estatisticasPorPergunta(ciclo.id, { professorId }),
        comentariosDoProfessor(ciclo.id, professorId),
      ])
    : [null, null, [], []];

  const sep = base.includes('?') ? '&' : '?';
  const aba = (ativa: boolean) =>
    `rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
      ativa
        ? 'border-brand-teal bg-brand-teal/10 text-brand-teal-hover'
        : 'border-brand-navy/10 bg-white text-slate-500 hover:border-brand-teal/40'
    }`;

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 lg:px-8">
      <header>
        <p className={eyebrow}>Meus resultados</p>
        <h1 className="mt-2 font-brand text-3xl font-bold tracking-tight text-brand-navy">
          {nomeProfessor}
        </h1>
        <p className="mt-2 text-slate-500">
          {ciclo.nome} · o que os alunos disseram sobre as suas disciplinas
        </p>
        {ciclos.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {ciclos.map((c) => (
              <Link key={c.id} href={`${base}${sep}ciclo=${c.id}`} className={aba(c.id === ciclo.id)}>
                {c.nome}
              </Link>
            ))}
          </div>
        )}
      </header>

      {!suficiente ? (
        <p className="mt-8 rounded-2xl border border-brand-navy/10 bg-white px-5 py-6 text-sm text-slate-500">
          {total
            ? `Seu resultado ainda não pode ser mostrado: foram ${numero(total.respondentes)} ${
                total.respondentes === 1 ? 'resposta' : 'respostas'
              }, e o mínimo para exibir é ${minimo}. Com tão poucas, a média deixaria de ser anônima.`
            : 'Não há avaliação registrada para as suas disciplinas neste ciclo.'}
        </p>
      ) : (
        <>
          <CartoesDeResumo
            itens={[
              { rotulo: 'Sua média', valor: media(total.media) },
              {
                rotulo: cursos.length === 1 ? 'Média do seu curso' : 'Média dos seus cursos',
                valor: media(doCurso?.media ?? null),
              },
              { rotulo: 'Média da instituição', valor: media(daInstituicao?.media ?? null) },
              { rotulo: 'Avaliações recebidas', valor: numero(total.respondentes) },
            ]}
          />

          <div className="mt-10">
            <TabelaDeAlvos
              titulo="Por disciplina e turma"
              descricao="Cada linha é uma disciplina que você leciona, com o curso e a turma."
              alvos={ofertas}
              minimo={minimo}
            />
          </div>

          {/* Texto livre não entra em contagem: só o que foi moderado aparece, e em outro lugar. */}
      <PerguntasDoCiclo perguntas={perguntas.filter((q) => q.tipo !== 'TEXTO_LIVRE')} />

          <section className="mt-10">
            <h2 className="font-brand text-lg font-bold text-brand-navy">Comentários dos alunos</h2>
            <p className="mt-1 text-xs text-slate-500">
              Só aparecem os comentários aprovados na moderação, sem data nem turma, em ordem que
              não indica quem respondeu primeiro.
            </p>
            {comentarios.length === 0 ? (
              <p className={`mt-4 ${cartao} text-sm text-slate-500`}>
                Nenhum comentário liberado para você neste ciclo.
              </p>
            ) : (
              comentarios.map((g) => (
                <div key={g.pergunta} className={`mt-4 ${cartao}`}>
                  <p className="text-sm font-semibold text-brand-navy">{g.pergunta}</p>
                  <ul className="mt-3 flex flex-col gap-2">
                    {g.textos.map((t, i) => (
                      <li
                        key={i}
                        className="rounded-xl bg-brand-light px-4 py-3 text-sm text-slate-600"
                      >
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
}
