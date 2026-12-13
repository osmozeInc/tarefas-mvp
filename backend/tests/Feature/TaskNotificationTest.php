<?php

namespace Tests\Feature;

use App\Models\House;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Laravel\Sanctum\Sanctum;
use NotificationChannels\WebPush\WebPushChannel;
use RuntimeException;
use Tests\TestCase;

class TaskNotificationTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $first;

    private User $second;

    private House $house;

    protected function setUp(): void
    {
        parent::setUp();

        $this->owner = User::factory()->create();
        $this->first = User::factory()->create();
        $this->second = User::factory()->create();

        $this->house = House::create(['name' => 'Espaço']);
        $this->house->members()->attach($this->owner->id, ['role' => 'owner']);
        $this->house->members()->attach($this->first->id, ['role' => 'resident']);
        $this->house->members()->attach($this->second->id, ['role' => 'resident']);

        // Simula o WebPush quebrado em produção (ex.: extensão GMP ausente)
        $this->app->instance(WebPushChannel::class, new class
        {
            public function send(object $notifiable, object $notification): void
            {
                throw new RuntimeException('push indisponível');
            }
        });

        Exceptions::fake();
        Sanctum::actingAs($this->owner);
    }

    public function test_push_failure_does_not_break_rest_create_and_every_mention_is_recorded(): void
    {
        $this->postJson("/api/houses/{$this->house->id}/tasks", [
            'title' => 'Comprar pão',
            'priority' => 'medium',
            'mentioned_user_ids' => [$this->first->id, $this->second->id],
        ])->assertCreated();

        $this->assertSame(1, $this->first->notifications()->count());
        $this->assertSame(1, $this->second->notifications()->count());
        Exceptions::assertReportedCount(2);
        Exceptions::assertReported(RuntimeException::class);
    }

    public function test_push_failure_does_not_break_rest_update(): void
    {
        $task = Task::create([
            'house_id' => $this->house->id,
            'title' => 'Lavar louça',
            'priority' => 'medium',
            'created_by' => $this->owner->id,
        ]);

        $this->putJson("/api/houses/{$this->house->id}/tasks/{$task->id}", [
            'mentioned_user_ids' => [$this->first->id],
        ])->assertOk();

        $this->assertSame(1, $this->first->notifications()->count());
        Exceptions::assertReportedCount(1);
    }
}
