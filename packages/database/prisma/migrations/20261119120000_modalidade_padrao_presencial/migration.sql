-- Presencial passa a ser a modalidade padrão da oferta.
--
-- Decisão da CPA: nenhuma oferta fica sem modalidade. Antes, oferta em branco
-- (NAO_INFORMADA) não casava com os blocos filtrados e o professor ficava sem card
-- — e fora do relatório.

-- Novas ofertas nascem presenciais.
ALTER TABLE "teaching_assignments" ALTER COLUMN "modalidade" SET DEFAULT 'PRESENCIAL';

-- As que estão em branco viram presenciais. Não toca em tarefa nem em resposta de
-- ninguém: a modalidade só é lida quando os cards são gerados; quem já tem cards
-- continua com eles. `edicaoManual` fica como está, para a importação do JACAD
-- continuar podendo atualizar estas ofertas.
UPDATE "teaching_assignments" SET "modalidade" = 'PRESENCIAL' WHERE "modalidade" = 'NAO_INFORMADA';
