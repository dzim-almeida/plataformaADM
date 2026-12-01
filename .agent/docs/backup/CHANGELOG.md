# Backup — Histórico de alterações

## 2026-12-01 — BKP-02 Domínio, portas e casos de uso

**Módulos afetados:** backup
**Onde:** apps/api

### Adicionado
- `apps/api/src/modulos/backup/dominio/`: ciclo semanal, direito ao backup (com o trial da LIC-05), servidor atual, decisão do envio na ordem do legado, chave no bucket, corte da corrente no primeiro buraco, situação no painel, os 20 erros com o texto exato do legado e as constantes da regra.
- 6 portas (`BackupRepositorio`, `LicencasDoBackup`, `ArmazenamentoNaNuvem`, `RegistroDeAuditoria`, `Relogio`, `Diario`) e `OpcoesDoBackup`.
- 8 casos de uso das rotas (`ConferirMaquina`, `ConsultarStatus`, `SolicitarEnvio`, `ConfirmarEnvio`, `SolicitarRestauracao`, `MontarPainel`, `ListarEventos`, `BaixarPeloSuporte`) e 5 tarefas (`FecharEnviosPendurados`, `VerificarIntegridade`, `RotacionarCiclos`, `AplicarRetencao`, `RemoverOrfaos`), com modo `simular`.
- Portas em memória e 71 testes de unidade (sem banco).

### Decisões
- Checagem do bucket no mesmo ponto em que o legado lançava; retenção com a mesma consulta do legado; tarefas sem bucket registram no diário (nota de revisão 1 da spec).
- Os dois logs da restauração do legado ficaram de fora (sem porta de log fora das tarefas).

## 2026-12-01 — Planejamento da série

**Módulos afetados:** backup
**Onde:** `.agent/` (só documentação)

### Adicionado
- Acordo de decisões (`ACORDO.md`), 9 specs no backlog, índice e roteiro de implementação.
