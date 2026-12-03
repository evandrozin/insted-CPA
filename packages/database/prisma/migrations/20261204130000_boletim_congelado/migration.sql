-- Boletim fixo: números de diretoria e alunos fotografados na liberação.
-- Só cria uma tabela nova; nenhum dado existente é alterado.

CREATE TABLE "resultados_congelados" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "visao" TEXT NOT NULL,
    "chave" TEXT NOT NULL DEFAULT '',
    "dados" JSONB NOT NULL,
    "geradoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resultados_congelados_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "resultados_congelados_periodId_visao_chave_key" ON "resultados_congelados"("periodId", "visao", "chave");

ALTER TABLE "resultados_congelados" ADD CONSTRAINT "resultados_congelados_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "evaluation_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;
