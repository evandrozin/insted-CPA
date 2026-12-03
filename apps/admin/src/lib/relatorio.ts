/**
 * Agregação dos resultados de um ciclo.
 *
 * SQL direto, não Prisma: são agrupamentos com média, contagem e distribuição
 * sobre centenas de milhares de linhas, e trazer isso para a memória do Node
 * para somar em JavaScript seria lento e frágil. O banco faz isso bem.
 *
 * Duas regras atravessam tudo aqui:
 *
 * 1. **Peso 0 não entra na média.** É como o sistema marca pergunta
 *    informativa — curso, turma, caracterização. Somá-las produziria um
 *    número sem significado.
 *
 * 2. **Alvo com poucas respostas não aparece.** O ciclo guarda o mínimo em
 *    `minimoRespostasExibicao` (padrão 5). Um professor avaliado por duas
 *    pessoas, numa turma de dois alunos, é identificável — a média seria a
 *    opinião de alguém com nome e sobrenome.
 *
 * Só respostas numéricas (escala e 0 a 10) entram em média. Escolha única e
 * múltipla não têm valor numérico: viram contagem por alternativa.
 */
import { prisma } from '@insted/database';
import { Prisma } from '@insted/database';

export type MediaPorBloco = {
  blockId: string;
  titulo: string;
  ordem: number;
  media: number | null;
  respostas: number;
  conjuntos: number;
};

export type EstatisticaDaPergunta = {
  questionId: string;
  blockId: string;
  enunciado: string;
  tipo: string;
  ordem: number;
  blocoOrdem: number;
  peso: number;
  media: number | null;
  respostas: number;
  naoSeAplica: number;
  /** { "1": 3, "2": 10 } — só para escala e 0 a 10. */
  distribuicao: Record<string, number>;
  /** Contagem por alternativa — só para escolha única e múltipla. */
  alternativas: { rotulo: string; total: number }[];
};

export type MediaPorAlvo = {
  refId: string;
  nome: string;
  detalhe: string | null;
  media: number | null;
  respostas: number;
  respondentes: number;
  /** Abaixo do mínimo do ciclo: existe, mas não pode ser exibido. */
  suprimido: boolean;
};

/**
 * Recorte de quem pede o resultado (ver `escopo.ts`). Sem filtro, é o ciclo todo
 * — o que a CPA vê.
 *
 * - `professorId`: só o que foi dito sobre esse professor.
 * - `cursoIds`: só os cursos informados. Para o professor avaliado, o curso é o da
 *   OFERTA (turma onde ele leciona) — `response_sets.courseId` não é preenchido nas
 *   respostas de aluno. Para o restante, é o curso de quem respondeu. Resposta de
 *   docente nunca entra: coordenador não lê o que o corpo docente disse.
 */
export type FiltroResultado = {
  cursoIds?: string[];
  professorId?: string;
  /**
   * Devolutiva do aluno: só o que alunos disseram sobre o que NÃO é professor
   * (instituição, infraestrutura, coordenação, curso...). Nenhum professor
   * entra, nem somado — num curso com poucos docentes a média já os identifica.
   */
  semProfessor?: boolean;
};

function recorte(f: FiltroResultado = {}): Prisma.Sql {
  const partes: Prisma.Sql[] = [];
  if (f.semProfessor) {
    partes.push(
      Prisma.sql`AND rs."respondentRole" = 'ALUNO' AND rs."targetType" <> 'PROFESSOR_DISCIPLINA'`,
    );
  }
  if (f.professorId) {
    partes.push(
      Prisma.sql`AND rs."teacherId" = ${f.professorId} AND rs."targetType" = 'PROFESSOR_DISCIPLINA'`,
    );
  }
  if (f.cursoIds) {
    if (f.cursoIds.length === 0) {
      partes.push(Prisma.sql`AND false`);
    } else {
      partes.push(Prisma.sql`AND rs."respondentRole" = 'ALUNO' AND (
        (rs."targetType" = 'PROFESSOR_DISCIPLINA' AND rs."targetRefId" IN (
           SELECT ta.id FROM teaching_assignments ta
             JOIN school_classes sc ON sc.id = ta."classId"
            WHERE sc."courseId" IN (${Prisma.join(f.cursoIds)})))
        OR (rs."targetType" <> 'PROFESSOR_DISCIPLINA'
            AND rs."respondentCourseId" IN (${Prisma.join(f.cursoIds)}))
      )`);
    }
  }
  return partes.length > 0 ? Prisma.join(partes, ' ') : Prisma.empty;
}

