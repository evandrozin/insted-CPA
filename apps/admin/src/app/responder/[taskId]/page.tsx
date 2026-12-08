/**
 * Wizard de resposta — uma etapa (um alvo) por vez.
 *
 * A etapa vem da URL (`?e=3`), não do estado do cliente: o aluno pode fechar o
 * navegador, voltar pelo botão do navegador ou trocar de aparelho, e cai no
 * mesmo lugar. Cada avanço salva o rascunho no servidor.
 *
 * Sem JavaScript de cliente. O autosave contínuo com debounce entra quando o
 * app mobile chegar — aqui, salvar ao avançar dá a mesma garantia com muito
 * menos coisa para quebrar numa rede instável.
 */
import Image from 'next/image';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { prisma } from '@insted/database';
import { respondenteAtual } from '@/lib/sessao';
import { salvarEtapa, enviar } from '../actions';
import { PerguntaCondicional } from '@/components/PerguntaCondicional';
import { lerCondicao, condicaoSatisfeita } from '@/lib/condicao';
import { ehFormularioComplemento, prazoComHora, prazoDaTarefa } from '@/lib/complemento';

export const dynamic = 'force-dynamic';

type Config = {
  min?: number;
  max?: number;
  labels?: Record<string, string>;
  permiteNaoSeAplica?: boolean;
  /** Texto da categoria fora da escala ("Não utilizei a biblioteca..."). */
  rotuloNaoSeAplica?: string;
  maxLength?: number;
};

