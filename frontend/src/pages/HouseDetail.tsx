import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Send,
  CheckCircle2,
  Copy,
  Check,
  Settings,
  Search,
  Trophy,
  LogOut,
  Play,
  Pause,
  UserPlus,
  ListTodo,
  ListChecks,
  StickyNote,
  ChevronDown,
  ChevronUp,
  Zap,
  RotateCcw,
  AlertTriangle,
  RefreshCw,
  Clock,
} from 'lucide-react';
import { queueTaskChecklistSave, runTaskAction } from '../services/syncQueue';
import {
  acceptResponse,
  beginFetch,
  setOptimisticPatch,
  settleOptimisticPatch,
  forgetCreated,
} from '../services/optimistic';
import { fetchHubState, reconcileTasks } from '../services/hubState';
import {
  buildStatusPatch,
  isActionableTask,
  isTaskOverdue,
  isFutureTask,
  formatDueShort,
  todayDateString,
  type TaskStatusAction,
} from '../utils/tasks';
import api from '../services/api';
import { cache } from '../services/cache';
import { useAuth } from '../contexts/AuthContext';
import { ItemModal } from '../components/ItemModal';
import { SavingFrame } from '../components/SavingFrame';
import { useItemSaver } from '../hooks/useItemSaver';
import { DefaultRoleSelector, type JoinRole } from '../components/DefaultRoleSelector';
import { HouseDetailSkeleton } from '../components/Skeletons';
import { useLockBodyScroll } from '../components/BottomSheetModal';
import { MemberProfileModal } from '../components/MemberProfileModal';
import { SpeedDial } from '../components/SpeedDial';
import { SpaceIcon, SPACE_ICON_OPTIONS, normalizeIconKey } from '../components/SpaceIcon';

const EDITABLE_FIELDS = ['title', 'description', 'priority', 'recurrence', 'due_date', 'checklist', 'is_numbered', 'house_id', 'type'];

