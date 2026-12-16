<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FontSizeTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $extra = []): array
    {
        return [
            'name' => 'Nova Pessoa',
            'nickname' => 'Nova',
            'email' => 'nova@example.com',
            'password' => 'segredo123',
            'password_confirmation' => 'segredo123',
            ...$extra,
        ];
    }

    public function test_register_saves_the_chosen_font_size(): void
    {
        $this->postJson('/api/register', $this->payload(['font_size' => 'large']))
            ->assertCreated()
            ->assertJsonPath('user.font_size', 'large');
    }

    public function test_register_without_font_size_leaves_it_unset(): void
    {
        $this->postJson('/api/register', $this->payload())
            ->assertCreated()
            ->assertJsonPath('user.font_size', null);
    }

    public function test_font_size_is_updated_in_the_profile_and_returned(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->putJson('/api/user', ['font_size' => 'compact'])
            ->assertOk()
            ->assertJsonPath('font_size', 'compact');
        $this->getJson('/api/user')->assertJsonPath('font_size', 'compact');

        // Outras edições do perfil não mexem na fonte
        $this->putJson('/api/user', ['theme_color' => 'rose'])->assertJsonPath('font_size', 'compact');
    }

    public function test_unknown_font_size_is_rejected(): void
    {
        $this->postJson('/api/register', $this->payload(['font_size' => 'gigante']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('font_size');

        Sanctum::actingAs(User::factory()->create());
        $this->putJson('/api/user', ['font_size' => 'gigante'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('font_size');
    }

    public function test_register_errors_are_in_portuguese(): void
    {
        User::factory()->create(['email' => 'usado@example.com']);

        $this->postJson('/api/register', $this->payload(['email' => 'usado@example.com']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email' => 'Este e-mail já tem uma conta']);
    }
}