export default async function Responder({
  params,
  searchParams,
}: {
  params: Promise<{ taskId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { taskId } = await params;
  const sp = await searchParams;

  const eu = await respondenteAtual();
  if (!eu) redirect('/entrar');

  const task = await prisma.evaluationTask.findUnique({
    where: { id: taskId },
    include: {
      period: { select: { nome: true, status: true, fechaEm: true, mensagemBoasVindas: true } },
      periodForm: { select: { fechaEm: true, form: { select: { nome: true } } } },
      alvos: { orderBy: { ordem: 'asc' } },
      rascunhos: true,
    },
  });

  if (!task || task.respondentId !== eu.id) notFound();
  const complemento = ehFormularioComplemento(task.periodForm.form.nome);
  // Retirado do ciclo: para o aluno a tarefa deixa de existir. A mesma resposta
  // de "não é sua" — dizer "você foi retirado" a quem abriu um link antigo
  // seria uma explicação que a CPA não pediu para dar.
  if (task.status === 'DISPENSADA') notFound();
  if (task.status === 'CONCLUIDA') redirect(`/responder/${taskId}/concluido`);
  if (task.period.status !== 'ABERTO') {
    return <Aviso titulo="Fora do prazo" texto="Este ciclo de avaliação não está aberto." />;
  }

  const total = task.alvos.length;
  const etapaBruta = Number(typeof sp.e === 'string' ? sp.e : 1) || 1;
  const etapa = Math.min(Math.max(1, etapaBruta), total + 1); // +1 = revisão
  const revisao = etapa === total + 1;

  // Blocos e questões da etapa atual.
  const alvo = revisao ? null : task.alvos[etapa - 1];
  const bloco = alvo
    ? await prisma.questionBlock.findUnique({
        where: { id: alvo.blockId },
        include: {
          questoes: {
            where: { ativa: true },
            orderBy: { ordem: 'asc' },
            include: { opcoes: { orderBy: { ordem: 'asc' } } },
          },
        },
      })
    : null;

  const rascunhoDe = (questionId: string, targetRefId: string) =>
    task.rascunhos.find((r) => r.questionId === questionId && r.targetRefId === targetRefId)
      ?.valor as
      | {
          numerico?: number;
          texto?: string;
          booleano?: boolean;
          naoSeAplica?: boolean;
          opcoes?: string[];
        }
      | undefined;

  const refAtual = alvo?.targetRefId ?? '__global__';

  // Quais obrigatórias desta etapa ainda estão sem resposta. Calculado aqui, no
  // servidor, pelos mesmos critérios do envio: bloco não obrigatório não exige
  // nada, e condicional escondida não é cobrada.
  const faltam = Number(typeof sp.faltam === 'string' ? sp.faltam : 0) || 0;
  const pendentes = new Set<string>(
    bloco?.obrigatorio
      ? bloco.questoes
          .filter((q) => {
            if (!q.obrigatoria) return false;
            const c = lerCondicao(q.condicao);
            if (c && !condicaoSatisfeita(c, rascunhoDe(c.questionId, refAtual))) return false;
            return !rascunhoDe(q.id, refAtual);
          })
          .map((q) => q.id)
      : [],
  );
  const progresso = Math.round(((etapa - 1) / total) * 100);

  return (
    <div className="mx-auto max-w-2xl px-6 py-8">
      {/* ------------------------------------------------------- cabeçalho */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Image
          src="/logo-insted.png"
          alt="Insted"
          width={550}
          height={162}
          className="h-7 w-auto"
          priority
        />
        <Link href="/minhas-avaliacoes" className="text-xs font-semibold text-slate-400 hover:text-brand-teal">
          Salvar e sair
        </Link>
      </header>

      <div className="mt-6">
        <div className="flex items-baseline justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-teal">
            {task.period.nome}
          </p>
          <p className="text-xs text-slate-400 tabular-nums">
            {revisao ? 'revisão' : `${etapa} de ${total}`}
          </p>
        </div>
        {complemento && (
          <p className="mt-1 text-xs font-semibold text-brand-orange">
            Prazo para enviar: {prazoComHora(prazoDaTarefa(task))}
          </p>
        )}
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-brand-teal transition-all"
            style={{ width: `${revisao ? 100 : progresso}%` }}
          />
        </div>
      </div>

      {/* `whitespace-pre-line` preserva as quebras de linha digitadas pela CPA.
          Sem isso o HTML junta tudo num parágrafo só, e um texto escrito em
          blocos — escala, instrução, aviso — chega ao aluno como um muro. */}
      {etapa === 1 && task.period.mensagemBoasVindas && (
        <p className="mt-6 whitespace-pre-line rounded-2xl bg-white px-5 py-4 text-sm leading-relaxed text-slate-600">
          {task.period.mensagemBoasVindas}
        </p>
      )}

      {/* ---------------------------------------------------------- revisão */}
      {revisao ? (
        <Revisao taskId={taskId} respondidas={task.rascunhos.length} total={total} />
      ) : (
        <form className="mt-6">
          <input
            type="hidden"
            name="destino"
            value={`/responder/${taskId}?e=${etapa + 1}`}
          />
          {/* A etapa viaja junto: é por ela que o servidor sabe o que conferir
              antes de deixar avançar. */}
          <input type="hidden" name="etapa" value={etapa} />

          {faltam > 0 && (
            <p className="mb-4 rounded-2xl border border-brand-orange/40 bg-brand-orange/5 px-5 py-3 text-sm text-brand-navy">
              <strong className="font-semibold text-brand-orange">
                {faltam === 1 ? 'Falta 1 resposta' : `Faltam ${faltam} respostas`} nesta etapa.
              </strong>{' '}
              As perguntas que faltam estão marcadas abaixo.
              {typeof sp.total === 'string' && Number(sp.total) > faltam && (
                <> No questionário inteiro faltam {sp.total}.</>
              )}
            </p>
          )}

          <section className="relative overflow-hidden rounded-2xl border border-brand-navy/10 bg-white">
            <div aria-hidden className="brand-rule absolute left-0 top-0 h-1 w-full" />

            <div className="border-b border-slate-100 px-6 pb-4 pt-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                {bloco?.titulo}
              </p>
              <h1 className="mt-1 font-brand text-xl font-bold tracking-tight text-brand-navy">
                {alvo?.rotulo}
              </h1>
              {alvo?.subtitulo && <p className="mt-0.5 text-sm text-slate-500">{alvo.subtitulo}</p>}
            </div>

            <ol className="flex flex-col">
              {bloco?.questoes.map((q, i) => {
                const cfg = (q.config ?? {}) as Config;
                const atual = rascunhoDe(q.id, refAtual);
                const campo = `r:${q.id}:${refAtual}`;

                // Condição só vale se a pergunta que controla estiver nesta
                // mesma etapa: o aluno precisa ver as duas juntas para a
                // aparição fazer sentido, e o campo precisa existir na tela
                // para ser observado.
                const condicao = lerCondicao(q.condicao);
                const controle =
                  condicao && bloco?.questoes.some((o) => o.id === condicao.questionId)
                    ? condicao
                    : null;

                // Exigir no próprio campo evita a viagem até o servidor para
                // descobrir o que ficou em branco. Vale só onde o bloco é
                // obrigatório: no card por professor, pular é legítimo.
                const exigir = Boolean(bloco?.obrigatorio && q.obrigatoria);
                const pendente = pendentes.has(q.id);

                const conteudo = (
                  <>
                    <p className="text-sm font-medium text-brand-navy">
                      <span className="mr-2 font-mono text-xs text-slate-300">{i + 1}</span>
                      {q.enunciado}
                      {!q.obrigatoria && (
                        <span className="ml-2 text-[10px] uppercase tracking-[0.06em] text-slate-300">
                          opcional
                        </span>
                      )}
                      {pendente && faltam > 0 && (
                        <span className="ml-2 rounded bg-brand-orange/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-brand-orange">
                          falta responder
                        </span>
                      )}
                    </p>
                    {q.ajuda && <p className="mt-1 text-xs text-slate-400">{q.ajuda}</p>}

                    <div className="mt-3">
                      {q.tipo === 'LIKERT' || q.tipo === 'NPS' ? (
                        <Escala
                          campo={campo}
                          cfg={cfg}
                          atual={atual}
                          nps={q.tipo === 'NPS'}
                          exigir={exigir}
                        />
                      ) : q.tipo === 'SIM_NAO' ? (
                        <div className="flex gap-2">
                          {[
                            ['sim', 'Sim'],
                            ['nao', 'Não'],
                          ].map(([v, r]) => (
                            <label key={v} className="cursor-pointer">
                              <input
                                type="radio"
                                name={campo}
                                value={v}
                                defaultChecked={atual?.booleano === (v === 'sim')}
                                className="peer sr-only"
                              />
                              <span className="block rounded-xl border border-brand-navy/15 bg-white px-5 py-2 text-sm text-slate-600 peer-checked:border-brand-teal peer-checked:bg-brand-teal/10 peer-checked:font-semibold peer-checked:text-brand-teal-hover">
                                {r}
                              </span>
                            </label>
                          ))}
                        </div>
                      ) : q.tipo === 'ESCOLHA_UNICA' || q.tipo === 'ESCOLHA_MULTIPLA' ? (
                        <Opcoes
                          campo={campo}
                          opcoes={q.opcoes}
                          multipla={q.tipo === 'ESCOLHA_MULTIPLA'}
                          marcadas={atual?.opcoes}
                          exigir={exigir}
                        />
                      ) : (
                        <textarea
                          name={campo}
                          defaultValue={atual?.texto ?? ''}
                          required={exigir}
                          rows={3}
                          maxLength={cfg.maxLength ?? 500}
                          placeholder="Escreva aqui (opcional)"
                          className="w-full rounded-xl border border-brand-navy/15 bg-white px-3 py-2 text-sm text-brand-navy outline-none focus:border-brand-teal"
                        />
                      )}
                    </div>
                  </>
                );

                const estilo = 'border-b border-slate-50 px-6 py-5 last:border-0';

                return controle ? (
                  <PerguntaCondicional
                    key={q.id}
                    campoControle={`r:${controle.questionId}:${refAtual}`}
                    condicao={controle}
                    className={estilo}
                  >
                    {conteudo}
                  </PerguntaCondicional>
                ) : (
                  <li key={q.id} className={estilo}>
                    {conteudo}
                  </li>
                );
              })}
            </ol>
          </section>

          <div className="mt-5 flex items-center justify-between gap-3">
            {etapa > 1 ? (
              <Link
                href={`/responder/${taskId}?e=${etapa - 1}`}
                className="rounded-xl border border-brand-navy/10 bg-white px-4 py-2.5 text-sm font-semibold text-slate-500 transition-colors hover:border-brand-teal/40"
              >
                ← Voltar
              </Link>
            ) : (
              <span />
            )}
            <button
              formAction={salvarEtapa.bind(null, taskId)}
              className="rounded-xl bg-brand-teal px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-teal-hover"
            >
              {etapa === total ? 'Revisar respostas' : 'Continuar'}
            </button>
          </div>

          <p className="mt-3 text-center text-xs text-slate-400">
            Suas respostas ficam salvas a cada etapa. Pode sair e voltar depois.
          </p>
        </form>
      )}
    </div>
  );
}

/** Escala Likert ou NPS — botões grandes, bons de tocar no celular. */
function Escala({
  campo,
  cfg,
  atual,
  nps,
  exigir,
}: {
  campo: string;
  cfg: Config;
  atual?: { numerico?: number; naoSeAplica?: boolean };
  nps: boolean;
  exigir?: boolean;
}) {
  const min = cfg.min ?? (nps ? 0 : 1);
  const max = cfg.max ?? (nps ? 10 : 5);
  const valores = Array.from({ length: max - min + 1 }, (_, i) => min + i);

  return (
    <div className="flex flex-wrap gap-2">
      {valores.map((v) => (
        <label key={v} className="cursor-pointer">
          <input
            type="radio"
            name={campo}
            value={v}
            required={exigir}
            defaultChecked={atual?.numerico === v}
            className="peer sr-only"
          />
          <span
            className={`flex flex-col items-center justify-center rounded-xl border border-brand-navy/15 bg-white text-slate-600 peer-checked:border-brand-teal peer-checked:bg-brand-teal/10 peer-checked:font-semibold peer-checked:text-brand-teal-hover ${
              nps ? 'h-11 w-11 text-sm' : 'min-w-20 px-3 py-2'
            }`}
          >
            <span className={nps ? '' : 'text-xs font-semibold'}>{v}</span>
            {!nps && cfg.labels?.[String(v)] && (
              <span className="mt-0.5 text-[10px] leading-tight">{cfg.labels[String(v)]}</span>
            )}
          </span>
        </label>
      ))}

      {cfg.permiteNaoSeAplica && (
        <label className="cursor-pointer">
          <input
            type="radio"
            name={campo}
            value="__na__"
            defaultChecked={Boolean(atual?.naoSeAplica)}
            className="peer sr-only"
          />
          <span className="flex min-w-20 max-w-xs items-center justify-center rounded-xl border border-dashed border-brand-navy/20 bg-white px-3 py-2 text-center text-xs leading-tight text-slate-400 peer-checked:border-slate-400 peer-checked:bg-slate-100 peer-checked:font-semibold peer-checked:text-slate-600">
            {cfg.rotuloNaoSeAplica ?? 'Não se aplica'}
          </span>
        </label>
      )}
    </div>
  );
}

/**
 * Alternativas de escolha única ou múltipla.
 *
 * O valor enviado é `o:<id>`, nunca o rótulo: é o id que fica no banco, então
 * corrigir a redação de uma alternativa não desmente quem já respondeu.
 *
 * Escolha múltipla manda uma entrada por caixa marcada — e nada quando ninguém
 * marca, que é o esperado numa pergunta opcional.
 */
function Opcoes({
  campo,
  opcoes,
  multipla,
  marcadas,
  exigir,
}: {
  campo: string;
  opcoes: { id: string; rotulo: string }[];
  multipla: boolean;
  marcadas?: string[];
  exigir?: boolean;
}) {
  if (opcoes.length === 0) {
    return (
      <p className="text-xs text-brand-orange">
        Esta pergunta está sem alternativas cadastradas. Avise a CPA.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {opcoes.map((o) => (
        // O controle é o do navegador, visível, e não um círculo desenhado por
        // nós. A primeira versão escondia o input e desenhava a bolinha: o card
        // mudava de cor ao marcar, mas a bolinha continuava vazia, porque
        // `peer-checked:` só alcança IRMÃOS do input — nunca um neto. O aluno
        // via o card aceso e a bolinha apagada, e ficava sem saber se marcou.
        //
        // O nativo também traz de graça o que o desenho custava: foco de
        // teclado, leitor de tela e o comportamento esperado no celular.
        <label
          key={o.id}
          className="flex cursor-pointer items-center gap-3 rounded-xl border border-brand-navy/15 bg-white px-4 py-2.5 text-sm text-slate-600 transition-colors has-[:checked]:border-brand-teal has-[:checked]:bg-brand-teal/10 has-[:checked]:font-semibold has-[:checked]:text-brand-teal-hover has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-teal/40"
        >
          <input
            type={multipla ? 'checkbox' : 'radio'}
            name={campo}
            value={`o:${o.id}`}
            // Em multipla escolha o atributo exigiria ESTA caixa, e nao
            // "alguma": ali quem cobra e o servidor.
            required={exigir && !multipla}
            defaultChecked={marcadas?.includes(o.id)}
            className="h-4 w-4 shrink-0 accent-brand-teal"
          />
          {o.rotulo}
        </label>
      ))}
      {multipla && <p className="text-[11px] text-slate-400">Pode marcar mais de uma.</p>}
    </div>
  );
}

function Revisao({
  taskId,
  respondidas,
  total,
}: {
  taskId: string;
  respondidas: number;
  total: number;
}) {
  return (
    <form className="mt-6">
      <section className="relative overflow-hidden rounded-2xl border border-brand-navy/10 bg-white px-6 py-6">
        <div aria-hidden className="brand-rule absolute left-0 top-0 h-1 w-full" />
        <h1 className="font-brand text-xl font-bold tracking-tight text-brand-navy">
          Tudo pronto para enviar
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Você percorreu as {total} etapas e registrou {respondidas} respostas.
        </p>

        <div className="mt-5 rounded-xl bg-brand-light px-4 py-3 text-sm text-slate-600">
          <p className="font-semibold text-brand-navy">O envio é definitivo e anônimo.</p>
          <p className="mt-1">
            Depois de enviar, não é possível alterar. Nem a CPA nem a coordenação conseguem ligar
            estas respostas a você.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            formAction={enviar.bind(null, taskId)}
            className="rounded-xl bg-brand-teal px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-teal-hover"
          >
            Enviar avaliação
          </button>
          <Link
            href={`/responder/${taskId}?e=${total}`}
            className="text-sm font-semibold text-slate-500 hover:text-brand-teal"
          >
            ← Revisar a última etapa
          </Link>
        </div>
      </section>
    </form>
  );
}

function Aviso({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="mx-auto max-w-md px-6 py-20 text-center">
      <h1 className="font-brand text-xl font-bold text-brand-navy">{titulo}</h1>
      <p className="mt-2 text-sm text-slate-500">{texto}</p>
      <Link
        href="/minhas-avaliacoes"
        className="mt-6 inline-block rounded-xl bg-brand-teal px-5 py-2.5 text-sm font-semibold text-white"
      >
        Voltar
      </Link>
    </div>
  );
}
