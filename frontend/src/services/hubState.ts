import api from './api';
import { cache } from './cache';
import { applyPendingChecklist } from './syncQueue';
import { acceptResponse, applyOptimistic, beginFetch, mergeCreated } from './optimistic';

/**
 * Reaplica ações otimistas e checklist pendente sobre tarefas vindas do servidor e acrescenta
 * itens recém-criados que a leitura ainda não enxerga. `houseId` restringe a um espaço.
 */
export function reconcileTasks<T extends Record<string, any>>(
  tasks: T[] | unknown,
  seq: number,
  houseId?: number
): T[] {
  if (!Array.isArray(tasks)) return [];
  const reconciled = tasks.map((task) => applyPendingChecklist(applyOptimistic(task, seq)));
  return mergeCreated(reconciled, seq, houseId);
}

/**
 * Lê o estado agregado do Hub e atualiza os caches `meu_dia` e `houses_list`.
 * `accepted` é false quando uma leitura mais recente já foi aplicada (resposta atrasada).
 * As telas derivam tudo de `all_tasks`; os arrays legados do backend são ignorados.
 */
export async function fetchHubState(): Promise<{ data: any; accepted: boolean }> {
  const seq = beginFetch();
  const { data: raw } = await api.get('/hub/state');
  const data = { ...raw, all_tasks: reconcileTasks(raw?.all_tasks, seq) };

  const accepted = acceptResponse('hub_state', seq);
  if (accepted) {
    cache.set('meu_dia', data);
    if (Array.isArray(data.spaces)) cache.set('houses_list', data.spaces);
  }
  return { data, accepted };
}