export const HouseDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const chatContainerRef = useRef<HTMLDivElement>(null);

  const [tab, setTab] = useState<'tasks' | 'chat' | 'dashboard'>('tasks');

  // Filtros: Tudo | Para mim | Concluído + Selects Quando e Tipos
  const [statusFilter, setStatusFilter] = useState<'all' | 'mine' | 'done'>('all');
  const [whenFilter, setWhenFilter] = useState<'all' | 'today' | 'overdue' | 'future' | 'nodate'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'task' | 'list' | 'note'>('all');
  const [search, setSearch] = useState('');

  const [house, setHouse] = useState<any>(() => cache.get(`house_${id}`, null));
  const [tasks, setTasks] = useState<any[]>(() => cache.get(`tasks_${id}`, []));
  const [messages, setMessages] = useState<any[]>(() => cache.get(`messages_${id}`, []));
  const [stats, setStats] = useState<any>(() => cache.get(`stats_${id}`, null));
  const [copied, setCopied] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Speed Dial (+) e Modais
  const [fabMenuOpen, setFabMenuOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [activeItem, setActiveItem] = useState<any | null>(null);
  const [createType, setCreateType] = useState<'task' | 'list' | 'note' | null>(null);

  // Modal de Conclusão
  const [completingTask, setCompletingTask] = useState<any>(null);
  const [completionNote, setCompletionNote] = useState('');

  // Edição do Espaço (Nome, Descrição, Ícone e papel padrão de quem entra)
  const [houseName, setHouseName] = useState('');
  const [houseDesc, setHouseDesc] = useState('');
  const [houseIcon, setHouseIcon] = useState('folder');
  const [houseDefaultRole, setHouseDefaultRole] = useState<JoinRole>('resident');
  const [houseRankingEnabled, setHouseRankingEnabled] = useState(true);
  const [savingHouse, setSavingHouse] = useState(false);
  const [regeneratingCode, setRegeneratingCode] = useState(false);

  // Dashboard: Perfil do participante, seções recolhíveis e convite de amigos com confirmação
  const [selectedMember, setSelectedMember] = useState<any | null>(null);
  const [membersExpanded, setMembersExpanded] = useState(false);
  const [editSpaceExpanded, setEditSpaceExpanded] = useState(false);
  const [friendsList, setFriendsList] = useState<any[]>([]);
  const [confirmAddFriend, setConfirmAddFriend] = useState<any | null>(null);
  const [addingFriend, setAddingFriend] = useState(false);
  const [dashboardMsg, setDashboardMsg] = useState('');

  // Estado do Chat
  const [chatInput, setChatInput] = useState('');

  useLockBodyScroll(Boolean(inviteModalOpen || completingTask || confirmAddFriend));

  const myRole = house?.members?.find((m: any) => m.id === user?.id)?.pivot?.role || 'guest';
  const canInteract = myRole === 'owner' || myRole === 'resident';
  const isOwner = myRole === 'owner';
  // Espaço individual: sem chat, ranking, menções nem responsáveis. Só decide após carregar.
  const isSolo = Boolean(house) && (house.members?.length ?? 0) <= 1;
  const showRanking = !isSolo && house?.ranking_enabled !== false;
  const visibleTabs = isSolo
    ? (['tasks', 'dashboard'] as const)
    : (['tasks', 'chat', 'dashboard'] as const);

  // Ficou sozinho com o Chat aberto: volta para Itens (ajuste durante o render, sem efeito)
  if (tab === 'chat' && isSolo) {
    setTab('tasks');
  }

  // Participantes começa expandido em espaço individual. Aplicado uma vez por espaço,
  // quando os dados dele chegam; recargas em segundo plano não desfazem o clique do usuário.
  const [membersDefaultFor, setMembersDefaultFor] = useState<string | null>(null);
  if (house && String(house.id) === String(id) && membersDefaultFor !== String(id)) {
    setMembersDefaultFor(String(id));
    setMembersExpanded(isSolo);
  }

  const syncHouseForm = (houseData: any) => {
    setHouse(houseData);
    setHouseName(houseData.name || '');
    setHouseDesc(houseData.description || '');
    setHouseIcon(normalizeIconKey(houseData.icon));
    setHouseDefaultRole(houseData.default_role === 'guest' ? 'guest' : 'resident');
    setHouseRankingEnabled(houseData.ranking_enabled !== false);
  };

  // Respostas de um espaço anterior (troca rápida de rota) não podem sobrescrever o atual
  const currentIdRef = useRef(id);
  useEffect(() => {
    currentIdRef.current = id;
  }, [id]);

  const loadData = async (showIndicator = false) => {
    const requestedId = id;
    if (showIndicator) setSyncing(true);
    try {
      const seq = beginFetch();
      const [houseRes, tasksRes] = await Promise.all([
        api.get(`/houses/${requestedId}`),
        api.get(`/houses/${requestedId}/tasks`),
      ]);

      // Resposta atrasada: uma leitura mais nova deste espaço já foi aplicada
      if (!acceptResponse(`house_${requestedId}`, seq)) return;

      const mergedTasks = reconcileTasks(tasksRes.data, seq, Number(requestedId));
      cache.set(`house_${requestedId}`, houseRes.data);
      cache.set(`tasks_${requestedId}`, mergedTasks);

      if (currentIdRef.current !== requestedId) return;
      syncHouseForm(houseRes.data);
      setTasks(mergedTasks);

      // Mantém o cache do Meu Painel e da lista de espaços atualizado em segundo plano
      fetchHubState().catch(() => {});
    } catch (err: any) {
      if (
        err?.code === 'ERR_CANCELED' ||
        err?.code === 'ECONNABORTED' ||
        err?.message === 'Request aborted'
      ) {
        return;
      }
      console.error('Erro ao sincronizar espaço', err);
    } finally {
      setSyncing(false);
    }
  };

  const loadStats = async () => {
    const { data } = await api.get(`/houses/${id}/dashboard`);
    cache.set(`stats_${id}`, data);
    setStats(data);
  };

  const loadMessages = async () => {
    const { data } = await api.get(`/houses/${id}/messages`);
    cache.set(`messages_${id}`, data);
    setMessages(data);
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    const cachedHouse = cache.get<any>(`house_${id}`, null);
    if (cachedHouse) {
      syncHouseForm(cachedHouse);
    }
    setTasks(cache.get(`tasks_${id}`, []));
    setStats(cache.get(`stats_${id}`, null));

    loadData(false);
  }, [id]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    setFabMenuOpen(false);

    if (tab === 'dashboard') {
      loadStats();
      api.get('/social/state').then((res) => setFriendsList(res.data?.friends || [])).catch(() => {});
    }
    if (tab === 'chat') {
      setMessages(cache.get(`messages_${id}`, []));
      loadMessages();
      const interval = setInterval(loadMessages, 4000);
      return () => clearInterval(interval);
    }
  }, [tab, id]);

  useEffect(() => {
    if (tab === 'chat' && chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages.length, tab]);

  const copyInviteCode = () => {
    if (!house?.invite_code) return;
    navigator.clipboard.writeText(house.invite_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const openCreateByType = (chosenType: 'task' | 'list' | 'note') => {
    setFabMenuOpen(false);
    setActiveItem(null);
    setCreateType(chosenType);
    setModalOpen(true);
  };

  const openDetailModal = (task: any) => {
    setFabMenuOpen(false);
    setCreateType(null);
    setActiveItem({ ...task, house_id: task.house_id || Number(id) });
    setModalOpen(true);
  };

  // O Meu Painel deriva tudo de all_tasks: basta atualizar a tarefa lá
  const syncMeuDiaCache = (taskId: number, patch: Record<string, any>) => {
    const cached = cache.get<any>('meu_dia', null);
    if (!cached) return;
    cache.set('meu_dia', {
      ...cached,
      all_tasks: (cached.all_tasks || []).map((t: any) => (t.id === taskId ? { ...t, ...patch } : t)),
    });
  };

  const patchTaskLocally = (taskId: number, patch: Record<string, any>) => {
    setTasks((prev) => {
      const next = prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t));
      cache.set(`tasks_${id}`, next);
      return next;
    });
    syncMeuDiaCache(taskId, patch);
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
      const current = tasks.find((t) => t.id === taskId);
      revert = Object.fromEntries(Object.keys(patch).map((key) => [key, current?.[key] ?? null]));

      setActiveItem((prev: any) => (prev && prev.id === taskId ? { ...prev, ...patch } : prev));
      // Checklist com debounce é protegido pela própria fila (applyPendingChecklist)
      if (!_debounce) setOptimisticPatch(taskId, patch);
      patchTaskLocally(taskId, patch);
    }

    // Marcar item do checklist na visualização: fila com debounce, modal continua aberto
    if (_debounce && taskId) {
      queueTaskChecklistSave(taskId, cleanPayload, () => loadData(false));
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
      loadData(false);
    }
  };

  const handleDeleteItem = async (taskId: number) => {
    await runTaskAction(taskId, { action: 'delete', task_id: taskId });
    forgetCreated(taskId);
    setModalOpen(false);
    setActiveItem(null);
    await loadData(true);
  };

  const handleTaskAction = async (action: TaskStatusAction, taskId: number, note?: string) => {
    if (!canInteract) return;
    setCompletingTask(null);
    setCompletionNote('');

    // 1. Otimista: a UI muda já, e leituras atrasadas não desfazem a mudança
    const patch = buildStatusPatch(action, user, note);
    setOptimisticPatch(taskId, patch);
    patchTaskLocally(taskId, patch);

    // 2. Envia pela fila da tarefa; ao terminar, uma leitura nova traz o estado real
    try {
      await runTaskAction(taskId, {
        action,
        task_id: taskId,
        completion_note: note || undefined,
        client_date: action === 'complete' ? todayDateString() : undefined,
      });
    } catch (err) {
      console.error('Erro ao executar ação na tarefa', err);
    } finally {
      settleOptimisticPatch(taskId);
    }
    await loadData(false);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !canInteract) return;
    await api.post(`/houses/${id}/messages`, { content: chatInput });
    setChatInput('');
    loadMessages();
  };

  const handleRoleChange = async (memberId: number, role: string) => {
    await api.patch(`/houses/${id}/members/${memberId}/role`, { role });
    setSelectedMember((prev: any) => (prev && prev.id === memberId ? { ...prev, role } : prev));
    await loadData(true);
  };

  const handleRemoveMember = async (memberId: number) => {
    await api.delete(`/houses/${id}/members/${memberId}`);
    setSelectedMember(null);
    await loadData(true);
  };

  const handleConfirmAddFriendToSpace = async () => {
    if (!confirmAddFriend || addingFriend) return;
    setAddingFriend(true);
    try {
      await api.post('/social/action', {
        action: 'send_space_invite',
        target_id: confirmAddFriend.id,
        house_id: Number(id),
      });
      const label = confirmAddFriend.nickname || confirmAddFriend.name;
      setConfirmAddFriend(null);
      setDashboardMsg(`Convite enviado para ${label}! A entrada ocorre após o aceite.`);
      setTimeout(() => setDashboardMsg(''), 3500);
      await loadData(true);
    } finally {
      setAddingFriend(false);
    }
  };

  const handleLeaveHouse = async () => {
    if (!window.confirm('Deseja sair deste espaço?')) return;
    await api.post(`/houses/${id}/leave`);
    navigate('/');
  };

  const handleUpdateHouse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHouse(true);
    try {
      await api.post('/hub/action', {
        action: 'update_space',
        house_id: Number(id),
        name: houseName.trim(),
        description: houseDesc.trim() || null,
        icon: houseIcon,
        // member_ids não é enviado: a lista local é uma foto do carregamento e removeria
        // quem entrou pelo código nesse meio-tempo. Participantes são geridos à parte.
        default_role: houseDefaultRole,
        ranking_enabled: houseRankingEnabled,
      });
      await loadData(true);
    } finally {
      setSavingHouse(false);
    }
  };

  const handleRegenerateCode = async () => {
    if (!window.confirm('Gerar um novo código? O código atual deixa de funcionar imediatamente.')) return;
    setRegeneratingCode(true);
    try {
      const { data } = await api.post('/hub/action', {
        action: 'regenerate_invite_code',
        house_id: Number(id),
      });
      const newCode = data?.house?.invite_code;
      if (newCode) setHouse((prev: any) => (prev ? { ...prev, invite_code: newCode } : prev));
      setDashboardMsg('Novo código gerado. O anterior não funciona mais.');
      setTimeout(() => setDashboardMsg(''), 3000);
      loadData();
    } catch (err: any) {
      window.alert(err.response?.data?.message || 'Não foi possível gerar um novo código.');
    } finally {
      setRegeneratingCode(false);
    }
  };

  const handleDeleteHouse = async () => {
    if (!window.confirm('Tem certeza que deseja excluir este espaço e todos os seus itens?')) return;
    await api.delete(`/houses/${id}`);
    navigate('/');
  };

  const allSpaces = cache.get<any[]>('houses_list', house ? [house] : []);
  // Mover um item só para espaços com permissão de escrita (o atual sempre aparece)
  const spacesWithCurrent = (
    house && !allSpaces.some((s: any) => s.id === house.id) ? [house, ...allSpaces] : allSpaces
  ).filter((s: any) => s.id === house?.id || s.pivot?.role !== 'guest');

  // Filtragem e Ordenação Estrita: 1º Tarefas (por urgência) -> 2º Listas -> 3º Notas
  // Salvamento sem bloquear: modal fecha na hora, card mostra que está salvando
  const saver = useItemSaver({
    buildTempItem: (payload) => ({ ...payload, house_id: Number(payload.house_id) }),
    onCreated: (task) => {
      if (Number(task.house_id) !== Number(id)) return;
      setTasks((prev) => (prev.some((t) => t.id === task.id) ? prev : [...prev, task]));
    },
    applyLocalPatch: (taskId, patch) => patchTaskLocally(taskId, patch),
    reload: () => loadData(false),
    resubmit: (payload) => handleSaveItem(payload),
  });

  // Itens temporários (criação em andamento) entram só na exibição, nunca no cache
  const visibleTasks = useMemo(
    () => [...tasks, ...saver.tempItems.filter((t) => Number(t.house_id) === Number(id))],
    [tasks, saver.tempItems, id]
  );
  const isSaving = (item: any) => Boolean(item?._temp) || saver.pendingIds.has(item?.id);

  const { sortedTasksOnly, sortedListsOnly, sortedNotesOnly, totalFiltered } = useMemo(() => {
    const todayStr = todayDateString();

    const filtered = visibleTasks.filter((t) => {
      const normalizedType = t.type === 'list' ? 'list' : t.type === 'note' ? 'note' : 'task';

      if (statusFilter === 'done') {
        if (!t.completed_at) return false;
      } else {
        if (t.completed_at) return false;
        if (statusFilter === 'mine') {
          const isAssigned =
            t.assigned_to === user?.id ||
            (Array.isArray(t.assignees) && t.assignees.some((a: any) => a.id === user?.id));
          if (!isAssigned) return false;
        }
      }

      if (typeFilter !== 'all' && normalizedType !== typeFilter) return false;

      if (whenFilter !== 'all') {
        if (whenFilter === 'nodate') {
          if (t.due_date) return false;
        } else {
          if (!t.due_date) return false;
          const dueStr = String(t.due_date).substring(0, 10);
          if (whenFilter === 'overdue' && dueStr >= todayStr) return false;
          if (whenFilter === 'today' && dueStr > todayStr) return false;
          if (whenFilter === 'future' && dueStr <= todayStr) return false;
        }
      }

      if (search.trim() && !t.title.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });

    const weight: Record<string, number> = { high: 3, medium: 2, low: 1 };

    const tList = filtered
      .filter((t) => t.type !== 'list' && t.type !== 'note')
      .sort((a, b) => {
        // 1. Em foco primeiro
        const focusA = a.in_progress_by && !a.completed_at ? 1 : 0;
        const focusB = b.in_progress_by && !b.completed_at ? 1 : 0;
        if (focusA !== focusB) return focusB - focusA;

        // 2. Tarefas em atraso no topo
        const overdueA = isTaskOverdue(a) ? 1 : 0;
        const overdueB = isTaskOverdue(b) ? 1 : 0;
        if (overdueA !== overdueB) return overdueB - overdueA;

        // 3. Prioridade (Alta > Média > Baixa)
        const pA = weight[a.priority] || 2;
        const pB = weight[b.priority] || 2;
        if (pA !== pB) return pB - pA;

        // 4. Prazo mais próximo
        const dA = a.due_date ? String(a.due_date).substring(0, 10) : '9999-99-99';
        const dB = b.due_date ? String(b.due_date).substring(0, 10) : '9999-99-99';
        if (dA !== dB) return dA.localeCompare(dB);

        // 5. Ordem alfabética
        return String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR');
      });

    const lList = filtered
      .filter((t) => t.type === 'list')
      .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR'));

    const nList = filtered
      .filter((t) => t.type === 'note')
      .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR'));

    return {
      sortedTasksOnly: tList,
      sortedListsOnly: lList,
      sortedNotesOnly: nList,
      totalFiltered: tList.length + lList.length + nList.length,
    };
  }, [visibleTasks, statusFilter, typeFilter, whenFilter, search, user?.id]);

  if (!house) return <HouseDetailSkeleton />;

  const whenLabelMap: Record<string, string> = {
    all: 'Quando',
    today: 'Hoje',
    overdue: 'Atrasadas',
    future: 'Futuras',
    nodate: 'Sem prazo',
  };

  const typeLabelMap: Record<string, string> = {
    all: 'Tipos',
    task: 'Tarefas',
    list: 'Listas',
    note: 'Notas',
  };

  const totalWeekTasks = (stats?.completed_this_week || 0) + (stats?.pending_total || 0);
  const progressPercent = totalWeekTasks > 0 ? Math.round((stats.completed_this_week / totalWeekTasks) * 100) : 0;

  return (
    <div className="flex min-h-dvh flex-col pb-20">
      {/* CONTAINER STICKY: Header Branco + Busca/Filtros soltos no fundo cinza */}
      <div className="sticky top-0 z-30">
        <div className="border-b border-slate-200 bg-white/95 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-md">
          <div className="flex items-center justify-between pb-3">
            <button
              onClick={() => navigate(-1)}
              className="flex items-center gap-1.5 text-sm font-semibold text-slate-700"
            >
              <ArrowLeft className="h-4 w-4" /> Voltar
            </button>

            <div className="flex items-center gap-1.5 text-slate-900">
              <SpaceIcon icon={house.icon} className="h-4 w-4 text-indigo-600" />
              <h1 className="text-sm font-bold">{house.name}</h1>
              <button
                type="button"
                onClick={() => loadData(true)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                title="Atualizar"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin text-indigo-600' : ''}`} />
              </button>
            </div>
          </div>

          <div className="flex border-t border-slate-100 text-xs font-semibold">
            {visibleTabs.map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex-1 border-b-2 py-2.5 transition-colors ${
                  tab === t ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-400'
                }`}
              >
                {t === 'tasks'
                  ? `Itens (${visibleTasks.filter((i) => !i.completed_at && isActionableTask(i)).length})`
                  : t === 'chat'
                  ? 'Chat'
                  : 'Resumo'}
              </button>
            ))}
          </div>
        </div>

        {/* Busca e Filtros Soltos no Topo */}
        {tab === 'tasks' && (
          <div className="space-y-2 bg-slate-100/95 px-4 pt-3 pb-2 backdrop-blur-xs">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar no espaço..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs shadow-2xs focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {[
                { id: 'all', label: 'Tudo' },
                { id: 'mine', label: 'Para mim' },
                { id: 'done', label: 'Concluído' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id as any)}
                  className={`inline-flex h-7 shrink-0 items-center justify-center rounded-full px-3 text-[11px] font-medium transition ${
                    statusFilter === f.id
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 shadow-2xs'
                  }`}
                >
                  {f.label}
                </button>
              ))}

              <div
                className={`relative inline-flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition ${
                  whenFilter !== 'all'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-600 shadow-2xs'
                }`}
              >
                <span>{whenLabelMap[whenFilter]}</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
                <select
                  value={whenFilter}
                  onChange={(e) => setWhenFilter(e.target.value as any)}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                >
                  <option value="all">Quando (Todos)</option>
                  <option value="today">Hoje</option>
                  <option value="overdue">Atrasadas</option>
                  <option value="future">Futuras</option>
                  <option value="nodate">Sem prazo</option>
                </select>
              </div>

              <div
                className={`relative inline-flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition ${
                  typeFilter !== 'all'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-600 shadow-2xs'
                }`}
              >
                <span>{typeLabelMap[typeFilter]}</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as any)}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                >
                  <option value="all">Tipos (Todos)</option>
                  <option value="task">Tarefas</option>
                  <option value="list">Listas</option>
                  <option value="note">Notas</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ABA 1: ITENS ORDENADOS */}
      {tab === 'tasks' && (
        <div className="flex-1 space-y-4 px-4 pb-4 pt-1">
          {totalFiltered === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-8 text-center">
              <p className="text-sm font-medium text-slate-600">Nenhum registro encontrado</p>
              <p className="mt-1 text-xs text-slate-400">
                {canInteract
                  ? 'Toque no botão + abaixo para criar uma tarefa, lista ou nota.'
                  : 'Apenas visualização habilitada.'}
              </p>
            </div>
          ) : (
            <>
              {sortedTasksOnly.length > 0 && (
                <div className="space-y-2">
                  {sortedTasksOnly.map((task) => {
                    const isInProgress = Boolean(task.in_progress_by && !task.completed_at);
                    const isOverdue = isTaskOverdue(task);
                    const isFuture = isFutureTask(task);
                    const assigneeNames =
                      Array.isArray(task.assignees) && task.assignees.length > 0
                        ? task.assignees.map((a: any) => a.nickname || a.name).join(', ')
                        : task.assignee?.nickname || task.assignee?.name || '';

                    return (
                      <SavingFrame key={task.id} saving={isSaving(task)}>
                      <div
                        onClick={() => openDetailModal(task)}
                        className={`flex cursor-pointer items-center justify-between gap-3 p-3.5 transition active:scale-[0.99] ${
                          isOverdue
                            ? 'rounded-2xl border-2 border-red-500 bg-red-50/40 shadow-2xs'
                            : isInProgress
                            ? 'rounded-2xl border-2 border-amber-300 bg-amber-50/90 shadow-2xs'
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
                                task.completed_at
                                  ? 'line-through text-slate-400'
                                  : isFuture
                                  ? 'font-medium text-slate-500'
                                  : 'text-slate-800'
                              }`}
                            >
                              {task.title}
                            </p>
                          </div>

                          {task.completed_at ? (
                            <p className="mt-0.5 truncate text-[11px] text-slate-400">
                              Concluída por {task.completer?.nickname || task.completer?.name || 'Usuário'}
                            </p>
                          ) : isOverdue ? (
                            <p className="mt-0.5 text-[11px] font-semibold text-red-500">
                              Em atraso
                            </p>
                          ) : isFuture ? (
                            <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-slate-400">
                              <Clock className="h-3 w-3 shrink-0" />
                              {/* Enquanto for futura, sem responsáveis: só o prazo */}
                              <span className="truncate">Tarefa futura · {formatDueShort(task)}</span>
                            </p>
                          ) : (
                            <p className="mt-0.5 truncate text-[11px] text-slate-400">
                              Tarefa
                              {task.due_date
                                ? ` • ${new Date(task.due_date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}`
                                : ''}
                              {assigneeNames ? ` • ${assigneeNames}` : ''}
                            </p>
                          )}
                        </div>

                        {canInteract && (
                          <div className="flex shrink-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            {task.completed_at ? (
                              <button
                                type="button"
                                onClick={() => handleTaskAction('uncomplete', task.id)}
                                className="flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100"
                              >
                                <RotateCcw className="h-3.5 w-3.5" /> Reabrir
                              </button>
                            ) : (
                              <>
                                {isInProgress ? (
                                  <button
                                    type="button"
                                    onClick={() => handleTaskAction('stop_progress', task.id)}
                                    className="rounded-lg border border-amber-300 bg-white p-1.5 text-amber-700 hover:bg-amber-100"
                                    title="Pausar foco"
                                  >
                                    <Pause className="h-3.5 w-3.5" />
                                  </button>
                                ) : isFuture ? (
                                  <button
                                    type="button"
                                    onClick={() => handleTaskAction('start_progress', task.id)}
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                                    title="Focar nesta tarefa"
                                  >
                                    <Play className="h-3.5 w-3.5" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleTaskAction('start_progress', task.id)}
                                    className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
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
                                    className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Concluir
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                      </SavingFrame>
                    );
                  })}
                </div>
              )}

              {sortedListsOnly.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {sortedListsOnly.map((listItem) => (
                    <SavingFrame key={listItem.id} saving={isSaving(listItem)}>
                    <div
                      onClick={() => openDetailModal(listItem)}
                      className="cursor-pointer rounded-2xl border border-indigo-100 bg-white p-3.5 shadow-2xs transition active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-1.5 text-indigo-600">
                        <ListChecks className="h-3.5 w-3.5 shrink-0" />
                        <p className="truncate text-sm font-semibold text-slate-800">{listItem.title}</p>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">
                        Lista • {Array.isArray(listItem.checklist) ? listItem.checklist.length : 0} itens
                      </p>
                    </div>
                    </SavingFrame>
                  ))}
                </div>
              )}

              {sortedNotesOnly.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {sortedNotesOnly.map((note) => (
                    <SavingFrame key={note.id} saving={isSaving(note)}>
                    <div
                      onClick={() => openDetailModal(note)}
                      className="cursor-pointer rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 shadow-2xs transition active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-1.5 text-amber-700">
                        <StickyNote className="h-3.5 w-3.5 shrink-0" />
                        <p className="truncate text-sm font-semibold text-slate-800">{note.title}</p>
                      </div>
                      <p className="mt-1 text-[11px] text-amber-700/80">Nota</p>
                    </div>
                    </SavingFrame>
                  ))}
                </div>
              )}
            </>
          )}

          {/* MENU FLUTUANTE ACIMA DO BOTÃO (+) */}
          {canInteract && (
            <SpeedDial
              open={fabMenuOpen}
              onOpenChange={setFabMenuOpen}
              title="Adicionar ao espaço"
              actions={[
                { id: 'invite', label: 'Adicionar Participante', icon: UserPlus, onClick: () => setInviteModalOpen(true) },
                { id: 'note', label: 'Nova Nota', icon: StickyNote, onClick: () => openCreateByType('note') },
                { id: 'list', label: 'Nova Lista', icon: ListChecks, onClick: () => openCreateByType('list') },
                { id: 'task', label: 'Nova Tarefa', icon: ListTodo, onClick: () => openCreateByType('task') },
              ]}
            />
          )}

          {/* MODAL DE ADICIONAR PARTICIPANTE POR CÓDIGO */}
          {inviteModalOpen && (
            <div
              onClick={() => setInviteModalOpen(false)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-5 text-center shadow-2xl"
              >
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                  <UserPlus className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Convidar para {house.name}</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Envie o código abaixo para a pessoa entrar neste espaço pela aba "Espaços":
                  </p>
                </div>

                {house.invite_code && (
                  <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <span className="font-mono text-base font-bold tracking-wider text-slate-900">
                      {house.invite_code}
                    </span>
                    <button
                      type="button"
                      onClick={copyInviteCode}
                      className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copiado!' : 'Copiar'}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setInviteModalOpen(false)}
                  className="w-full rounded-xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-700"
                >
                  Fechar
                </button>
              </div>
            </div>
          )}

          <ItemModal
            isOpen={modalOpen}
            onClose={() => {
              setModalOpen(false);
              setActiveItem(null);
              setCreateType(null);
            }}
            onSave={handleSaveItem}
            onDelete={canInteract ? handleDeleteItem : undefined}
            readOnly={!canInteract}
            initialItem={activeItem}
            initialType={createType}
            spaces={spacesWithCurrent}
            defaultSpaceId={Number(id)}
            onUncomplete={canInteract ? (taskId) => handleTaskAction('uncomplete', taskId) : undefined}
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
                    onClick={() => handleTaskAction('complete', completingTask.id, completionNote)}
                    className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white"
                  >
                    Confirmar Conclusão
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABA 2: CHAT */}
      {tab === 'chat' && (
        <div className="flex flex-1 flex-col justify-between p-4">
          <div ref={chatContainerRef} className="space-y-3 overflow-y-auto pb-20">
            {messages.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-8 text-center">
                <p className="text-sm font-medium text-slate-600">Chat do espaço vazio</p>
                <p className="mt-1 text-xs text-slate-400">
                  Envie a primeira mensagem para alinhar as atividades com o grupo.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMe = msg.user_id === user?.id;
                const time = msg.created_at
                  ? new Date(msg.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
                  : '';
                return (
                  <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                    <span className="mb-1 px-1 text-[10px] font-medium text-slate-400">
                      {msg.sender?.name} • {time}
                    </span>
                    <div
                      className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        isMe
                          ? 'rounded-br-xs bg-indigo-600 text-white'
                          : 'rounded-bl-xs bg-white text-slate-800 shadow-2xs'
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {canInteract ? (
            <form
              onSubmit={handleSendMessage}
              className="fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom)*0.55)] left-0 right-0 z-20 mx-auto flex max-w-md gap-2 border-t border-slate-200 bg-slate-50 p-3"
            >
              <input
                type="text"
                placeholder="Digite uma mensagem para o espaço..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs focus:border-indigo-600 focus:outline-none"
              />
              <button
                type="submit"
                className="flex items-center justify-center rounded-xl bg-indigo-600 px-4 text-white active:bg-indigo-700"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <div className="fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom)*0.55)] left-0 right-0 mx-auto max-w-md bg-amber-50 p-2.5 text-center text-xs text-amber-800">
              Modo Visitante: você pode apenas visualizar o chat.
            </div>
          )}
        </div>
      )}

      {/* ABA 3: DASHBOARD, CÓDIGO DO ESPAÇO E EDIÇÃO */}
      {tab === 'dashboard' && stats && (
        <div className="space-y-4 p-4">
          {dashboardMsg && (
            <div className="rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-700">
              {dashboardMsg}
            </div>
          )}

          {/* Visitantes não recebem o código: poderiam entrar com outra conta como participante */}
          {canInteract && house.invite_code && (
            <div className="rounded-2xl bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Código do Espaço
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Quem entrar será {house.default_role === 'guest' ? 'Visitante' : 'Participante'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={copyInviteCode}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs font-bold text-slate-800 active:bg-slate-100"
                >
                  #{house.invite_code}
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-slate-400" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* EDITAR ESPAÇO (só o dono; recolhido por padrão) */}
          {isOwner && (
            <div className="rounded-2xl bg-white p-4 shadow-2xs">
              <button
                type="button"
                onClick={() => setEditSpaceExpanded((prev) => !prev)}
                className="flex w-full items-center justify-between text-left"
              >
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <Settings className="h-3.5 w-3.5" /> Editar Espaço
                </span>
                {editSpaceExpanded ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>

              {editSpaceExpanded && (
                <form
                  onSubmit={handleUpdateHouse}
                  className="mt-4 space-y-4 border-t border-slate-100 pt-4"
                >
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-slate-500">
                      Ícone do Espaço
                    </label>
                    <div className="grid grid-cols-10 gap-1.5">
                      {SPACE_ICON_OPTIONS.map((opt) => {
                        const IconComp = opt.icon;
                        const active = houseIcon === opt.id;
                        return (
                          <button
                            type="button"
                            key={opt.id}
                            onClick={() => setHouseIcon(opt.id)}
                            title={opt.label}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                              active
                                ? 'border-indigo-600 bg-indigo-50 text-indigo-600'
                                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                            }`}
                          >
                            <IconComp className="h-4 w-4" />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Nome do Espaço
                    </label>
                    <input
                      type="text"
                      required
                      value={houseName}
                      onChange={(e) => setHouseName(e.target.value)}
                      placeholder="Nome do espaço"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Descrição
                    </label>
                    <input
                      type="text"
                      value={houseDesc}
                      onChange={(e) => setHouseDesc(e.target.value)}
                      placeholder="Descrição do espaço"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>

                  <DefaultRoleSelector value={houseDefaultRole} onChange={setHouseDefaultRole} />

                  {/* CÓDIGO DE CONVITE: a troca vale na hora, independente do Salvar */}
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-slate-500">
                      Código de convite
                    </label>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                      <span className="font-mono text-xs font-bold text-slate-800">
                        #{house.invite_code}
                      </span>
                      <button
                        type="button"
                        onClick={handleRegenerateCode}
                        disabled={regeneratingCode}
                        className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 shadow-2xs hover:text-indigo-600 disabled:opacity-60"
                      >
                        <RefreshCw className={`h-3 w-3 ${regeneratingCode ? 'animate-spin' : ''}`} />
                        Gerar novo
                      </button>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-400">
                      O código atual deixa de funcionar imediatamente.
                    </p>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <span>
                      <span className="block text-xs font-semibold text-slate-800">Ranking da Semana</span>
                      <span className="block text-[11px] text-slate-500">
                        Mostrar quem mais concluiu tarefas no Resumo
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={houseRankingEnabled}
                      onChange={(e) => setHouseRankingEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                  </label>

                  {/* ADICIONAR AMIGOS AO ESPAÇO */}
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Adicionar Amigos
                    </label>
                    {friendsList.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-400">
                        Você ainda não possui amigos conectados na aba Social.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {friendsList.map((friend) => {
                          const alreadyInSpace = house.members?.some(
                            (hm: any) => hm.id === friend.id
                          );
                          const friendNick = friend.nickname || friend.name;

                          return (
                            <div
                              key={friend.id}
                              className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                            >
                              <div className="flex min-w-0 items-baseline gap-1.5">
                                <span className="truncate font-semibold text-slate-900">
                                  {friendNick}
                                </span>
                                <span className="shrink-0 font-mono text-[10px] text-slate-400">
                                  #{friend.id}
                                </span>
                              </div>

                              {alreadyInSpace ? (
                                <span className="text-[11px] font-medium text-slate-400">
                                  No espaço
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAddFriend(friend)}
                                  className="flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                                >
                                  <UserPlus className="h-3 w-3" /> Adicionar
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={savingHouse}
                      className="flex-1 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white"
                    >
                      {savingHouse ? 'Salvando...' : 'Salvar Alterações'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteHouse}
                      className="rounded-xl bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-600"
                    >
                      Excluir Espaço
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {totalWeekTasks > 0 && (
            <div className="rounded-2xl bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-700">Rendimento da Semana</span>
                <span className="text-indigo-600">{progressPercent}% concluído</span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white p-4 shadow-2xs">
              <p className="text-xs text-slate-500">Pendentes Total</p>
              <p className="mt-1 text-2xl font-bold text-amber-600">{stats.pending_total}</p>
            </div>
            <div className="rounded-2xl bg-white p-4 shadow-2xs">
              <p className="text-xs text-slate-500">Concluídas (Semana)</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">{stats.completed_this_week}</p>
            </div>
            <div className="rounded-2xl bg-white p-4 shadow-2xs">
              <p className="text-xs text-slate-500">Prioridade Alta</p>
              <p className="mt-1 text-2xl font-bold text-red-600">{stats.high_priority_pending}</p>
            </div>
            <div className="rounded-2xl bg-white p-4 shadow-2xs">
              <p className="text-xs text-slate-500">Vencem na Semana</p>
              <p className="mt-1 text-2xl font-bold text-indigo-600">{stats.due_this_week}</p>
            </div>
          </div>

          {/* RANKING DA SEMANA (Apelido preto + #ID cinza ao lado, estilo Discord) */}
          {showRanking && stats.ranking?.length > 0 && (
            <div className="rounded-2xl bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                <Trophy className="h-3.5 w-3.5 text-amber-500" /> Ranking da Semana
              </div>
              <div className="space-y-1.5">
                {stats.ranking.map((member: any, idx: number) => {
                  const fullMember = house.members?.find((hm: any) => hm.id === member.id);
                  const displayNick = member.nickname || fullMember?.nickname || member.name;

                  return (
                    <div
                      key={member.id}
                      onClick={() =>
                        setSelectedMember({
                          id: member.id,
                          name: member.name,
                          nickname: displayNick,
                          avatar: fullMember?.avatar,
                          role: fullMember?.pivot?.role || 'resident',
                        })
                      }
                      className="flex cursor-pointer items-center justify-between rounded-xl px-2 py-1.5 text-xs transition hover:bg-slate-50 active:bg-slate-100"
                    >
                      <div className="flex min-w-0 items-baseline gap-1.5">
                        <span className="font-bold text-slate-500">{idx + 1}º</span>
                        <span className="truncate font-semibold text-slate-950">{displayNick}</span>
                        <span className="shrink-0 font-mono text-[11px] text-slate-400">
                          #{member.id}
                        </span>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                        {member.completed_week_count} concluídas
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* PARTICIPANTES (Minimizado por padrão; expande ao clicar) */}
          <div className="rounded-2xl bg-white p-4 shadow-2xs">
            <button
              type="button"
              onClick={() => setMembersExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between text-left"
            >
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Participantes ({house.members.length})
              </span>
              {membersExpanded ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {membersExpanded && (
              <div className="mt-3 space-y-1 border-t border-slate-100 pt-2">
                {house.members.map((m: any) => {
                  const displayNick = m.nickname || m.name;

                  return (
                    <div
                      key={m.id}
                      onClick={() =>
                        setSelectedMember({
                          id: m.id,
                          name: m.name,
                          nickname: m.nickname,
                          avatar: m.avatar,
                          role: m.pivot?.role || 'resident',
                        })
                      }
                      className="flex cursor-pointer items-center justify-between rounded-xl px-2 py-2 transition hover:bg-slate-50 active:bg-slate-100"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-950">
                          {displayNick}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">{m.name}</p>
                      </div>

                      <span className="shrink-0 rounded-md bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase text-slate-600">
                        {m.pivot?.role === 'owner'
                          ? 'Dono'
                          : m.pivot?.role === 'resident'
                          ? 'Participante'
                          : 'Visitante'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {!isOwner && (
            <button
              onClick={handleLeaveHouse}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-red-50 py-3 text-xs font-semibold text-red-600"
            >
              <LogOut className="h-4 w-4" /> Sair deste Espaço
            </button>
          )}
        </div>
      )}

      {/* MODAL DE CONFIRMAÇÃO PARA ADICIONAR AMIGO AO ESPAÇO */}
      {confirmAddFriend && (
        <div
          onClick={() => setConfirmAddFriend(null)}
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs space-y-4 rounded-3xl bg-white p-5 text-center shadow-2xl"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">Convidar para o espaço?</h4>
              <p className="mt-1 text-xs text-slate-500">
                Enviar convite para{' '}
                <strong>{confirmAddFriend.nickname || confirmAddFriend.name}</strong> participar de{' '}
                <strong>"{house.name}"</strong>?
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmAddFriend(null)}
                className="flex-1 rounded-xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={addingFriend}
                onClick={handleConfirmAddFriendToSpace}
                className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {addingFriend ? 'Enviando...' : 'Sim, Convidar'}
              </button>
            </div>
          </div>
        </div>
      )}

      <MemberProfileModal
        member={selectedMember}
        currentUserId={user?.id}
        isOwner={isOwner}
        onClose={() => setSelectedMember(null)}
        onUpdateRole={handleRoleChange}
        onRemoveMember={handleRemoveMember}
      />
    </div>
  );
};