/** Respostas que entram em média: numéricas, com peso, e não "não se aplica". */
const NUMERICAS = Prisma.sql`
  a."valorNumerico" IS NOT NULL
  AND a."naoSeAplica" = false
  AND q.peso > 0
`;

export async function mediasPorBloco(
  periodId: string,
  filtro: FiltroResultado = {},
): Promise<MediaPorBloco[]> {
  return prisma.$queryRaw<MediaPorBloco[]>`
    SELECT b.id                                   AS "blockId",
           b.titulo                               AS titulo,
           b.ordem                                AS ordem,
           ROUND(AVG(a."valorNumerico") FILTER (WHERE ${NUMERICAS})::numeric, 2)::float8 AS media,
           COUNT(a.id) FILTER (WHERE ${NUMERICAS})::int AS respostas,
           COUNT(DISTINCT rs.id)::int             AS conjuntos
      FROM response_sets rs
      JOIN question_blocks b ON b.id = rs."blockId"
      JOIN answers a         ON a."responseSetId" = rs.id
      JOIN questions q       ON q.id = a."questionId"
     WHERE rs."periodId" = ${periodId} ${recorte(filtro)}
     GROUP BY b.id, b.titulo, b.ordem
     ORDER BY b.ordem
  `;
}

export async function estatisticasPorPergunta(
  periodId: string,
  filtro: FiltroResultado = {},
): Promise<EstatisticaDaPergunta[]> {
  const base = await prisma.$queryRaw<
    Omit<EstatisticaDaPergunta, 'distribuicao' | 'alternativas'>[]
  >`
    SELECT q.id                                   AS "questionId",
           b.id                                   AS "blockId",
           q.enunciado                            AS enunciado,
           q.tipo::text                           AS tipo,
           q.ordem                                AS ordem,
           b.ordem                                AS "blocoOrdem",
           q.peso::float8                         AS peso,
           ROUND(AVG(a."valorNumerico") FILTER (WHERE ${NUMERICAS})::numeric, 2)::float8 AS media,
           COUNT(a.id) FILTER (WHERE a."naoSeAplica" = false)::int AS respostas,
           COUNT(a.id) FILTER (WHERE a."naoSeAplica" = true)::int  AS "naoSeAplica"
      FROM answers a
      JOIN response_sets rs ON rs.id = a."responseSetId"
      JOIN questions q      ON q.id = a."questionId"
      JOIN question_blocks b ON b.id = q."blockId"
     WHERE rs."periodId" = ${periodId} ${recorte(filtro)}
     GROUP BY q.id, b.id, q.enunciado, q.tipo, q.ordem, b.ordem, q.peso
     ORDER BY b.ordem, q.ordem
  `;

  const [distribuicoes, alternativas] = await Promise.all([
    prisma.$queryRaw<{ questionId: string; valor: number; total: number }[]>`
      SELECT a."questionId" AS "questionId",
             a."valorNumerico" AS valor,
             COUNT(*)::int     AS total
        FROM answers a
        JOIN response_sets rs ON rs.id = a."responseSetId"
       WHERE rs."periodId" = ${periodId} ${recorte(filtro)}
         AND a."valorNumerico" IS NOT NULL
       GROUP BY a."questionId", a."valorNumerico"
    `,
    prisma.$queryRaw<{ questionId: string; rotulo: string; total: number }[]>`
      SELECT a."questionId" AS "questionId",
             o.rotulo        AS rotulo,
             COUNT(*)::int   AS total
        FROM answer_options ao
        JOIN answers a         ON a.id = ao."answerId"
        JOIN response_sets rs  ON rs.id = a."responseSetId"
        JOIN question_options o ON o.id = ao."optionId"
       WHERE rs."periodId" = ${periodId} ${recorte(filtro)}
       GROUP BY a."questionId", o.rotulo, o.ordem
       ORDER BY o.ordem
    `,
  ]);

  return base.map((q) => ({
    ...q,
    distribuicao: Object.fromEntries(
      distribuicoes
        .filter((d) => d.questionId === q.questionId)
        .map((d) => [String(d.valor), d.total]),
    ),
    alternativas: alternativas
      .filter((a) => a.questionId === q.questionId)
      .map((a) => ({ rotulo: a.rotulo, total: a.total })),
  }));
}

