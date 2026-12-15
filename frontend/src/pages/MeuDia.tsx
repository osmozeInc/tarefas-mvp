import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Play,
  Pause,
  CheckCircle2,
  ListTodo,
  RefreshCw,
  ListChecks,
  StickyNote,
  Zap,
  Clock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { queueTaskChecklistSave, runTaskAction } from '../services/syncQueue';
import { forgetCreated, setOptimisticPatch, settleOptimisticPatch } from '../services/optimistic';
import { fetchHubState } from '../services/hubState';
import { cache } from '../services/cache';
import { useAuth } from '../contexts/AuthContext';
import { ItemModal } from '../components/ItemModal';
import { SpaceIcon } from '../components/SpaceIcon';
import { MeuPainelSkeleton } from '../components/Skeletons';
import allCaughtUpUrl from '../assets/empty-all-caught-up.svg';
import { useLockBodyScroll } from '../components/BottomSheetModal';
import { SpeedDial } from '../components/SpeedDial';
import { PushBanner } from '../components/PushBanner';
import { SavingFrame } from '../components/SavingFrame';
import { useItemSaver } from '../hooks/useItemSaver';
import {
  buildStatusPatch,
  isActionableTask,
  isTaskOverdue,
  isFutureTask,
  formatDueShort,
  isUpcomingRecurrence,
  todayDateString,
  type TaskStatusAction,
} from '../utils/tasks';

// Tarefas exibidas antes do "Ver mais" (Em Foco e atrasadas vêm primeiro na ordenação)
const TASKS_PREVIEW_LIMIT = 8;

const EDITABLE_FIELDS = ['title', 'description', 'priority', 'recurrence', 'due_date', 'checklist', 'is_numbered', 'house_id', 'type'];

