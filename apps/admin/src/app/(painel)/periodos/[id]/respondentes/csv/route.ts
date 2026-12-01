/**
 * Lista nominal de respondentes em CSV.
 *
 *   /periodos/<id>/respondentes/csv?status=PENDENTE&q=
 *
 * Serve à cobrança: quem vai disparar o aviso precisa de nome, matrícula e
 * e-mail numa planilha, não de uma tela paginada de 25 em 25.
 *
 * Exporta QUEM respondeu, nunca O QUE foi respondido — são tabelas
 * diferentes, sem chave entre elas, e é essa separação que sustenta o
 * anonimato. Ainda assim é dado pessoal de centenas de pessoas: o arquivo é
 * da CPA, não para circular.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@insted/database';
import { exigirPainel } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

/** Escapa um campo de CSV: aspas dobradas e o todo entre aspas. */
function campo(v: string | null | undefined): string {
  const t = (v ?? '').replace(/"/g, '""');
  return `"${t}"`;
}

/**
 * E-mail para divulgação: só as duas primeiras letras do nome da caixa e o
 * domínio (`jo***@insted.edu.br`). Basta para a pessoa se reconhecer na lista
 * sem entregar o endereço a quem a lê. O sufixo `+tec` das contas duplicadas
 * também some, porque nada além das duas letras é mantido.
 */
function emailParaDivulgacao(email: string): string {
  if (email.endsWith('@sem-email.insted.local')) return 'SEM E-MAIL';
  const arroba = email.lastIndexOf('@');
  if (arroba < 1) return '***';
  const caixa = email.slice(0, arroba);
  return `${caixa.slice(0, caixa.length > 3 ? 2 : 1)}***${email.slice(arroba)}`;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  await exigirPainel();
  const { id } = await params;

  const sp = req.nextUrl.searchParams;
  const status = sp.get('status') ?? 'TODOS';
  const q = (sp.get('q') ?? '').trim();

  const ciclo = await prisma.evaluationPeriod.findUnique({
    where: { id },
    select: { nome: true, ano: true },
  });
  if (!ciclo) return new NextResponse('Ciclo não encontrado.', { status: 404 });

  const tarefas = await prisma.evaluationTask.findMany({
    where: {
      periodId: id,
      // "Todos" não traz os retirados: eles têm aba própria na tela, e o CSV
      // segue a mesma regra para a planilha bater com o que se vê.
      ...(status === 'TODOS'
        ? { status: { not: 'DISPENSADA' as const } }
        : { status: status as 'CONCLUIDA' | 'PENDENTE' | 'DISPENSADA' }),
      ...(q
        ? {
            respondent: {
              OR: [
                { nome: { contains: q, mode: 'insensitive' as const } },
                { matricula: { contains: q, mode: 'insensitive' as const } },
              ],
            },
          }
        : {}),
    },
    orderBy: { respondent: { nome: 'asc' } },
    select: {
      status: true,
      concluidaEm: true,
      respondent: {
        select: { nome: true, matricula: true, email: true, role: true },
      },
      _count: { select: { alvos: true } },
    },
  });

  const linhas = [
    // "E-mail" é o endereço real, para a cobrança: oculte a coluna antes de
    // divulgar. "E-mail (divulgação)" vem por último para não deslocar as
    // colunas que quem já usa o arquivo conhece.
    [
      'Matrícula',
      'Nome',
      'E-mail',
      'Perfil',
      'Situação',
      'Cards',
      'Enviado em',
      'E-mail (divulgação)',
    ]
      .map(campo)
      .join(';'),
    ...tarefas.map((t) =>
      [
        campo(t.respondent.matricula),
        campo(t.respondent.nome),
        // Endereço provisório não serve para aviso: quem for cobrar precisa
        // ver isso na planilha, não descobrir pelo e-mail que volta.
        campo(
          t.respondent.email.endsWith('@sem-email.insted.local')
            ? 'SEM E-MAIL'
            : t.respondent.email,
        ),
        campo(t.respondent.role),
        campo(
          t.status === 'CONCLUIDA'
            ? 'Respondeu'
            : t.status === 'DISPENSADA'
              ? 'Retirado do ciclo'
              : 'Não respondeu',
        ),
        campo(String(t._count.alvos)),
        campo(t.concluidaEm ? t.concluidaEm.toLocaleString('pt-BR') : ''),
        campo(emailParaDivulgacao(t.respondent.email)),
      ].join(';'),
    ),
  ];

  // BOM para o Excel abrir com acento certo; ponto e vírgula porque é o
  // separador que o Excel em português espera.
  const csv = '﻿' + linhas.join('\r\n') + '\r\n';

  const rotulo = status === 'TODOS' ? 'todos' : status.toLowerCase();
  const arquivo = `respondentes-${ciclo.ano}-${rotulo}.csv`;

  return new NextResponse(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${arquivo}"`,
      'cache-control': 'no-store',
    },
  });
}
