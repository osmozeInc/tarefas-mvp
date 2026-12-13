<?php

namespace Tests\Feature;

use App\Models\House;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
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
}
