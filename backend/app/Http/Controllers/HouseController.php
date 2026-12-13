<?php

namespace App\Http\Controllers;

use App\Enums\HouseRole;
use App\Models\House;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

class HouseController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $houses = $request->user()
            ->houses()
            ->withCount([
                'members',
                'tasks as pending_tasks_count' => fn ($q) => $q->whereNull('completed_at')->actionable(),
                'tasks as open_items_count' => fn ($q) => $q->whereNull('completed_at')->listsAndNotes(),
            ])
            ->get()
            ->each(fn (House $house) => $house->pivot?->role === HouseRole::GUEST->value
                ? $house->makeHidden('invite_code')
                : null);

        return response()->json($houses);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'description' => 'nullable|string|max:255',
            'default_role' => ['sometimes', Rule::in(House::JOINABLE_ROLES)],
        ]);

        $house = House::create($data);
        $house->members()->attach($request->user()->id, ['role' => HouseRole::OWNER->value]);

        return response()->json($house->load(House::MEMBERS_PUBLIC), 201);
    }

    public function show(Request $request, House $house): JsonResponse
    {
        Gate::authorize('view', $house);

        // Visitante não recebe o código: com ele poderia entrar de novo por outra conta
        if ($house->getUserRole($request->user()) === HouseRole::GUEST) {
            $house->makeHidden('invite_code');
        }

        return response()->json($house->load(House::MEMBERS_PUBLIC));
    }

    public function update(Request $request, House $house): JsonResponse
    {
        Gate::authorize('manage', $house);

        $data = $request->validate([
            'name' => 'required|string|max:120',
            'description' => 'nullable|string|max:255',
            'default_role' => ['sometimes', Rule::in(House::JOINABLE_ROLES)],
            'ranking_enabled' => 'sometimes|boolean',
        ]);

        $house->update($data);

        return response()->json($house->load(House::MEMBERS_PUBLIC));
    }

    public function destroy(House $house): JsonResponse
    {
        Gate::authorize('manage', $house);
        $house->delete();

        return response()->json(['message' => 'Espaço excluído.']);
    }

    public function joinByCode(Request $request): JsonResponse
    {
        $data = $request->validate([
            'invite_code' => 'required|string',
        ]);

        $house = House::where('invite_code', strtoupper($data['invite_code']))->firstOrFail();

        // Só entra quem ainda não é membro: reentrar nunca altera o papel atual
        if (! $house->members()->where('users.id', $request->user()->id)->exists()) {
            $house->members()->attach($request->user()->id, ['role' => $house->joinRole()]);
        }

        return response()->json($house);
    }

    public function leave(Request $request, House $house): JsonResponse
    {
        Gate::authorize('view', $house);

        if ($house->getUserRole($request->user()) === HouseRole::OWNER) {
            return response()->json([
                'message' => 'Transfira a propriedade para outro participante ou exclua o espaço.',
            ], 422);
        }

        $house->members()->detach($request->user()->id);

        return response()->json(['message' => 'Você saiu do espaço.']);
    }

    public function updateMemberRole(Request $request, House $house, User $member): JsonResponse
    {
        Gate::authorize('manage', $house);

        $data = $request->validate([
            'role' => ['required', new Enum(HouseRole::class)],
        ]);

        $house->members()->updateExistingPivot($member->id, ['role' => $data['role']]);

        return response()->json(['message' => 'Papel atualizado.']);
    }

    public function removeMember(Request $request, House $house, User $member): JsonResponse
    {
        Gate::authorize('manage', $house);

        if ($request->user()->id === $member->id) {
            return response()->json(['message' => 'O dono não pode remover a si mesmo.'], 422);
        }

        $house->members()->detach($member->id);

        return response()->json(['message' => 'Participante removido do espaço.']);
    }

    public function dashboard(House $house): JsonResponse
    {
        Gate::authorize('view', $house);

        $startOfWeek = now()->startOfWeek();
        $endOfWeek = now()->endOfWeek();

        // Ranking desligado pelo dono: nem calcula
        $ranking = ! $house->ranking_enabled ? [] : $house->members()
            ->withCount([
                'assignedTasks as completed_week_count' => fn ($q) => $q
                    ->actionable()
                    ->where('house_id', $house->id)
                    ->whereBetween('completed_at', [$startOfWeek, $endOfWeek]),
            ])
            ->orderByDesc('completed_week_count')
            ->get(['users.id', 'users.name']);

        return response()->json([
            // Listas e notas não são pendências: todos os contadores usam só tarefas
            'pending_total' => $house->tasks()->actionable()->whereNull('completed_at')->count(),
            'completed_this_week' => $house->tasks()->actionable()->whereBetween('completed_at', [$startOfWeek, $endOfWeek])->count(),
            'due_this_week' => $house->tasks()->actionable()->whereNull('completed_at')->whereBetween('due_date', [$startOfWeek, $endOfWeek])->count(),
            'high_priority_pending' => $house->tasks()->actionable()->whereNull('completed_at')->where('priority', 'high')->count(),
            'ranking' => $ranking,
        ]);
    }
}