/**
 * Média por professor avaliado.
 *
 * `respondentes` conta conjuntos de resposta, não respostas: um professor
 * avaliado por 3 pessoas em 11 itens tem 33 respostas e 3 respondentes — e é o
 * 3 que decide se pode aparecer.
 */
export async function mediasPorProfessor(
  periodId: string,
  minimo: number,
  filtro: FiltroResultado = {},
  /** Põe, ao lado do nome, os cursos em que o professor foi avaliado no ciclo. */
  comCursos = false,
): Promise<MediaPorAlvo[]> {
  const linhas = await prisma.$queryRaw<Omit<MediaPorAlvo, 'suprimido'>[]>`
    SELECT rs."teacherId"                         AS "refId",
           u.nome                                 AS nome,
           ${
             comCursos
               ? Prisma.sql`(SELECT string_agg(DISTINCT c2.nome, ', ' ORDER BY c2.nome)
                  FROM response_sets rs2
                  JOIN teaching_assignments ta2 ON ta2.id = rs2."targetRefId"
                  JOIN school_classes sc2 ON sc2.id = ta2."classId"
                  JOIN courses c2 ON c2.id = sc2."courseId"
                 WHERE rs2."periodId" = ${periodId}
                   AND rs2."teacherId" = rs."teacherId"
                   AND rs2."targetType" = 'PROFESSOR_DISCIPLINA')`
               : Prisma.sql`NULL::text`
           }                                      AS detalhe,
           ROUND(AVG(a."valorNumerico") FILTER (WHERE ${NUMERICAS})::numeric, 2)::float8 AS media,
           COUNT(a.id) FILTER (WHERE ${NUMERICAS})::int AS respostas,
           COUNT(DISTINCT rs.id)::int             AS respondentes
      FROM response_sets rs
      JOIN users u     ON u.id = rs."teacherId"
      JOIN answers a   ON a."responseSetId" = rs.id
      JOIN questions q ON q.id = a."questionId"
     WHERE rs."periodId" = ${periodId} ${recorte(filtro)}
       AND rs."teacherId" IS NOT NULL
     GROUP BY rs."teacherId", u.nome
     ORDER BY u.nome
  `;

  return linhas.map((l) => ({ ...l, suprimido: l.respondentes < minimo }));
}

/** Média por curso de quem respondeu — o recorte que a CPA mais usa. */
export async function mediasPorCurso(
  periodId: string,
  minimo: number,
  filtro: FiltroResultado = {},
): Promise<MediaPorAlvo[]> {
  const linhas = await prisma.$queryRaw<Omit<MediaPorAlvo, 'suprimido'>[]>`
    SELECT c.id                                   AS "refId",
           c.nome                                 AS nome,
           -- codigo, e não uma sigla: é o identificador curto que vem do
           -- JACAD e o que a coordenação reconhece nas listas.
           c.codigo                               AS detalhe,
           ROUND(AVG(a."valorNumerico") FILTER (WHERE ${NUMERICAS})::numeric, 2)::float8 AS media,
           COUNT(a.id) FILTER (WHERE ${NUMERICAS})::int AS respostas,
           COUNT(DISTINCT rs.id)::int             AS respondentes
      FROM response_sets rs
      JOIN courses c   ON c.id = rs."respondentCourseId"
      JOIN answers a   ON a."responseSetId" = rs.id
      JOIN questions q ON q.id = a."questionId"
     WHERE rs."periodId" = ${periodId} ${recorte(filtro)}
     GROUP BY c.id, c.nome, c.codigo
     ORDER BY c.nome
  `;

  return linhas.map((l) => ({ ...l, suprimido: l.respondentes < minimo }));
}

/**
 * Média por disciplina e turma de UM professor — o que ele enxerga na própria
 * tela. `refId` é a oferta (TeachingAssignment); `detalhe` diz curso e turma.
 * Oferta com menos respondentes que o mínimo vem marcada como suprimida.
 */
