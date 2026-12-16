<?php

namespace Tests\Feature;

use App\Models\BugReport;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BugReportTest extends TestCase
{
    use RefreshDatabase;

    private const VALID = [
        'type' => 'broken',
        'description' => 'O botão Concluir não responde na segunda tentativa.',
    ];

    public function test_requires_authentication(): void
    {
        $this->postJson('/api/bug-reports', self::VALID)->assertUnauthorized();
        $this->assertSame(0, BugReport::count());
    }

    public function test_stores_the_report_with_known_context_only(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->withHeader('User-Agent', 'Navegador de Teste')
            ->postJson('/api/bug-reports', [
                ...self::VALID,
                'context' => [
                    'screen' => '/houses/12',
                    'theme' => 'indigo',
                    'font_size' => 'large',
                    'viewport' => '390x844@3',
                    'display_mode' => 'app',
                    'token' => 'segredo',
                ],
            ])->assertCreated();

        $report = BugReport::sole();
        $this->assertSame($user->id, $report->user_id);
        $this->assertSame('broken', $report->type);
        $this->assertEquals([
            'screen' => '/houses/12',
            'theme' => 'indigo',
            'font_size' => 'large',
            'viewport' => '390x844@3',
            'display_mode' => 'app',
            'user_agent' => 'Navegador de Teste',
        ], $report->context);
    }

    public function test_odd_context_does_not_block_the_report(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->postJson('/api/bug-reports', [
            ...self::VALID,
            'context' => ['screen' => str_repeat('a', 500), 'theme' => ['x' => 1], 'viewport' => null],
        ])->assertCreated();
        $this->postJson('/api/bug-reports', [...self::VALID, 'context' => 'texto'])->assertCreated();

        $context = BugReport::first()->context;
        $this->assertSame(120, strlen($context['screen']));
        $this->assertArrayNotHasKey('theme', $context);
        $this->assertArrayNotHasKey('viewport', $context);
    }

    public function test_validates_type_and_description(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->postJson('/api/bug-reports', ['type' => 'outro', 'description' => 'curto'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'type' => 'Escolha o tipo do problema.',
                'description' => 'Conte um pouco mais',
            ]);
        $this->postJson('/api/bug-reports', ['type' => 'visual', 'description' => str_repeat('a', 2001)])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('description');

        $this->assertSame(0, BugReport::count());
    }

    public function test_limits_repeated_reports_per_user(): void
    {
        Sanctum::actingAs(User::factory()->create());

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/bug-reports', self::VALID)->assertCreated();
        }
        $this->postJson('/api/bug-reports', self::VALID)->assertTooManyRequests();

        // O limite é por usuário: outra pessoa continua conseguindo enviar
        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/bug-reports', self::VALID)->assertCreated();
    }

    public function test_report_survives_account_deletion_without_author(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);
        $this->postJson('/api/bug-reports', self::VALID)->assertCreated();

        $user->delete();

        $this->assertNull(BugReport::sole()->user_id);
    }
}
