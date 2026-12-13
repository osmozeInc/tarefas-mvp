<?php

namespace Tests\Feature;

use App\Models\House;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

class HubAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $resident;

    private User $guest;

    private User $outsider;

    private House $house;

    private Task $task;

    // Trava de segurança: nunca recriar o schema fora do SQLite em memória.
    protected function beforeRefreshingDatabase(): void
    {
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new RuntimeException('Testes devem rodar em SQLite :memory:. Rode `php artisan config:clear`.');
        }
    }

    protected function setUp(): void
    {
        parent::setUp();

        $this->owner = User::factory()->create();
        $this->resident = User::factory()->create();
        $this->guest = User::factory()->create();
        $this->outsider = User::factory()->create();

        $this->house = $this->makeHouse($this->owner, [
            $this->resident->id => 'resident',
            $this->guest->id => 'guest',
        ]);

        $this->task = Task::create([
            'house_id' => $this->house->id,
            'created_by' => $this->owner->id,
            'title' => 'Lavar louça',
        ]);
    }

    private function makeHouse(User $owner, array $others = []): House
    {
        $house = House::create(['name' => 'Espaço de '.$owner->name]);
        $house->members()->attach($owner->id, ['role' => 'owner']);
        foreach ($others as $userId => $role) {
            $house->members()->attach($userId, ['role' => $role]);
        }

        return $house;
    }

    private function hubAction(User $as, array $payload)
    {
        Sanctum::actingAs($as);

        return $this->postJson('/api/hub/action', $payload);
    }

    // ---- create ----

    public function test_outsider_and_guest_cannot_create_in_space(): void
    {
        foreach ([$this->outsider, $this->guest] as $user) {
            $this->hubAction($user, ['action' => 'create', 'house_id' => $this->house->id, 'title' => 'X'])
                ->assertForbidden();
        }

        $this->assertSame(1, Task::count());
    }

    public function test_resident_can_create_and_non_members_are_dropped_from_assignees_and_mentions(): void
    {
        $response = $this->hubAction($this->resident, [
            'action' => 'create',
            'house_id' => $this->house->id,
            'title' => 'Comprar pão',
            'assigned_to_ids' => [$this->outsider->id, $this->owner->id],
            'mentioned_user_ids' => [$this->outsider->id],
        ])->assertCreated();

        $task = Task::findOrFail($response->json('task.id'));
        $this->assertSame([$this->owner->id], $task->assignees()->pluck('users.id')->all());
        $this->assertSame($this->owner->id, $task->assigned_to);
        $this->assertSame(0, $task->mentionedUsers()->count());
    }

    // ---- ações sobre tarefa existente ----

    public static function taskActions(): array
    {
        return [
            'update' => [['action' => 'update', 'title' => 'Hackeado']],
            'delete' => [['action' => 'delete']],
            'complete' => [['action' => 'complete']],
            'uncomplete' => [['action' => 'uncomplete']],
            'start_progress' => [['action' => 'start_progress']],
            'stop_progress' => [['action' => 'stop_progress']],
            'mark_notified' => [['action' => 'mark_notified']],
        ];
    }

    #[DataProvider('taskActions')]
    public function test_outsider_and_guest_cannot_act_on_task(array $payload): void
    {
        foreach ([$this->outsider, $this->guest] as $user) {
            $this->hubAction($user, $payload + ['task_id' => $this->task->id])->assertForbidden();
        }

        $this->task->refresh();
        $this->assertSame('Lavar louça', $this->task->title);
        $this->assertNull($this->task->completed_at);
    }

    public function test_resident_can_complete_task_and_completer_is_recorded(): void
    {
        $this->hubAction($this->resident, ['action' => 'complete', 'task_id' => $this->task->id])->assertOk();

        $this->task->refresh();
        $this->assertNotNull($this->task->completed_at);
        $this->assertSame($this->resident->id, $this->task->completed_by);
    }

    public function test_cannot_move_task_to_space_without_write_access(): void
    {
        $foreign = $this->makeHouse($this->outsider);

        $this->hubAction($this->resident, [
            'action' => 'update',
            'task_id' => $this->task->id,
            'house_id' => $foreign->id,
        ])->assertForbidden();

        $this->assertSame($this->house->id, $this->task->fresh()->house_id);
    }

    // ---- update_space ----

    public function test_only_owner_can_update_space(): void
    {
        $this->hubAction($this->resident, [
            'action' => 'update_space',
            'house_id' => $this->house->id,
            'name' => 'Tomado',
        ])->assertForbidden();

        $this->assertNotSame('Tomado', $this->house->fresh()->name);
    }

    public function test_update_space_keeps_roles_and_new_members_only_get_pending_invite(): void
    {
        $this->hubAction($this->owner, [
            'action' => 'update_space',
            'house_id' => $this->house->id,
            'name' => 'Renomeado',
            'member_ids' => [$this->owner->id, $this->resident->id, $this->guest->id, $this->outsider->id],
        ])->assertOk();

        $roles = $this->house->members()->get()->mapWithKeys(fn ($m) => [$m->id => $m->pivot->role]);
        $this->assertSame('guest', $roles[$this->guest->id]);
        $this->assertSame('resident', $roles[$this->resident->id]);
        $this->assertArrayNotHasKey($this->outsider->id, $roles->all());

        $this->assertDatabaseHas('space_invitations', [
            'house_id' => $this->house->id,
            'invitee_id' => $this->outsider->id,
            'status' => 'pending',
        ]);
    }

    // ---- send_space_invite ----

    public function test_cannot_invite_self_to_space(): void
    {
        Sanctum::actingAs($this->outsider);

        $this->postJson('/api/social/action', [
            'action' => 'send_space_invite',
            'house_id' => $this->house->id,
            'target_id' => $this->outsider->id,
        ])->assertUnprocessable();

        $this->assertDatabaseCount('space_invitations', 0);
    }

    public function test_outsider_and_guest_cannot_send_space_invite(): void
    {
        $friend = User::factory()->create();

        foreach ([$this->outsider, $this->guest] as $user) {
            Sanctum::actingAs($user);
            $this->postJson('/api/social/action', [
                'action' => 'send_space_invite',
                'house_id' => $this->house->id,
                'target_id' => $friend->id,
            ])->assertForbidden();
        }

        $this->assertDatabaseCount('space_invitations', 0);
    }

    public function test_resident_can_send_space_invite_and_notification_is_stored(): void
    {
        $friend = User::factory()->create();
        Sanctum::actingAs($this->resident);

        $this->postJson('/api/social/action', [
            'action' => 'send_space_invite',
            'house_id' => $this->house->id,
            'target_id' => $friend->id,
        ])->assertOk();

        $this->assertDatabaseHas('space_invitations', ['house_id' => $this->house->id, 'invitee_id' => $friend->id]);
        $this->assertDatabaseHas('notifications', [
            'notifiable_id' => $friend->id,
            'type' => 'App\\Notifications\\SocialNotification',
        ]);
        $this->assertSame('/friends', json_decode(DB::table('notifications')->value('data'), true)['url']);
    }

    // ---- rotas do Hub ----

    public function test_hub_state_has_no_briefing_and_legacy_routes_still_work(): void
    {
        Sanctum::actingAs($this->resident);

        $this->getJson('/api/hub/state')
            ->assertOk()
            ->assertJsonMissingPath('briefing')
            ->assertJsonPath('spaces.0.id', $this->house->id);

        $this->getJson('/api/jarvis/state')->assertOk();
        $this->postJson('/api/jarvis/action', ['action' => 'start_progress', 'task_id' => $this->task->id])->assertOk();
        $this->postJson('/api/jarvis/action', ['action' => 'delete', 'task_id' => $this->task->id])->assertOk();
    }

    public function test_jarvis_assistant_routes_were_removed(): void
    {
        Sanctum::actingAs($this->resident);

        $this->postJson('/api/jarvis/voice', ['text' => 'anotar algo'])->assertNotFound();
        $this->postJson('/api/jarvis/webhook-google', ['user_id' => $this->resident->id])->assertNotFound();
    }

    // ---- REST ----

    public function test_rest_update_rejects_completed_task(): void
    {
        $this->task->update(['completed_at' => now()]);
        Sanctum::actingAs($this->resident);

        $this->putJson("/api/houses/{$this->house->id}/tasks/{$this->task->id}", ['title' => 'Novo'])
            ->assertUnprocessable();

        $this->assertSame('Lavar louça', $this->task->fresh()->title);
    }

    public function test_rest_task_routes_require_task_to_belong_to_space(): void
    {
        $myHouse = $this->makeHouse($this->outsider);
        Sanctum::actingAs($this->outsider);

        $this->deleteJson("/api/houses/{$myHouse->id}/tasks/{$this->task->id}")->assertNotFound();

        $this->assertNotNull($this->task->fresh());
    }

    public function test_social_state_only_offers_spaces_where_user_can_invite(): void
    {
        Sanctum::actingAs($this->guest);
        $this->getJson('/api/social/state')->assertOk()->assertJsonCount(0, 'my_spaces');

        Sanctum::actingAs($this->resident);
        $this->getJson('/api/social/state')->assertOk()->assertJsonPath('my_spaces.0.id', $this->house->id);
    }

    public function test_rejoining_by_code_never_changes_existing_role(): void
    {
        foreach ([$this->guest, $this->owner] as $user) {
            Sanctum::actingAs($user);
            $this->postJson('/api/houses/join', ['invite_code' => $this->house->invite_code])->assertOk();
        }

        $roles = $this->house->members()->get()->mapWithKeys(fn ($m) => [$m->id => $m->pivot->role]);
        $this->assertSame('guest', $roles[$this->guest->id]);
        $this->assertSame('owner', $roles[$this->owner->id]);
    }
}