export async function mediasPorOferta(
  periodId: string,
  minimo: number,
  professorId: string,
): Promise<MediaPorAlvo[]> {
  const linhas = await prisma.$queryRaw<Omit<MediaPorAlvo, 'suprimido'>[]>`
    SELECT ta.id                                  AS "refId",
           s.nome                                 AS nome,
           c.nome || ' · ' || sc.codigo           AS detalhe,
           ROUND(AVG(a."valorNumerico") FILTER (WHERE ${NUMERICAS})::numeric, 2)::float8 AS media,
           COUNT(a.id) FILTER (WHERE ${NUMERICAS})::int AS respostas,
           COUNT(DISTINCT rs.id)::int             AS respondentes
      FROM response_sets rs
      JOIN teaching_assignments ta ON ta.id = rs."targetRefId"
      JOIN subjects s       ON s.id = ta."subjectId"
      JOIN school_classes sc ON sc.id = ta."classId"
      JOIN courses c        ON c.id = sc."courseId"
      JOIN answers a        ON a."responseSetId" = rs.id
      JOIN questions q      ON q.id = a."questionId"
     WHERE rs."periodId" = ${periodId} ${recorte({ professorId })}
     GROUP BY ta.id, s.nome, c.nome, sc.codigo
     ORDER BY s.nome, c.nome, sc.codigo
  `;
  return linhas.map((l) => ({ ...l, suprimido: l.respondentes < minimo }));
}

/**
 * Nº de respostas e de pessoas num conjunto de blocos. Pessoas é o do bloco com
 * mais conjuntos (cada pessoa gera um conjunto por bloco não repetível) — o que
 * decide se o recorte tem gente suficiente para ser mostrado. Não há "média
 * geral": as perguntas têm escalas diferentes e a média única não significaria nada.
 */
export function resumoDosBlocos(blocos: MediaPorBloco[]): { respostas: number; pessoas: number } {
  return {
    respostas: blocos.reduce((t, b) => t + b.respostas, 0),
    pessoas: blocos.reduce((m, b) => Math.max(m, b.conjuntos), 0),
  };
}

/** Média de TODOS os professores no recorte — a régua que o professor vê ao lado da dele. */
export async function mediaDosProfessores(
  periodId: string,
  filtro: FiltroResultado = {},
): Promise<{ media: number | null; respondentes: number }> {
  const [r] = await prisma.$queryRaw<{ media: number | null; respondentes: number }[]>`
    SELECT ROUND(AVG(a."valorNumerico") FILTER (WHERE ${NUMERICAS})::numeric, 2)::float8 AS media,
           COUNT(DISTINCT rs.id)::int AS respondentes
      FROM response_sets rs
      JOIN answers a   ON a."responseSetId" = rs.id
      JOIN questions q ON q.id = a."questionId"
     WHERE rs."periodId" = ${periodId}
       AND rs."targetType" = 'PROFESSOR_DISCIPLINA'
       AND rs."respondentRole" = 'ALUNO'
       ${recorte(filtro)}
  `;
  return r ?? { media: null, respondentes: 0 };
}

/** Cursos em que o professor foi avaliado neste ciclo (o curso da oferta). */
export async function cursosDoProfessor(
  periodId: string,
  professorId: string,
): Promise<{ id: string; nome: string }[]> {
  return prisma.$queryRaw<{ id: string; nome: string }[]>`
    SELECT DISTINCT c.id AS id, c.nome AS nome
      FROM response_sets rs
      JOIN teaching_assignments ta ON ta.id = rs."targetRefId"
      JOIN school_classes sc ON sc.id = ta."classId"
      JOIN courses c ON c.id = sc."courseId"
     WHERE rs."periodId" = ${periodId} ${recorte({ professorId })}
     ORDER BY c.nome
  `;
}

export type ComentariosPorPergunta = { pergunta: string; textos: string[] }[];

/**
 * Comentários aprovados que a coordenação lê: os dos alunos dos cursos dela.
 *
 * - `professores`: os que falam de um professor, agrupados por ele (ordem
 *   alfabética) e depois por pergunta. Só entram professores de `visiveis` — os
 *   que já passaram do mínimo de respondentes; o comentário de quem teve duas
 *   avaliações aponta para duas pessoas.
 * - `gerais`: os que falam do curso, da coordenação, da instituição.
 *
 * Sem data, sem turma, sem ordem de envio (a ordem é a do identificador). Só passa
 * o que a moderação aprovou: texto livre é onde mais fácil se reconhece alguém.
 */
