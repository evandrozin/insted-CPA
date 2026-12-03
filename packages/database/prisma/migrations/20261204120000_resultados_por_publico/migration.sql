-- Resultados por público: papéis de leitura e liberação escalonada.

-- Diretoria e coordenador só leem resultados; não entram no painel da CPA.
ALTER TYPE "Role" ADD VALUE 'DIRETORIA';
ALTER TYPE "Role" ADD VALUE 'COORDENADOR';

-- Cada público passa a ver o resultado a partir da sua data (nulo = não liberado).
ALTER TABLE "evaluation_periods"
  ADD COLUMN "liberaDiretoriaEm"   TIMESTAMP(3),
  ADD COLUMN "liberaCoordenacaoEm" TIMESTAMP(3),
  ADD COLUMN "liberaProfessoresEm" TIMESTAMP(3),
  ADD COLUMN "liberaAlunosEm"      TIMESTAMP(3);