export const MeuDia: React.FC = () => {
  const { user } = useAuth();
  const [panelState, setPanelState] = useState<any>(() => cache.get('meu_dia', null));
  const [syncing, setSyncing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [activeItem, setActiveItem] = useState<any | null>(null);
  const [createType, setCreateType] = useState<'task' | 'list' | 'note' | null>(null);
  const [fabMenuOpen, setFabMenuOpen] = useState(false);
  const [showAllTasks, setShowAllTasks] = useState(false);

  const [completingTask, setCompletingTask] = useState<any>(null);
  const [completionNote, setCompletionNote] = useState('');

  useLockBodyScroll(Boolean(completingTask));

  const navigate = useNavigate();

  const loadState = async (showIndicator = true) => {
    if (showIndicator) setSyncing(true);
    try {
      const { data, accepted } = await fetchHubState();
      if (accepted) setPanelState(data);
    } catch (err: any) {
      if (
        err?.code === 'ERR_CANCELED' ||
        err?.code === 'ECONNABORTED' ||
        err?.message === 'Request aborted'
      ) {
        return;
      }
      console.error('Erro ao carregar o estado do Meu Painel', err);
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    loadState(false);
  }, []);

  // Salvamento sem bloquear: modal fecha na hora, card mostra que está salvando
  const saver = useItemSaver({
    buildTempItem: (payload) => {
      const space = (panelState?.spaces || []).find((s: any) => s.id === Number(payload.house_id));
      return {
        ...payload,
        house_id: Number(payload.house_id),
        house: space ? { id: space.id, name: space.name, icon: space.icon } : null,
      };
    },
    onCreated: (task) =>
      setPanelState((prev: any) =>
        prev && !(prev.all_tasks || []).some((t: any) => t.id === task.id)
          ? { ...prev, all_tasks: [...(prev.all_tasks || []), task] }
          : prev
      ),
    applyLocalPatch: (taskId, patch) => {
      const current = (panelState?.all_tasks || []).find((t: any) => t.id === taskId);
      patchTaskLocally(taskId, patch, current?.house_id);
    },
    reload: () => loadState(false),
    resubmit: (payload) => handleSaveItem(payload),
  });

  // Itens temporários (criação em andamento) entram só na exibição, nunca no cache
  const allTasks = useMemo(
    () => [...(panelState?.all_tasks || []), ...saver.tempItems],
    [panelState, saver.tempItems]
  );
  const isSaving = (item: any) => Boolean(item?._temp) || saver.pendingIds.has(item?.id);

  // Tudo é derivado de all_tasks (fonte única), já com os patches otimistas aplicados.
  // Ordenação: 1º Em Foco -> 2º Em atraso -> 3º Prioridade -> 4º Prazo -> 5º Menos membros -> 6º Nome
  const sortedTasksByPriority = useMemo(() => {
    const list = allTasks.filter(
      (t: any) => !t.completed_at && isActionableTask(t) && !isUpcomingRecurrence(t)
    );

    const weight: Record<string, number> = { high: 3, medium: 2, low: 1 };

    return [...list].sort((a: any, b: any) => {
      const focusA = a.in_progress_by ? 1 : 0;
      const focusB = b.in_progress_by ? 1 : 0;
      if (focusA !== focusB) return focusB - focusA;

      const overdueA = isTaskOverdue(a) ? 1 : 0;
      const overdueB = isTaskOverdue(b) ? 1 : 0;
      if (overdueA !== overdueB) return overdueB - overdueA;

      const pA = weight[a.priority] || 2;
      const pB = weight[b.priority] || 2;
      if (pA !== pB) return pB - pA;

      const dA = a.due_date ? new Date(a.due_date).getTime() : Number.MAX_SAFE_INTEGER;
      const dB = b.due_date ? new Date(b.due_date).getTime() : Number.MAX_SAFE_INTEGER;
      if (dA !== dB) return dA - dB;

      const mA = a.house?.members_count ?? 99;
      const mB = b.house?.members_count ?? 99;
      if (mA !== mB) return mA - mB;

      return String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR');
    });
  }, [allTasks]);

  const listsAndNotes = useMemo(() => {
    const open = allTasks.filter((t: any) => !t.completed_at);
    return [
      ...open.filter((t: any) => t.type === 'list'),
      ...open.filter((t: any) => t.type === 'note'),
    ];
  }, [allTasks]);

  // Aplica um patch na tarefa no estado do painel e nos caches (Meu Painel + Espaço)
  const patchTaskLocally = (taskId: number, patch: Record<string, any>, houseId?: number) => {
    const patchList = (arr: any[] = []) =>
      arr.map((t: any) => (t.id === taskId ? { ...t, ...patch } : t));

    setPanelState((prev: any) => {
      if (!prev) return prev;
      const next = { ...prev, all_tasks: patchList(prev.all_tasks) };
      cache.set('meu_dia', next);
      return next;
    });

    if (houseId) {
      const cachedTasks = cache.get<any[]>(`tasks_${houseId}`, []);
      if (cachedTasks.length > 0) cache.set(`tasks_${houseId}`, patchList(cachedTasks));
    }
  };

  const handleAction = async (action: TaskStatusAction, taskId: number, note?: string) => {
    setCompletingTask(null);
    setCompletionNote('');

    const targetTask = (panelState?.all_tasks || []).find((t: any) => t.id === taskId);
    const patch = buildStatusPatch(action, user, note);

    // 1. Otimista: a UI muda já, e leituras atrasadas não desfazem a mudança
    setOptimisticPatch(taskId, patch);
    patchTaskLocally(taskId, patch, targetTask?.house_id);

    // 2. Envia pela fila da tarefa; ao terminar, uma leitura nova traz o estado real
    try {
      await runTaskAction(taskId, {
        action,
        task_id: taskId,
        completion_note: note || undefined,
        client_date: action === 'complete' ? todayDateString() : undefined,
      });
    } catch (err) {
      console.error('Erro ao executar ação', err);
    } finally {
      settleOptimisticPatch(taskId);
    }
    await loadState(false);
  };

  const handleSaveItem = async (payload: any) => {
    const { _debounce, ...cleanPayload } = payload;
    const taskId: number | undefined = cleanPayload.task_id;

    let revert: Record<string, any> = {};
    if (cleanPayload.action === 'update' && taskId) {
      const patch: Record<string, any> = {};
      EDITABLE_FIELDS.forEach((key) => {
        if (cleanPayload[key] !== undefined) patch[key] = cleanPayload[key];
      });
      // Valores anteriores, para desfazer na hora se o servidor recusar
      const current = (panelState?.all_tasks || []).find((t: any) => t.id === taskId);
      revert = Object.fromEntries(Object.keys(patch).map((key) => [key, current?.[key] ?? null]));

      setActiveItem((prev: any) => (prev && prev.id === taskId ? { ...prev, ...patch } : prev));
      // Checklist com debounce é protegido pela própria fila (applyPendingChecklist)
      if (!_debounce) setOptimisticPatch(taskId, patch);
      patchTaskLocally(taskId, patch, cleanPayload.house_id);
    }

    // Marcar item do checklist na visualização: fila com debounce, modal continua aberto
    if (_debounce && taskId) {
      queueTaskChecklistSave(taskId, cleanPayload, () => loadState(false));
      return;
    }

    if (!taskId) {
      await saver.createItem(cleanPayload);
      return;
    }

    if (cleanPayload.action === 'update') {
      await saver.updateItem(taskId, cleanPayload, revert);
      return;
    }

    try {
      await runTaskAction(taskId, cleanPayload);
    } finally {
      loadState(false);
    }
  };

  const handleDeleteItem = async (taskId: number) => {
    await runTaskAction(taskId, { action: 'delete', task_id: taskId });
    forgetCreated(taskId);
    setModalOpen(false);
    setActiveItem(null);
    await loadState(false);
  };

  const openCreateByType = (chosenType: 'task' | 'list' | 'note') => {
    setActiveItem(null);
    setCreateType(chosenType);
    setModalOpen(true);
  };

  const openDetailModal = (item: any) => {
    setCreateType(null);
    setActiveItem(item);
    setModalOpen(true);
  };

  // Papel do usuário em cada espaço: visitante só visualiza
  const roleBySpace = new Map<number, string>(
    (panelState?.spaces || []).map((s: any) => [s.id, s.pivot?.role || 'guest'])
  );
  const canWriteIn = (houseId?: number) =>
    houseId !== undefined && roleBySpace.has(houseId) && roleBySpace.get(houseId) !== 'guest';
  const writableSpaces = (panelState?.spaces || []).filter((s: any) => canWriteIn(s.id));

  if (!panelState) {
    return <MeuPainelSkeleton />;
  }

  return (
    <div className="mx-auto max-w-md space-y-5 p-4 pb-28">
      <header className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">Meu Painel</h1>
            <button
              onClick={() => loadState(true)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
              title="Atualizar"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin text-indigo-600' : ''}`} />
            </button>
          </div>
          <p className="text-xs capitalize text-slate-500">
            {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
      </header>

      <PushBanner />

      {/* ATALHOS DOS ESPAÇOS */}
      {panelState?.spaces?.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {panelState.spaces.map((space: any) => (
            <button
              key={space.id}
              onClick={() => navigate(`/houses/${space.id}`)}
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition active:scale-95"
            >
              <SpaceIcon icon={space.icon} className="h-3.5 w-3.5 text-indigo-600" />
              <span>{space.name}</span>
            </button>
          ))}
        </div>
      )}

      {/* TAREFAS POR PRIORIDADE */}
      {sortedTasksByPriority.length > 0 && (
        <section className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <ListTodo className="h-3.5 w-3.5" /> Tarefas por Prioridade ({sortedTasksByPriority.length})
          </h2>
          {(showAllTasks
            ? sortedTasksByPriority
            : sortedTasksByPriority.slice(0, TASKS_PREVIEW_LIMIT)
          ).map((task: any) => {
            const isInProgress = Boolean(task.in_progress_by);
            const isOverdue = isTaskOverdue(task);
            const isFuture = isFutureTask(task);

            return (
              <SavingFrame key={task.id} saving={isSaving(task)}>
              <div
                onClick={() => openDetailModal(task)}
                className={`flex cursor-pointer items-center justify-between gap-2 p-3.5 transition active:scale-[0.99] ${
                  isOverdue
                    ? 'rounded-2xl border-2 border-red-500 bg-red-50/40 shadow-sm'
                    : isInProgress
                    ? 'rounded-2xl border-2 border-amber-400 bg-amber-50/80 shadow-sm'
                    : isFuture
                    ? 'rounded-2xl border border-dashed border-slate-300 bg-white/75'
                    : 'rounded-2xl border border-slate-200/80 bg-white shadow-2xs'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {isInProgress && <Zap className="h-3.5 w-3.5 shrink-0 text-amber-600" />}
                    <p
                      className={`truncate text-sm font-semibold ${
                        isInProgress && !isOverdue
                          ? 'text-amber-950'
                          : isFuture
                          ? 'font-medium text-slate-500'
                          : 'text-slate-800'
                      }`}
                    >
                      {task.title}
                    </p>
                  </div>

                  {isOverdue ? (
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-red-500">
                      <SpaceIcon icon={task.house?.icon} className="h-3 w-3 shrink-0" />
                      <span className="truncate">{task.house?.name}</span>
                      <span>• Em atraso</span>
                    </p>
                  ) : isFuture ? (
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                      <SpaceIcon icon={task.house?.icon} className="h-3 w-3 shrink-0" />
                      <span className="truncate">{task.house?.name}</span>
                      <Clock className="ml-0.5 h-3 w-3 shrink-0" />
                      <span className="shrink-0">Tarefa futura · {formatDueShort(task)}</span>
                    </p>
                  ) : (
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-indigo-600">
                      <SpaceIcon icon={task.house?.icon} className="h-3 w-3 shrink-0" />
                      <span className="truncate">{task.house?.name}</span>
                    </p>
                  )}
                </div>

                {canWriteIn(task.house_id) && (
                <div
                  className="flex shrink-0 items-center gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {isInProgress ? (
                    <button
                      type="button"
                      onClick={() => handleAction('stop_progress', task.id)}
                      className="rounded-lg border border-amber-300 bg-white p-1.5 text-amber-700 hover:bg-amber-100"
                      title="Pausar foco"
                    >
                      <Pause className="h-3.5 w-3.5" />
                    </button>
                  ) : isFuture ? (
                    <button
                      type="button"
                      onClick={() => handleAction('start_progress', task.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      title="Focar nesta tarefa"
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleAction('start_progress', task.id)}
                      className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      title="Focar nesta tarefa"
                    >
                      <Play className="h-3 w-3" /> Focar
                    </button>
                  )}
                  {isFuture ? (
                    <button
                      type="button"
                      onClick={() => setCompletingTask(task)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600"
                      title="Concluir antes do prazo"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCompletingTask(task)}
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        isInProgress
                          ? 'bg-amber-600 text-white hover:bg-amber-700'
                          : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      }`}
                      title="Concluir tarefa"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Concluir
                    </button>
                  )}
                </div>
                )}
              </div>
              </SavingFrame>
            );
          })}
          {sortedTasksByPriority.length > TASKS_PREVIEW_LIMIT && (
            <button
              type="button"
              onClick={() => setShowAllTasks((prev) => !prev)}
              className="flex w-full items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
            >
              {showAllTasks ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" /> Mostrar menos
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  {`Ver mais (${sortedTasksByPriority.length - TASKS_PREVIEW_LIMIT} restantes)`}
                </>
              )}
            </button>
          )}
        </section>
      )}

      {/* SEÇÃO UNIFICADA: LISTAS E ANOTAÇÕES */}
      {listsAndNotes.length > 0 && (
        <section className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <ListChecks className="h-3.5 w-3.5" /> Listas e Anotações
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            {listsAndNotes.map((item: any) => {
              const isNote = item.type === 'note';
              return (
                <SavingFrame key={item.id} saving={isSaving(item)}>
                <div
                  onClick={() => openDetailModal(item)}
                  className={`cursor-pointer rounded-2xl border p-3.5 shadow-2xs transition active:scale-[0.99] ${
                    isNote
                      ? 'border-yellow-200 bg-yellow-50/90'
                      : 'border-indigo-100 bg-white'
                  }`}
                >
                  <p className="truncate text-sm font-semibold text-slate-800">{item.title}</p>
                  <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-indigo-600">
                    <SpaceIcon icon={item.house?.icon} className="h-3 w-3 shrink-0" />
                    <span className="truncate">{item.house?.name}</span>
                  </p>
                </div>
                </SavingFrame>
              );
            })}
          </div>
        </section>
      )}

      {sortedTasksByPriority.length === 0 && listsAndNotes.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-8 text-center">
          {writableSpaces.length > 0 && (
            <img src={allCaughtUpUrl} alt="" className="mx-auto mb-2 h-28 w-auto" />
          )}
          <p className="text-sm font-semibold text-slate-700">
            {writableSpaces.length > 0 ? 'Tudo em dia!' : 'Nada por aqui ainda'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {writableSpaces.length > 0
              ? 'Toque no botão + abaixo para criar tarefas, listas ou notas.'
              : 'Você ainda não participa de nenhum espaço com permissão de edição.'}
          </p>
        </div>
      )}

      {writableSpaces.length > 0 && (
        <SpeedDial
          open={fabMenuOpen}
          onOpenChange={setFabMenuOpen}
          title="Adicionar Tarefa, Lista ou Nota"
          actions={[
            { id: 'note', label: 'Nova Nota', icon: StickyNote, onClick: () => openCreateByType('note') },
            { id: 'list', label: 'Nova Lista', icon: ListChecks, onClick: () => openCreateByType('list') },
            { id: 'task', label: 'Nova Tarefa', icon: ListTodo, onClick: () => openCreateByType('task') },
          ]}
        />
      )}

      <ItemModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setActiveItem(null);
          setCreateType(null);
        }}
        onSave={handleSaveItem}
        onDelete={handleDeleteItem}
        readOnly={Boolean(activeItem) && !canWriteIn(activeItem?.house_id)}
        initialItem={activeItem}
        initialType={createType}
        spaces={
          activeItem
            ? (panelState?.spaces || []).filter(
                (s: any) => canWriteIn(s.id) || s.id === activeItem.house_id
              )
            : writableSpaces
        }
      />

      {completingTask && (
        <div
          onClick={() => setCompletingTask(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-3 rounded-3xl bg-white p-5 shadow-xl"
          >
            <h3 className="text-sm font-bold text-slate-900">Concluir: {completingTask.title}</h3>
            <textarea
              rows={3}
              value={completionNote}
              onChange={(e) => setCompletionNote(e.target.value)}
              placeholder="Alguma observação sobre a conclusão? (Opcional)"
              className="w-full rounded-xl border border-slate-200 p-3 text-xs focus:border-indigo-600 focus:outline-none"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCompletingTask(null)}
                className="flex-1 rounded-xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-600"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleAction('complete', completingTask.id, completionNote)}
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white"
              >
                Confirmar Conclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};