export async function comentariosDaCoordenacao(
  periodId: string,
  cursoIds: string[],
  visiveis: Set<string>,
): Promise<{
  professores: { refId: string; nome: string; comentarios: ComentariosPorPergunta }[];
  gerais: ComentariosPorPergunta;
}> {
  const linhas = await prisma.$queryRaw<
    {
      texto: string;
      pergunta: string;
      ordem: number;
      blocoOrdem: number;
      teacherId: string | null;
      nome: string | null;
    }[]
  >`
    SELECT a."valorTexto" AS texto,
           q.enunciado    AS pergunta,
           q.ordem        AS ordem,
           b.ordem        AS "blocoOrdem",
           rs."teacherId" AS "teacherId",
           u.nome         AS nome
      FROM answers a
      JOIN response_sets rs  ON rs.id = a."responseSetId"
      JOIN questions q       ON q.id = a."questionId"
      JOIN question_blocks b ON b.id = q."blockId"
      LEFT JOIN users u      ON u.id = rs."teacherId"
     WHERE rs."periodId" = ${periodId} ${recorte({ cursoIds })}
       AND q.tipo = 'TEXTO_LIVRE'
       AND a.moderacao = 'APROVADO'
       AND a."valorTexto" IS NOT NULL
     ORDER BY a.id
  `;

  const agrupar = (itens: typeof linhas): ComentariosPorPergunta => {
    const m = new Map<string, { ordem: number; textos: string[] }>();
    for (const l of itens) {
      const t = l.texto.trim();
      if (!t) continue;
      const g = m.get(l.pergunta) ?? { ordem: l.blocoOrdem * 1000 + l.ordem, textos: [] };
      g.textos.push(t);
      m.set(l.pergunta, g);
    }
    return [...m.entries()]
      .sort((x, y) => x[1].ordem - y[1].ordem)
      .map(([pergunta, g]) => ({ pergunta, textos: g.textos }));
  };

  const doProfessor = linhas.filter((l) => l.teacherId !== null);
  const porProfessor = new Map<string, typeof linhas>();
  for (const l of doProfessor) {
    if (!visiveis.has(l.teacherId!)) continue;
    porProfessor.set(l.teacherId!, [...(porProfessor.get(l.teacherId!) ?? []), l]);
  }

  return {
    professores: [...porProfessor.entries()]
      .map(([refId, ls]) => ({ refId, nome: ls[0].nome ?? '', comentarios: agrupar(ls) }))
      .filter((p) => p.comentarios.length > 0)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    gerais: agrupar(linhas.filter((l) => l.teacherId === null)),
  };
}

/**
 * Comentários aprovados na moderação sobre UM professor, agrupados por pergunta.
 *
 * Sem data, sem turma, sem ordem de envio: a ordem é a do identificador, que não
 * guarda relação com quem respondeu primeiro. Texto livre é o campo em que mais
 * facilmente se reconhece alguém — por isso só passa o que foi moderado.
 */
export async function comentariosDoProfessor(
  periodId: string,
  professorId: string,
): Promise<{ pergunta: string; textos: string[] }[]> {
  const linhas = await prisma.answer.findMany({
    where: {
      responseSet: { periodId, teacherId: professorId, targetType: 'PROFESSOR_DISCIPLINA' },
      question: { tipo: 'TEXTO_LIVRE' },
      moderacao: 'APROVADO',
      valorTexto: { not: null },
    },
    select: { id: true, valorTexto: true, question: { select: { enunciado: true, ordem: true } } },
    orderBy: { id: 'asc' },
  });

  const porPergunta = new Map<string, { ordem: number; textos: string[] }>();
  for (const l of linhas) {
    const texto = l.valorTexto?.trim();
    if (!texto) continue;
    const g = porPergunta.get(l.question.enunciado) ?? { ordem: l.question.ordem, textos: [] };
    g.textos.push(texto);
    porPergunta.set(l.question.enunciado, g);
  }
  return [...porPergunta.entries()]
    .sort((a, b) => a[1].ordem - b[1].ordem)
    .map(([pergunta, g]) => ({ pergunta, textos: g.textos }));
}
