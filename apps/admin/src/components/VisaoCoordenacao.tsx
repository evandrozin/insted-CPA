/**
 * Corpo das telas de coordenação: a visão geral (todos os cursos que a pessoa
 * coordena) e a de um curso só. As duas diferem apenas no recorte.
 *
 * O recorte vem sempre de `cursoIds`, calculado no servidor a partir do escopo;
 * esta peça não confere permissão.
 */
import Link from 'next/link';
import {
  estatisticasPorPergunta,
  mediasPorBloco,
  mediasPorCurso,
  mediasPorProfessor,
} from '@/lib/relatorio';
import type { CursoCoordenado } from '@/lib/escopo';
import {
  CartoesDeResumo,
  eyebrow,
  numero,
  PerguntasDoCiclo,
  TabelaDeAlvos,
} from '@/components/ResultadoView';

type Ciclo = { id: string; nome: string; ano: number; minimoRespostasExibicao: number };

export async function VisaoCoordenacao({
  titulo,
  cursoIds,
  cursos,
  cursoAtual,
  ciclo,
  ciclos,
}: {
  titulo: string;
  /** Recorte desta tela. */
  cursoIds: string[];
  /** Todos os cursos coordenados — para as abas. */
  cursos: CursoCoordenado[];
  /** Curso aberto, ou null na visão geral. */
  cursoAtual: string | null;
  ciclo: Ciclo;
  ciclos: Ciclo[];
}) {
  const minimo = ciclo.minimoRespostasExibicao;
  const filtro = { cursoIds };

  const [blocos, perguntas, porCurso, professores] = await Promise.all([
    mediasPorBloco(ciclo.id, filtro),
    estatisticasPorPergunta(ciclo.id, filtro),
    mediasPorCurso(ciclo.id, minimo, filtro),
    mediasPorProfessor(ciclo.id, minimo, filtro),
  ]);

  const respostas = blocos.reduce((t, b) => t + b.respostas, 0);
  const avaliados = professores.filter((p) => !p.suprimido).length;
  const ocultos = professores.length - avaliados;

  const base = cursoAtual ? `/resultados/coordenacao/${cursoAtual}` : '/resultados/coordenacao';
  const aba = (ativa: boolean) =>
    `rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
      ativa
        ? 'border-brand-teal bg-brand-teal/10 text-brand-teal-hover'
        : 'border-brand-navy/10 bg-white text-slate-500 hover:border-brand-teal/40'
    }`;

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 lg:px-8">
      <header>
        <p className={eyebrow}>Coordenação</p>
        <h1 className="mt-2 font-brand text-3xl font-bold tracking-tight text-brand-navy">
          {titulo}
        </h1>
        <p className="mt-2 text-slate-500">
          {ciclo.nome} · média de quem avaliou · mínimo de {minimo} respostas para exibir um
          professor
        </p>

        {cursos.length > 1 && (
          <nav aria-label="Cursos" className="mt-4 flex flex-wrap gap-1.5">
            <Link
              href={`/resultados/coordenacao?ciclo=${ciclo.id}`}
              className={aba(cursoAtual === null)}
            >
              Todos os cursos
            </Link>
            {cursos.map((c) => (
              <Link
                key={c.id}
                href={`/resultados/coordenacao/${c.id}?ciclo=${ciclo.id}`}
                className={aba(cursoAtual === c.id)}
              >
                {c.nome}
              </Link>
            ))}
          </nav>
        )}

        {ciclos.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {ciclos.map((c) => (
              <Link key={c.id} href={`${base}?ciclo=${c.id}`} className={aba(c.id === ciclo.id)}>
                {c.nome}
              </Link>
            ))}
          </div>
        )}
      </header>

      <CartoesDeResumo
        itens={[
          { rotulo: 'Respostas na média', valor: numero(respostas) },
          { rotulo: 'Professores avaliados', valor: numero(avaliados) },
          { rotulo: 'Ocultos (poucas respostas)', valor: numero(ocultos) },
        ]}
      />

      {respostas === 0 && (
        <p className="mt-6 rounded-2xl border border-brand-navy/10 bg-white px-5 py-6 text-sm text-slate-500">
          Ainda não há resposta de {cursoAtual ? 'este curso' : 'seus cursos'} neste ciclo.
        </p>
      )}

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        {!cursoAtual && cursos.length > 1 && (
          <TabelaDeAlvos
            titulo="Por curso"
            descricao="Média das respostas de quem é de cada curso. Abra um curso para ver o detalhe."
            alvos={porCurso}
            minimo={minimo}
            href={(a) => `/resultados/coordenacao/${a.refId}?ciclo=${ciclo.id}`}
          />
        )}
        <TabelaDeAlvos
          titulo="Por professor"
          descricao="Ordem alfabética, de propósito: a avaliação serve à melhoria, não a um placar."
          alvos={professores}
          minimo={minimo}
        />
      </div>

      {/* Texto livre não entra em contagem: só o que foi moderado aparece, e em outro lugar. */}
      <PerguntasDoCiclo perguntas={perguntas.filter((q) => q.tipo !== 'TEXTO_LIVRE')} />
    </div>
  );
}
