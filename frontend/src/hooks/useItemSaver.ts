import { useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { runTaskAction } from '../services/syncQueue';
import { settleOptimisticPatch, trackCreated } from '../services/optimistic';
import { showToast } from '../services/toast';

type ItemId = number | string;

interface ItemSaverOptions {
  /** Monta o card temporário da criação (fica só em memória, nunca no localStorage). */
  buildTempItem: (payload: Record<string, any>) => Record<string, any>;
  /** Insere a tarefa real, devolvida pelo servidor, no estado local da tela. */
  onCreated: (task: Record<string, any>) => void;
  /** Reaplica valores locais (usado para desfazer uma edição que falhou). */
  applyLocalPatch: (taskId: number, patch: Record<string, any>) => void;
  /** Releitura em segundo plano. */
  reload: () => void;
  /** Reenvia o payload pelo fluxo completo da tela (reaplica o otimista). */
  resubmit: (payload: Record<string, any>) => void;
}

let tempCounter = 0;

/**
 * Salvamento sem bloquear o usuário: o modal fecha na hora e o card mostra que está salvando.
 * - Criação: card temporário (id `tmp-*`) trocado pelo real quando o servidor responde.
 * - Edição: o otimista já foi aplicado pela tela; aqui o card fica travado até confirmar.
 * Em erro, desfaz e avisa com "Tentar de novo" (o conteúdo fica só em memória).
 */
export function useItemSaver(options: ItemSaverOptions) {
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const [pendingIds, setPendingIds] = useState<Set<ItemId>>(() => new Set());
  const [tempItems, setTempItems] = useState<Record<string, any>[]>([]);

  const markPending = (id: ItemId, pending: boolean) =>
    setPendingIds((prev) => {
      const next = new Set(prev);
      if (pending) next.add(id);
      else next.delete(id);
      return next;
    });

  const createItem = async (payload: Record<string, any>) => {
    tempCounter += 1;
    const tempId = `tmp-${tempCounter}`;
    const temp = {
      completed_at: null,
      in_progress_by: null,
      created_at: new Date().toISOString(),
      ...optionsRef.current.buildTempItem(payload),
      id: tempId,
      _temp: true,
    };
    setTempItems((prev) => [...prev, temp]);

    try {
      const { data } = await api.post('/hub/action', payload);
      const task = data?.task;
      if (task && typeof task.id === 'number') {
        trackCreated(task);
        optionsRef.current.onCreated(task);
      }
      optionsRef.current.reload();
    } catch {
      showToast({
        tone: 'error',
        message: `Não foi possível criar “${payload.title}”.`,
        action: { label: 'Tentar de novo', onClick: () => optionsRef.current.resubmit(payload) },
      });
    } finally {
      // Mesmo tick do onCreated: troca temporário -> real sem piscar
      setTempItems((prev) => prev.filter((t) => t.id !== tempId));
    }
  };

  /** `revert` = valores anteriores dos campos alterados, para desfazer na hora em caso de erro. */
  const updateItem = async (taskId: number, payload: Record<string, any>, revert: Record<string, any>) => {
    markPending(taskId, true);
    let failed = false;
    try {
      await runTaskAction(taskId, payload);
    } catch {
      failed = true;
    } finally {
      settleOptimisticPatch(taskId);
      if (failed) optionsRef.current.applyLocalPatch(taskId, revert);
      markPending(taskId, false);
      optionsRef.current.reload();
    }

    if (failed) {
      showToast({
        tone: 'error',
        message: `Não foi possível salvar as alterações em “${payload.title}”.`,
        action: { label: 'Tentar de novo', onClick: () => optionsRef.current.resubmit(payload) },
      });
    }
  };

  return { pendingIds, tempItems, createItem, updateItem };
}
