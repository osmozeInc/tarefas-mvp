<?php

namespace Tests\Feature;

use App\Models\House;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class TaskRecurrenceTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private House $house;

    protected function setUp(): void
    {
        parent::setUp();

        Carbon::setTestNow('2026-12-15 15:00:00');
        $this->user = User::factory()->create();
        $this->house = House::create(['name' => 'Espaço']);
        $this->house->members()->attach($this->user->id, ['role' => 'owner']);
        Sanctum::actingAs($this->user);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function makeTask(string $recurrence, ?string $dueDate): Task
    {
        return Task::create([
            'house_id' => $this->house->id,
            'created_by' => $this->user->id,
            'title' => 'Tarefa',
            'recurrence' => $recurrence,
            'due_date' => $dueDate,
        ]);
    }

    private function nextDue(Task $task): string
    {
        return Task::where('id', '!=', $task->id)->sole()->due_date->format('Y-m-d H:i:s');
    }

    /** Hoje é 15/12/2026 (terça). */
    public static function schedules(): array
    {
        return [
            'D+2 a cada 15 dias vai para D+17' => ['custom:15:days', '2026-12-17', '2027-01-01'],
            'quinzenal soma 15 dias' => ['biweekly', '2026-12-17', '2027-01-01'],
            'vence hoje' => ['weekly', '2026-12-15', '2026-12-22'],
            'semanal atrasada mantém o dia da semana' => ['weekly', '2026-12-12', '2026-12-19'],
            'atrasada por vários ciclos' => ['custom:15:days', '2026-10-01', '2026-12-30'],
            'ciclo que cairia hoje avança' => ['weekly', '2026-12-08', '2026-12-22'],
            'diária atrasada' => ['daily', '2026-12-01', '2026-12-16'],
            'a cada 2 semanas' => ['custom:2:weeks', '2026-12-17', '2026-12-31'],
            'dias úteis pula o fim de semana' => ['weekdays', '2026-12-18', '2026-12-21'],
            'dias úteis atrasada' => ['weekdays', '2026-12-01', '2026-12-16'],
            'mensal atrasada mantém o dia' => ['monthly', '2026-11-10', '2027-01-10'],
            'mensal no dia 31 não pula fevereiro' => ['monthly', '2027-01-31', '2027-02-28'],
            'mensal atrasada no dia 31 volta ao 31' => ['monthly', '2026-10-31', '2026-12-31'],
            'a cada 3 meses' => ['custom:3:months', '2026-08-20', '2027-02-20'],
            'anual em 29/02' => ['yearly', '2028-02-29', '2029-02-28'],
            'sem prazo conta a partir de hoje' => ['biweekly', null, '2026-12-30'],
            'mensal sem prazo' => ['monthly', null, '2027-01-15'],
        ];
    }

    #[DataProvider('schedules')]
    public function test_hub_next_due_date(string $recurrence, ?string $dueDate, string $expected): void
    {
        $task = $this->makeTask($recurrence, $dueDate);

        $this->postJson('/api/hub/action', [
            'action' => 'complete',
            'task_id' => $task->id,
            'client_date' => '2026-12-15',
        ])->assertOk();

        $this->assertSame("{$expected} 00:00:00", $this->nextDue($task));
    }

    #[DataProvider('schedules')]
    public function test_rest_next_due_date(string $recurrence, ?string $dueDate, string $expected): void
    {
        $task = $this->makeTask($recurrence, $dueDate);

        $this->patchJson("/api/houses/{$this->house->id}/tasks/{$task->id}/toggle", ['client_date' => '2026-12-15'])
            ->assertOk();

        $this->assertSame("{$expected} 00:00:00", $this->nextDue($task));
    }

    public function test_utc_day_change_does_not_skip_an_occurrence(): void
    {
        // 01:30 UTC do dia 16 = 22:30 do dia 15 em Brasília
        Carbon::setTestNow('2026-12-16 01:30:00');
        $task = $this->makeTask('weekly', '2026-12-09');

        $this->postJson('/api/hub/action', [
            'action' => 'complete',
            'task_id' => $task->id,
            'client_date' => '2026-12-15',
        ])->assertOk();

        $this->assertSame('2026-12-16 00:00:00', $this->nextDue($task));
    }
}
