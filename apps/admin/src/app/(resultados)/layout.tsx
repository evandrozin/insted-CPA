import Image from 'next/image';
import Link from 'next/link';
import { escopoAtual, ROTULO_VISAO, type Visao } from '@/lib/escopo';
import { sair } from '@/app/entrar/actions';

/**
 * Área de leitura dos resultados — fora do painel da CPA.
 *
 * Quem entra aqui (diretoria, coordenação, professor, aluno) não administra
 * nada: não passa por `exigirPainel` e não tem o menu lateral. Cada página
 * confere a própria visão com `exigirVisao`; a guarda do layout só impede
 * quem não tem sessão de ver o esqueleto.
 */
export const dynamic = 'force-dynamic';

/** Visões que já têm tela. As demais entram aqui conforme forem construídas. */
const PRONTAS: Visao[] = ['coordenacao'];

export default async function ResultadosLayout({ children }: { children: React.ReactNode }) {
  const escopo = await escopoAtual();
  const visoes = escopo.visoes.filter((v) => PRONTAS.includes(v));

  return (
    <div className="min-h-screen">
      <header className="border-b border-brand-navy/10 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4 lg:px-8">
          <div className="flex flex-wrap items-center gap-6">
            <Image
              src="/logo-insted.png"
              alt="Insted Centro Universitário"
              width={550}
              height={162}
              className="h-8 w-auto"
              priority
            />
            <nav aria-label="Resultados" className="flex flex-wrap gap-4 text-sm font-semibold">
              {visoes.map((v) => (
                <Link
                  key={v}
                  href={`/resultados/${v}`}
                  className="text-slate-500 hover:text-brand-teal-hover"
                >
                  {ROTULO_VISAO[v]}
                </Link>
              ))}
              <Link href="/minhas-avaliacoes" className="text-slate-400 hover:text-brand-teal-hover">
                Minhas avaliações
              </Link>
            </nav>
          </div>
          <form>
            <span className="mr-3 text-xs text-slate-500">{escopo.eu.nome}</span>
            <button
              formAction={sair}
              className="rounded-lg border border-brand-navy/10 bg-white px-3 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:border-brand-teal/40 hover:text-brand-teal-hover"
            >
              Sair
            </button>
          </form>
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}
