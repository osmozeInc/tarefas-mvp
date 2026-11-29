import React, { useEffect, useState } from 'react';
import {
  X,
  UserPlus,
  UserCheck,
  Clock,
  Pencil,
  UserMinus,
  AlertTriangle,
} from 'lucide-react';
import api from '../services/api';
import { UserAvatar } from '../pages/SecondaryPages';

interface MemberSummary {
  id: number;
  name?: string;
  nickname?: string | null;
  avatar?: string | null;
  role?: string;
}

interface MemberProfileModalProps {
  member: MemberSummary | null;
  currentUserId?: number;
  isOwner: boolean;
  onClose: () => void;
  onUpdateRole: (memberId: number, role: string) => Promise<void>;
  onRemoveMember: (memberId: number) => Promise<void>;
}

interface ProfileData {
  id: number;
  name: string;
  nickname?: string | null;
  avatar?: string | null;
  bio?: string | null;
  status_text?: string | null;
  friendship_status: 'none' | 'pending_sent' | 'pending_received' | 'accepted';
  request_id?: number | null;
}

const ROLE_LABELS: Record<string, string> = {
  owner: 'Admin',
  resident: 'Membro',
  guest: 'Visitante',
};

export const MemberProfileModal: React.FC<MemberProfileModalProps> = ({
  member,
  currentUserId,
  isOwner,
  onClose,
  onUpdateRole,
  onRemoveMember,
}) => {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(false);
  const [socialBusy, setSocialBusy] = useState(false);

  const [editingRole, setEditingRole] = useState(false);
  const [selectedRole, setSelectedRole] = useState('resident');
  const [savingRole, setSavingRole] = useState(false);

  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!member) {
      setProfile(null);
      setEditingRole(false);
      setConfirmRemove(false);
      return;
    }

    setSelectedRole(member.role || 'resident');
    setEditingRole(false);
    setConfirmRemove(false);
    setLoading(true);

    api
      .get(`/social/profile/${member.id}`)
      .then((res) => setProfile(res.data))
      .catch(() => {
        setProfile({
          id: member.id,
          name: member.name || 'Usuário',
          nickname: member.nickname,
          avatar: member.avatar,
          friendship_status: 'none',
        });
      })
      .finally(() => setLoading(false));
  }, [member]);

  if (!member) return null;

  const isMe = member.id === currentUserId;
  const displayName =
    profile?.nickname || member.nickname || profile?.name || member.name || 'Usuário';
  const currentRole = member.role || 'resident';

  const handleConnect = async () => {
    if (!profile || socialBusy) return;
    setSocialBusy(true);
    try {
      if (profile.friendship_status === 'pending_received' && profile.request_id) {
        await api.post('/social/action', {
          action: 'respond_friend_request',
          request_id: profile.request_id,
          decision: 'accept',
        });
        setProfile({ ...profile, friendship_status: 'accepted', request_id: null });
      } else {
        await api.post('/social/action', {
          action: 'send_friend_request',
          target_id: profile.id,
        });
        setProfile({ ...profile, friendship_status: 'pending_sent' });
      }
    } finally {
      setSocialBusy(false);
    }
  };

  const handleSaveRole = async () => {
    if (savingRole) return;
    setSavingRole(true);
    try {
      await onUpdateRole(member.id, selectedRole);
      setEditingRole(false);
    } finally {
      setSavingRole(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (removing) return;
    setRemoving(true);
    try {
      await onRemoveMember(member.id);
      setConfirmRemove(false);
      onClose();
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 shadow-2xl"
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">Perfil do Participante</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Identidade (Foto + Apelido preto + #ID cinza estilo Discord) */}
        <div className="flex items-center gap-3.5">
          <UserAvatar
            user={{
              name: profile?.name || member.name,
              nickname: profile?.nickname || member.nickname,
              avatar: profile?.avatar || member.avatar,
            }}
            sizeClass="h-14 w-14 text-lg"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1.5">
              <p className="truncate text-base font-bold text-slate-950">{displayName}</p>
              <span className="shrink-0 font-mono text-xs font-medium text-slate-400">
                #{member.id}
              </span>
              
            </div>
            
            <p className="mt-0.5 truncate text-xs text-slate-500">{member.name}</p>
          </div>
        </div>

        {/* Bio */}
        {loading ? (
          <div className="animate-pulse space-y-2 py-2">
            <div className="h-3 w-3/4 rounded bg-slate-100" />
            <div className="h-3 w-1/2 rounded bg-slate-100" />
          </div>
        ) : (
          profile?.bio && (
            <div className="border-t border-slate-100 pt-3">
              <span className="block text-[11px] font-medium text-slate-400">Sobre</span>
              <p className="mt-1 text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                {profile.bio}
              </p>
            </div>
          )
        )}

        {/* Botão de Conexão / Amizade (apenas para outros usuários) */}
        {!isMe && !loading && profile && (
          <div className="border-t border-slate-100 pt-3">
            {profile.friendship_status === 'accepted' ? (
              <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-50 py-2.5 text-xs font-semibold text-emerald-700">
                <UserCheck className="h-4 w-4" /> Vocês são amigos
              </div>
            ) : profile.friendship_status === 'pending_sent' ? (
              <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-50 py-2.5 text-xs font-semibold text-amber-700">
                <Clock className="h-4 w-4" /> Solicitação de amizade enviada
              </div>
            ) : (
              <button
                type="button"
                disabled={socialBusy}
                onClick={handleConnect}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white transition active:scale-[0.99] disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                {socialBusy
                  ? 'Enviando...'
                  : profile.friendship_status === 'pending_received'
                  ? 'Aceitar solicitação de amizade'
                  : 'Adicionar amigo'}
              </button>
            )}
          </div>
        )}

        {/* Permissão no Espaço (Texto limpo por padrão; edição só ao clicar em Editar) */}
        <div className="border-t border-slate-100 pt-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="block text-[11px] font-medium text-slate-400">
                Permissão neste espaço
              </span>
              {!editingRole && (
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {ROLE_LABELS[currentRole] || 'Membro'}
                </p>
              )}
            </div>

            {isOwner && !isMe && !editingRole && (
              <button
                type="button"
                onClick={() => setEditingRole(true)}
                className="flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                <Pencil className="h-3.5 w-3.5" /> Editar
              </button>
            )}
          </div>

          {isOwner && !isMe && editingRole && (
            <div className="mt-2.5 space-y-3">
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
              >
                <option value="owner">Admin</option>
                <option value="resident">Membro</option>
                <option value="guest">Visitante</option>
              </select>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRole(currentRole);
                    setEditingRole(false);
                  }}
                  className="flex-1 rounded-xl bg-slate-100 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={savingRole}
                  onClick={handleSaveRole}
                  className="flex-1 rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {savingRole ? 'Salvando...' : 'Salvar Permissão'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setConfirmRemove(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-red-50 py-2 text-xs font-semibold text-red-600 hover:bg-red-100"
              >
                <UserMinus className="h-3.5 w-3.5" /> Remover participante do espaço
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modal próprio de confirmação para remover do espaço */}
      {confirmRemove && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setConfirmRemove(false);
          }}
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs space-y-4 rounded-3xl bg-white p-5 text-center shadow-2xl"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">Remover participante?</h4>
              <p className="mt-1 text-xs text-slate-500">
                Tem certeza que deseja remover <strong>{displayName}</strong> deste espaço?
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmRemove(false)}
                className="flex-1 rounded-xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={removing}
                onClick={handleConfirmRemove}
                className="flex-1 rounded-xl bg-red-600 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {removing ? 'Removendo...' : 'Sim, Remover'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};