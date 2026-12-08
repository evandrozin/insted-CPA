-- Prazo próprio por formulário dentro de um ciclo (nulo = prazo do ciclo).
-- Só acrescenta uma coluna; nenhum dado existente é alterado.

ALTER TABLE "period_forms" ADD COLUMN "fechaEm" TIMESTAMP(3);
