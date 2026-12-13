/**
 * Proteção das atualizações otimistas contra respostas de leitura atrasadas.
 *
 * Problema: um GET disparado ANTES do clique pode chegar DEPOIS do POST e trazer o estado
 * antigo (ex.: tarefa sem foco), fazendo a UI piscar.
 *
 * Solução: toda leitura recebe um número de sequência (beginFetch). Cada tarefa com ação em
 * andamento guarda o patch otimista. O patch é reaplicado em qualquer resposta até que exista
 * uma leitura iniciada DEPOIS de a última ação da tarefa terminar; essa já reflete o servidor.
 */

interface OptimisticEntry {
  patch: Record<string, any>;
  inFlight: number;
  /** Leituras com sequência maior que este valor já enxergam o resultado no servidor. */
  settledAt: number | null;
}

let fetchSeq = 0;
const entries = new Map<number, OptimisticEntry>();
const lastAccepted = new Map<string, number>();

/** Chamar imediatamente antes de disparar uma leitura; guarde o número retornado. */
export function beginFetch(): number {
  fetchSeq += 1;
  return fetchSeq;
}

/**
 * Descarta respostas mais antigas que a última já aplicada para a mesma chave.
 * Retorna false quando a resposta deve ser ignorada.
 */
export function acceptResponse(key: string, seq: number): boolean {
  if (seq < (lastAccepted.get(key) ?? 0)) return false;
  lastAccepted.set(key, seq);
  return true;
}

/** Registra uma ação otimista em andamento para a tarefa (patches seguidos se acumulam). */
export function setOptimisticPatch(taskId: number, patch: Record<string, any>): void {
  const current = entries.get(taskId);
  entries.set(taskId, {
    patch: { ...(current?.patch ?? {}), ...patch },
    inFlight: (current?.inFlight ?? 0) + 1,
    settledAt: null,
  });
}

/** Chamar quando a requisição da ação terminar (com sucesso ou erro). */
export function settleOptimisticPatch(taskId: number): void {
  const entry = entries.get(taskId);
  if (!entry) return;
  entry.inFlight = Math.max(0, entry.inFlight - 1);
  if (entry.inFlight === 0) {
    entry.settledAt = fetchSeq;
  }
}

/** Reaplica o patch pendente sobre uma tarefa vinda da leitura `seq`. */
export function applyOptimistic<T extends Record<string, any>>(task: T, seq: number): T {
  if (!task || typeof task.id !== 'number') return task;
  const entry = entries.get(task.id);
  if (!entry) return task;

  if (entry.settledAt !== null && seq > entry.settledAt) {
    entries.delete(task.id);
    return task;
  }
  return { ...task, ...entry.patch };
}

// ---- Itens recém-criados ----
// Mesma regra dos patches: o item real (já com id do servidor) fica visível até chegar uma
// leitura iniciada DEPOIS de a criação terminar. Evita o card sumir e voltar quando um GET
// antigo responde sem ele.

const created = new Map<number, { task: Record<string, any>; settledAt: number }>();

/** Chamar quando o POST de criação responder com a tarefa real. */
export function trackCreated(task: Record<string, any>): void {
  if (!task || typeof task.id !== 'number') return;
  created.set(task.id, { task, settledAt: fetchSeq });
}

/** Esquecer um item criado (ex.: excluído antes da próxima leitura). */
export function forgetCreated(taskId: number): void {
  created.delete(taskId);
}

/**
 * Acrescenta à leitura `seq` os itens recém-criados que ela ainda não enxerga.
 * `houseId` restringe a um espaço (telas de Espaço).
 */
export function mergeCreated<T extends Record<string, any>>(tasks: T[], seq: number, houseId?: number): T[] {
  if (created.size === 0) return tasks;
  const ids = new Set(tasks.map((t) => t.id));
  const extra: T[] = [];
  created.forEach((entry, id) => {
    if (seq > entry.settledAt) {
      created.delete(id);
      return;
    }
    if (ids.has(id)) return;
    if (houseId !== undefined && Number(entry.task.house_id) !== houseId) return;
    extra.push(entry.task as T);
  });
  return extra.length > 0 ? [...tasks, ...extra] : tasks;
}

/** Somente para testes. */
export function __resetOptimisticForTests(): void {
  fetchSeq = 0;
  entries.clear();
  lastAccepted.clear();
  created.clear();
}
