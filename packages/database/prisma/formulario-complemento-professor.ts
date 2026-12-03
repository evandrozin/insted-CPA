/**
 * Formulário complementar — só o bloco "Avaliação individual do professor".
 *
 *   npm run db:formulario-complemento -- --periodo=<id>
 *   npm run homolog -- formulario-complemento --periodo=<id>
 *
 * Para quem JÁ concluiu a avaliação mas ficou sem avaliar algum professor
 * (o card dele não foi gerado). Reabrir a tarefa concluída apagaria o que a
 * pessoa enviou; em vez disso ela recebe uma tarefa NOVA, só com os professores
 * que faltaram — ver `GeradorDeAlvos.complementar`.
 *
 * O instrumento é uma CÓPIA do bloco de professor do formulário de aluno do
 * ciclo: mesmas perguntas, mesmas alternativas, mesmos pesos e a mesma ordem
 * do bloco. É isso que deixa a nota do professor comparável com a dos colegas.
 * O formulário entra no MESMO ciclo (PeriodForm), de modo que as respostas
 * aparecem no mesmo relatório e no mesmo CSV de resultados.
 *
 * Idempotente: rodar de novo reaproveita o que já existe. Publica a cópia
 * (congela o instrumento) e liga ao ciclo, mas não gera tarefa nenhuma — quem
 * gera é `npm run alvos -- complementar`.
 */
import { PrismaClient } from '@prisma/client';
import { publicarFormulario } from '../src/formularios.js';

const prisma = new PrismaClient();
const log = (m = '') => console.log(m);

const TITULO_BLOCO = 'Avaliação individual do professor';
const NOME = 'Complemento — Avaliação individual do professor (presencial)';

function opcoes(argv: string[]): Record<string, string> {
  const o: Record<string, string> = {};
  for (const a of argv) {
    const m = a.match(/^--([^=]+)=(.*)$/);
    if (m) o[m[1]] = m[2];
  }
  return o;
}

async function main() {
  const periodId = opcoes(process.argv.slice(2)).periodo;
  if (!periodId) throw new Error('Informe --periodo=<id do ciclo de graduação presencial>.');

  const periodo = await prisma.evaluationPeriod.findUnique({
    where: { id: periodId },
    select: {
      nome: true,
      formularios: {
        where: { publico: 'ALUNO' },
        select: {
          id: true,
          form: {
            select: {
              nome: true,
              blocos: {
                where: { titulo: TITULO_BLOCO },
                include: {
                  questoes: { orderBy: { ordem: 'asc' }, include: { opcoes: { orderBy: { ordem: 'asc' } } } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!periodo) throw new Error('Ciclo não encontrado.');

  const origens = periodo.formularios.filter((f) => f.form.blocos.length > 0);
  if (origens.length !== 1) {
    throw new Error(
      `Esperava 1 formulário de aluno com o bloco "${TITULO_BLOCO}" no ciclo "${periodo.nome}", ` +
        `achei ${origens.length}.`,
    );
  }
  const bloco = origens[0].form.blocos[0];
  log(`Ciclo: ${periodo.nome}`);
  log(`Origem: ${origens[0].form.nome} → bloco "${bloco.titulo}" (${bloco.questoes.length} questões)`);

  // Cópia do instrumento (uma vez só).
  let form = await prisma.formTemplate.findFirst({ where: { nome: NOME, versao: 1 } });
  if (!form) {
    form = await prisma.formTemplate.create({
      data: {
        nome: NOME,
        descricao:
          'Só os professores que o aluno ainda não avaliou. Mesmas perguntas do bloco de professor do formulário principal.',
        publico: 'ALUNO',
        blocos: {
          create: {
            titulo: bloco.titulo,
            descricao: bloco.descricao,
            ordem: bloco.ordem,
            targetType: bloco.targetType,
            repetivel: bloco.repetivel,
            targetFiltro: bloco.targetFiltro ?? undefined,
            obrigatorio: bloco.obrigatorio,
            questoes: {
              create: bloco.questoes.map((q) => ({
                enunciado: q.enunciado,
                ajuda: q.ajuda,
                tipo: q.tipo,
                ordem: q.ordem,
                obrigatoria: q.obrigatoria,
                config: q.config ?? undefined,
                peso: q.peso,
                condicao: q.condicao ?? undefined,
                ativa: q.ativa,
                opcoes: { create: q.opcoes.map((o) => ({ rotulo: o.rotulo, valor: o.valor, ordem: o.ordem })) },
              })),
            },
          },
        },
      },
    });
    log(`✅ Formulário criado: ${NOME}`);
  } else {
    log(`Formulário já existia: ${NOME}`);
  }

  if (form.status === 'RASCUNHO') {
    const r = await publicarFormulario(prisma, form.id);
    log(`✅ Publicado: ${r.blocos} bloco · ${r.questoes} questões`);
  }

  const ligado = await prisma.periodForm.findUnique({
    where: { periodId_formId: { periodId, formId: form.id } },
    select: { id: true },
  });
  const pf =
    ligado ??
    (await prisma.periodForm.create({
      data: { periodId, formId: form.id, publico: 'ALUNO' },
      select: { id: true },
    }));
  log(ligado ? 'Já ligado ao ciclo.' : '✅ Ligado ao ciclo.');

  log('');
  log(`   PeriodForm do complemento: ${pf.id}`);
  log('   Nenhuma tarefa foi gerada. Próximo passo:');
  log(`   npm run alvos -- complementar --periodo=${periodId} --form=${pf.id} --curso=<id> --simular`);
  log('');
}

main()
  .catch((e) => {
    console.error(`\n❌ ${e instanceof Error ? e.message : String(e)}\n`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
