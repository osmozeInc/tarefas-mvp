<?php

namespace Tests\Feature;

use App\Models\House;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\TestCase;

class SpaceSettingsTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $resident;

    private House $house;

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

        $this->house = House::create(['name' => 'Casa']);
        $this->house->members()->attach($this->owner->id, ['role' => 'owner']);
        $this->house->members()->attach($this->resident->id, ['role' => 'resident']);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function makeTask(array $attributes = []): Task
    {
        return Task::create([
            'house_id' => $this->house->id,
            'created_by' => $this->owner->id,
            'title' => 'Tarefa',
            ...$attributes,
        ]);
    }

    private function complete(Task $task, ?string $clientDate = null)
    {
        Sanctum::actingAs($this->resident);

        return $this->postJson('/api/hub/action', array_filter([
            'action' => 'complete',
            'task_id' => $task->id,
            'client_date' => $clientDate,
        ]));
    }

    // ---- contadores ----

    public function test_lists_and_notes_are_not_counted_as_pending(): void
    {
        $this->makeTask(['type' => 'task']);
        $this->makeTask(['type' => 'task', 'priority' => 'high']);
        $this->makeTask(['type' => 'list']);
        $this->makeTask(['type' => 'note', 'priority' => 'high']);
        $this->makeTask(['type' => 'task', 'completed_at' => now()]);
        $this->makeTask(['type' => 'list', 'completed_at' => now()]);

        Sanctum::actingAs($this->resident);

        $this->getJson("/api/houses/{$this->house->id}/dashboard")
            ->assertOk()
            ->assertJsonPath('pending_total', 2)
            ->assertJsonPath('high_priority_pending', 1)
            ->assertJsonPath('completed_this_week', 1);

        $this->getJson('/api/hub/state')->assertOk()->assertJsonPath('spaces.0.pending_tasks_count', 2);
        $this->getJson('/api/houses')->assertOk()->assertJsonPath('0.pending_tasks_count', 2);
    }

    // ---- recorrência ----

    public function test_next_occurrence_uses_device_date_late_at_night(): void
    {
        // 01:30 UTC do dia 13 = 22:30 do dia 12 em Brasília
        Carbon::setTestNow('2026-12-13 01:30:00');
        $task = $this->makeTask(['recurrence' => 'daily', 'due_date' => '2026-12-12']);

        $this->complete($task, '2026-12-12')->assertOk();

        $next = Task::where('id', '!=', $task->id)->sole();
        $this->assertSame('2026-12-13 00:00:00', $next->due_date->format('Y-m-d H:i:s'));
    }

    public function test_next_occurrence_ignores_implausible_device_date(): void
    {
        Carbon::setTestNow('2026-12-13 15:00:00');
        $task = $this->makeTask(['recurrence' => 'weekly', 'due_date' => '2026-12-01']);

        $this->complete($task, '2026-11-01')->assertOk();

        $next = Task::where('id', '!=', $task->id)->sole();
        $this->assertSame('2026-12-20', $next->due_date->format('Y-m-d'));
    }

    public function test_completing_early_keeps_the_schedule(): void
    {
        Carbon::setTestNow('2026-12-13 15:00:00');
        $task = $this->makeTask(['recurrence' => 'monthly', 'due_date' => '2026-12-20']);

        $this->complete($task, '2026-12-13')->assertOk();

        $next = Task::where('id', '!=', $task->id)->sole();
        $this->assertSame('2027-01-20', $next->due_date->format('Y-m-d'));
    }

    public function test_completing_twice_creates_a_single_next_occurrence(): void
    {
        $task = $this->makeTask(['recurrence' => 'daily', 'due_date' => now()->toDateString()]);

        $this->complete($task)->assertOk();
        $this->complete($task)->assertOk();

        $this->assertSame(2, Task::count());
    }

    // ---- papel padrão na entrada ----

    private function roleOf(User $user): ?string
    {
        return $this->house->members()->where('users.id', $user->id)->first()?->pivot->role;
    }

    public function test_join_by_code_uses_space_default_role(): void
    {
        $newcomer = User::factory()->create();
        Sanctum::actingAs($newcomer);
        $this->postJson('/api/hub/action', ['action' => 'join_space', 'invite_code' => $this->house->invite_code])->assertOk();
        $this->assertSame('resident', $this->roleOf($newcomer));

        $this->house->update(['default_role' => 'guest']);
        $visitor = User::factory()->create();
        Sanctum::actingAs($visitor);
        $this->postJson('/api/hub/action', ['action' => 'join_space', 'invite_code' => strtolower($this->house->invite_code)])->assertOk();
        $this->assertSame('guest', $this->roleOf($visitor));

        // Rota REST de entrada segue a mesma regra
        $restVisitor = User::factory()->create();
        Sanctum::actingAs($restVisitor);
        $this->postJson('/api/houses/join', ['invite_code' => $this->house->invite_code])->assertOk();
        $this->assertSame('guest', $this->roleOf($restVisitor));
    }

    public function test_accepted_invite_uses_space_default_role(): void
    {
        $this->house->update(['default_role' => 'guest']);
        $friend = User::factory()->create();

        Sanctum::actingAs($this->resident);
        $this->postJson('/api/social/action', [
            'action' => 'send_space_invite',
            'house_id' => $this->house->id,
            'target_id' => $friend->id,
        ])->assertOk();

        $inviteId = DB::table('space_invitations')->where('invitee_id', $friend->id)->value('id');
        Sanctum::actingAs($friend);
        $this->postJson('/api/social/action', [
            'action' => 'respond_space_invite',
            'request_id' => $inviteId,
            'decision' => 'accept',
        ])->assertOk();

        $this->assertSame('guest', $this->roleOf($friend));
    }

    public function test_default_role_is_configurable_but_never_owner(): void
    {
        Sanctum::actingAs($this->owner);

        $created = $this->postJson('/api/hub/action', [
            'action' => 'create_space',
            'name' => 'Visitantes por padrão',
            'default_role' => 'guest',
        ])->assertCreated();
        $this->assertSame('guest', House::findOrFail($created->json('house.id'))->default_role);

        $this->postJson('/api/hub/action', ['action' => 'create_space', 'name' => 'X', 'default_role' => 'owner'])
            ->assertUnprocessable();

        $this->postJson('/api/hub/action', [
            'action' => 'update_space',
            'house_id' => $this->house->id,
            'default_role' => 'owner',
        ])->assertUnprocessable();

        $this->postJson('/api/hub/action', [
            'action' => 'update_space',
            'house_id' => $this->house->id,
            'default_role' => 'guest',
        ])->assertOk();
        $this->assertSame('guest', $this->house->fresh()->default_role);
        $this->assertSame(2, $this->house->members()->count());
    }

    // ---- código de convite ----

    public function test_only_owner_regenerates_invite_code_and_old_code_stops_working(): void
    {
        $oldCode = $this->house->invite_code;

        Sanctum::actingAs($this->resident);
        $this->postJson('/api/hub/action', ['action' => 'regenerate_invite_code', 'house_id' => $this->house->id])
            ->assertForbidden();

        Sanctum::actingAs($this->owner);
        $newCode = $this->postJson('/api/hub/action', ['action' => 'regenerate_invite_code', 'house_id' => $this->house->id])
            ->assertOk()
            ->assertJsonPath('house.id', $this->house->id)
            ->json('house.invite_code');

        $this->assertNotSame($oldCode, $newCode);
        $this->assertMatchesRegularExpression('/^[A-HJKMNP-Z2-9]{8}$/', $newCode);

        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/hub/action', ['action' => 'join_space', 'invite_code' => $oldCode])->assertNotFound();
        $this->postJson('/api/hub/action', ['action' => 'join_space', 'invite_code' => $newCode])->assertOk();
    }

    public function test_guests_do_not_receive_the_invite_code(): void
    {
        $guest = User::factory()->create();
        $this->house->members()->attach($guest->id, ['role' => 'guest']);

        Sanctum::actingAs($guest);
        $this->getJson('/api/hub/state')->assertOk()->assertJsonMissingPath('spaces.0.invite_code');
        $this->getJson("/api/houses/{$this->house->id}")->assertOk()->assertJsonMissingPath('invite_code');
        $this->getJson('/api/houses')->assertOk()->assertJsonMissingPath('0.invite_code');

        Sanctum::actingAs($this->resident);
        $this->getJson('/api/hub/state')->assertOk()->assertJsonPath('spaces.0.invite_code', $this->house->invite_code);
        $this->getJson("/api/houses/{$this->house->id}")->assertOk()->assertJsonPath('invite_code', $this->house->invite_code);
    }
}
