/**
 * Quem pode ver qual resultado.
 *
 * Os resultados têm quatro públicos fora da CPA, e cada um enxerga só o que lhe
 * cabe:
 *
 *   diretoria    toda a instituição, por professor
 *   coordenacao  só os cursos que coordena (visão geral + uma por curso)
 *   professor    só as próprias notas
 *   aluno        devolutiva por curso, sem nome de professor
 *
 * Duas regras valem para todos:
 *
 * 1. **O recorte é decidido aqui, no servidor.** A tela nunca recebe o dado e o
 *    esconde: ela recebe só o que o escopo permite. É o que impede um
 *    coordenador de ver outro curso trocando o endereço.
 *
 * 2. **A abertura é escalonada.** Cada público tem a própria data de liberação no
 *    ciclo (`libera*Em`), e o ciclo precisa estar ENCERRADO ou PUBLICADO. Quem
 *    administra a avaliação (ADMIN/GESTOR) vê sempre — é como a CPA confere a
 *    tela antes de liberar.
 *
 * O papel NÃO é a fonte da visão de coordenação. Quem coordena e também é
 * professor entra como PROFESSOR e ganha a coordenação por `Course.coordenadorId`.
 */
import { redirect } from 'next/navigation';
import { prisma } from '@insted/database';
import { PAPEIS_PAINEL, respondenteAtual, type Respondente } from '@/lib/sessao';

export type Visao = 'diretoria' | 'coordenacao' | 'professor' | 'aluno';

/** Visões que já têm tela. As demais entram aqui conforme forem construídas. */
export const VISOES_PRONTAS: Visao[] = ['diretoria', 'coordenacao', 'professor', 'aluno'];

export const ROTULO_VISAO: Record<Visao, string> = {
  diretoria: 'Diretoria',
  coordenacao: 'Coordenação',
  professor: 'Meus resultados',
  aluno: 'Devolutiva',
};

type CampoLiberacao =
  | 'liberaDiretoriaEm'
  | 'liberaCoordenacaoEm'
  | 'liberaProfessoresEm'
  | 'liberaAlunosEm';

const CAMPO: Record<Visao, CampoLiberacao> = {
  diretoria: 'liberaDiretoriaEm',
  coordenacao: 'liberaCoordenacaoEm',
  professor: 'liberaProfessoresEm',
  aluno: 'liberaAlunosEm',
};

export type CursoCoordenado = { id: string; nome: string; codigo: string };

export type Escopo = {
  eu: Respondente;
  /** CPA (ADMIN/GESTOR): vê todas as visões, liberadas ou não. */
  cpa: boolean;
  visoes: Visao[];
  /** Cursos que o usuário coordena (vazio se não coordena). */
  cursos: CursoCoordenado[];
};

/** O ciclo já pode ser lido por este público? */
export function liberado(
  ciclo: { status: string } & Partial<Record<CampoLiberacao, Date | null>>,
  visao: Visao,
  agora = new Date(),
): boolean {
  if (ciclo.status !== 'ENCERRADO' && ciclo.status !== 'PUBLICADO') return false;
  const data = ciclo[CAMPO[visao]];
  return Boolean(data) && data!.getTime() <= agora.getTime();
}

/** Lê o escopo do usuário logado. Sem sessão, manda para o login. */
export async function escopoAtual(): Promise<Escopo> {
  const eu = await respondenteAtual();
  if (!eu) redirect('/entrar?erro=' + encodeURIComponent('Entre para ver os resultados.'));
  if (eu.senhaProvisoria) redirect('/trocar-senha');

  const cpa = PAPEIS_PAINEL.has(eu.role);

  const cursos = await prisma.course.findMany({
    where: { coordenadorId: eu.id },
    select: { id: true, nome: true, codigo: true },
    orderBy: { nome: 'asc' },
  });

  const visoes: Visao[] = [];
  if (cpa || eu.role === 'DIRETORIA') visoes.push('diretoria');
  if (cpa || cursos.length > 0) visoes.push('coordenacao');
  if (cpa || eu.role === 'PROFESSOR') visoes.push('professor');
  if (cpa || eu.role === 'ALUNO') visoes.push('aluno');

  return { eu, cpa, visoes, cursos };
}

/** Ciclos que este usuário pode ler nesta visão, do mais recente para o mais antigo. */
export async function ciclosDaVisao(escopo: Escopo, visao: Visao) {
  // A CPA também vê o ciclo ABERTO: confere a tela sem precisar encerrar, que é
  // irreversível. Os demais públicos continuam presos a `liberado`.
  const ciclos = await prisma.evaluationPeriod.findMany({
    where: { status: { in: escopo.cpa ? ['ABERTO', 'ENCERRADO', 'PUBLICADO'] : ['ENCERRADO', 'PUBLICADO'] } },
    orderBy: [{ ano: 'desc' }, { criadoEm: 'desc' }],
    select: {
      id: true,
      nome: true,
      ano: true,
      status: true,
      minimoRespostasExibicao: true,
      liberaDiretoriaEm: true,
      liberaCoordenacaoEm: true,
      liberaProfessoresEm: true,
      liberaAlunosEm: true,
    },
  });
  return escopo.cpa ? ciclos : ciclos.filter((c) => liberado(c, visao));
}

/**
 * Exige a visão. Quem não a tem volta para o próprio lugar, sem aviso do que
 * existe: o redirecionamento não ensina a procurar o que não é seu.
 */
export async function exigirVisao(visao: Visao): Promise<Escopo> {
  const escopo = await escopoAtual();
  if (!escopo.visoes.includes(visao)) redirect('/minhas-avaliacoes');
  return escopo;
}

/**
 * Cursos que a visão de coordenação cobre. A CPA, que não coordena nada, vê todos
 * — é a pré-visualização de como cada coordenador vai enxergar a tela.
 */
export async function cursosDaCoordenacao(escopo: Escopo): Promise<CursoCoordenado[]> {
  if (!escopo.cpa) return escopo.cursos;
  return prisma.course.findMany({
    select: { id: true, nome: true, codigo: true },
    orderBy: { nome: 'asc' },
  });
}

/**
 * Há algum resultado liberado para esta pessoa? Decide se "Minhas avaliações"
 * mostra a porta para `/resultados`. Só conta as visões que já têm tela.
 */
export async function temResultadoLiberado(eu: Respondente): Promise<boolean> {
  if (PAPEIS_PAINEL.has(eu.role)) return false; // a CPA tem o painel
  const cursos = await prisma.course.count({ where: { coordenadorId: eu.id } });
  const visoes: Visao[] = [];
  if (eu.role === 'DIRETORIA') visoes.push('diretoria');
  if (cursos > 0) visoes.push('coordenacao');
  if (eu.role === 'PROFESSOR') visoes.push('professor');
  if (eu.role === 'ALUNO') visoes.push('aluno');
  if (visoes.length === 0) return false;

  const ciclos = await prisma.evaluationPeriod.findMany({
    where: { status: { in: ['ENCERRADO', 'PUBLICADO'] } },
    select: {
      status: true,
      liberaDiretoriaEm: true,
      liberaCoordenacaoEm: true,
      liberaProfessoresEm: true,
      liberaAlunosEm: true,
    },
  });
  return ciclos.some((c) => visoes.some((v) => liberado(c, v)));
}
