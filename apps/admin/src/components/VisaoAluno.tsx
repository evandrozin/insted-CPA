/**
 * Devolutiva do aluno: o que a turma do curso dele disse sobre a instituição.
 *
 * Por curso e SEM professor. Nenhum professor entra — nem nome, nem média, nem
 * somados (o recorte `semProfessor` tira o bloco inteiro): num curso com poucos
 * docentes, a média do corpo docente já seria a de uma pessoa só.
 *
 * Abaixo do mínimo de pessoas, a tela explica em vez de mostrar números.
 */
import Link from 'next/link';
import { boletim, dataDoBoletim } from '@/lib/boletim';
import { estatisticasPorPergunta, mediasPorBloco, resumoDosBlocos } from '@/lib/relatorio';
import {
  CartoesDeResumo,
  eyebrow,
  numero,
  PerguntasDoCiclo,
} from '@/components/ResultadoView';

type Ciclo = { id: string; nome: string; ano: number; minimoRespostasExibicao: number };

export async function VisaoAluno({
  curso,
  cursos,
  ciclo,
  ciclos,
  aoVivo,
}: {
  curso: { id: string; nome: string };
  /** Cursos em que o aluno está matriculado (a maioria tem um só). */
  cursos: { id: string; nome: string }[];
  ciclo: Ciclo;
  ciclos: Ciclo[];
  /** CPA conferindo a tela: números ao vivo, nada é gravado. */
  aoVivo: boolean;
}) {
  const minimo = ciclo.minimoRespostasExibicao;
  const filtro = { cursoIds: [curso.id], semProfessor: true };

  const { dados, geradoEm } = await boletim(
    { periodId: ciclo.id, visao: 'aluno', chave: curso.id, aoVivo },
    async () => {
      const { respostas, pessoas } = resumoDosBlocos(await mediasPorBloco(ciclo.id, filtro));
      const publicavel = pessoas >= minimo;
      return {
        respostas,
        pessoas,
        publicavel,
        perguntas: publicavel
          ? (await estatisticasPorPergunta(ciclo.id, filtro)).filter(
              (q) => q.tipo !== 'TEXTO_LIVRE',
            )
          : [],
      };
    },
  );
  const { respostas, pessoas, publicavel, perguntas } = dados;

  const aba = (ativa: boolean) =>
    `rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
      ativa
        ? 'border-brand-teal bg-brand-teal/10 text-brand-teal-hover'
        : 'border-brand-navy/10 bg-white text-slate-500 hover:border-brand-teal/40'
    }`;

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 lg:px-8">
      <header>
        <p className={eyebrow}>Devolutiva</p>
        <h1 className="mt-2 font-brand text-3xl font-bold tracking-tight text-brand-navy">
          {curso.nome}
        </h1>
        <p className="mt-2 text-slate-500">
          {ciclo.nome} · o que os alunos do seu curso disseram sobre a instituição
        </p>

        {cursos.length > 1 && (
          <nav aria-label="Cursos" className="mt-4 flex flex-wrap gap-1.5">
            {cursos.map((c) => (
              <Link
                key={c.id}
                href={`/resultados/aluno?curso=${c.id}&ciclo=${ciclo.id}`}
                className={aba(c.id === curso.id)}
              >
                {c.nome}
              </Link>
            ))}
          </nav>
        )}

        {ciclos.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {ciclos.map((c) => (
              <Link
                key={c.id}
                href={`/resultados/aluno?curso=${curso.id}&ciclo=${c.id}`}
                className={aba(c.id === ciclo.id)}
              >
                {c.nome}
              </Link>
            ))}
          </div>
        )}
      </header>

      <p className="mt-3 text-xs text-slate-400">
        {geradoEm
          ? `Números fechados em ${dataDoBoletim(geradoEm)}.`
          : 'Prévia ao vivo, só para a CPA: ao liberar, os números ficam fixos.'}
      </p>

      {!publicavel ? (
        <p className="mt-8 rounded-2xl border border-brand-navy/10 bg-white px-5 py-6 text-sm text-slate-500">
          O resultado do seu curso ainda não pode ser mostrado: participaram menos de {minimo}{' '}
          alunos, e com tão poucos a média deixaria de ser anônima.
        </p>
      ) : (
        <>
          <CartoesDeResumo
            itens={[
              { rotulo: 'Alunos do curso que responderam', valor: numero(pessoas) },
              { rotulo: 'Respostas na média', valor: numero(respostas) },
            ]}
          />
          <PerguntasDoCiclo perguntas={perguntas} />
        </>
      )}

      <p className="mt-10 text-xs text-slate-400">
        Esta devolutiva traz só os temas da instituição e do curso. A avaliação dos professores
        não é divulgada aos alunos.
      </p>
    </div>
  );
}
