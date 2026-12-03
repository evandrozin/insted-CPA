/**
 * Visão da diretoria: a instituição inteira, por curso e por professor.
 *
 * É o relatório da CPA sem o que é de quem administra: não lista professor com
 * poucas respostas (nem marcado) e não mostra texto livre. A ordem dos professores
 * é alfabética, de propósito — a avaliação serve à melhoria, não a um placar.
 */
import Link from 'next/link';
import { boletim, dataDoBoletim } from '@/lib/boletim';
import {
  estatisticasPorPergunta,
  mediasPorBloco,
  mediasPorCurso,
  mediasPorProfessor,
  type MediaPorAlvo,
} from '@/lib/relatorio';
import {
  CartoesDeResumo,
  eyebrow,
  numero,
  PerguntasDoCiclo,
  TabelaDeAlvos,
} from '@/components/ResultadoView';

type Ciclo = { id: string; nome: string; ano: number; minimoRespostasExibicao: number };

/** Sem a média de quem ficou abaixo do mínimo: o que é fotografado já vem filtrado. */
const semOcultos = (alvos: MediaPorAlvo[]) =>
  alvos.map((a) => (a.suprimido ? { ...a, media: null } : a));

export async function VisaoDiretoria({
  ciclo,
  ciclos,
  aoVivo,
}: {
  ciclo: Ciclo;
  ciclos: Ciclo[];
  /** CPA conferindo a tela: números ao vivo, nada é gravado. */
  aoVivo: boolean;
}) {
  const minimo = ciclo.minimoRespostasExibicao;

  const { dados, geradoEm } = await boletim(
    { periodId: ciclo.id, visao: 'diretoria', aoVivo },
    async () => {
      const [blocos, perguntas, cursos, professores] = await Promise.all([
        mediasPorBloco(ciclo.id),
        estatisticasPorPergunta(ciclo.id),
        mediasPorCurso(ciclo.id, minimo),
        mediasPorProfessor(ciclo.id, minimo, {}, true),
      ]);
      return {
        respostas: blocos.reduce((t, b) => t + b.respostas, 0),
        // Texto livre não entra em contagem: só o que foi moderado aparece, e não nesta tela.
        perguntas: perguntas.filter((q) => q.tipo !== 'TEXTO_LIVRE'),
        cursos: semOcultos(cursos),
        professores: semOcultos(professores),
      };
    },
  );
  const { respostas, perguntas, cursos, professores } = dados;

  const avaliados = professores.filter((p) => !p.suprimido).length;
  const ocultos = professores.length - avaliados;

  const aba = (ativa: boolean) =>
    `rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
      ativa
        ? 'border-brand-teal bg-brand-teal/10 text-brand-teal-hover'
        : 'border-brand-navy/10 bg-white text-slate-500 hover:border-brand-teal/40'
    }`;

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 lg:px-8">
      <header>
        <p className={eyebrow}>Diretoria</p>
        <h1 className="mt-2 font-brand text-3xl font-bold tracking-tight text-brand-navy">
          {ciclo.nome}
        </h1>
        <p className="mt-2 text-slate-500">
          {ciclo.ano} · toda a instituição · mínimo de {minimo} respostas para exibir um professor
        </p>

        {ciclos.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {ciclos.map((c) => (
              <Link
                key={c.id}
                href={`/resultados/diretoria?ciclo=${c.id}`}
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

      <CartoesDeResumo
        itens={[
          { rotulo: 'Respostas na média', valor: numero(respostas) },
          { rotulo: 'Cursos', valor: numero(cursos.filter((c) => !c.suprimido).length) },
          { rotulo: 'Professores avaliados', valor: numero(avaliados) },
          { rotulo: 'Ocultos (poucas respostas)', valor: numero(ocultos) },
        ]}
      />

      {respostas === 0 && (
        <p className="mt-6 rounded-2xl border border-brand-navy/10 bg-white px-5 py-6 text-sm text-slate-500">
          Ainda não há resposta numérica neste ciclo.
        </p>
      )}

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <TabelaDeAlvos
          titulo="Por curso"
          descricao="Média das respostas de quem é de cada curso."
          alvos={cursos}
          minimo={minimo}
        />
        <TabelaDeAlvos
          titulo="Por professor"
          descricao="Ordem alfabética, de propósito: a avaliação serve à melhoria, não a um placar."
          alvos={professores}
          minimo={minimo}
        />
      </div>

      <PerguntasDoCiclo perguntas={perguntas} />
    </div>
  );
}
