<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RegisterThemeTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $extra = []): array
    {
        return array_merge([
            'name' => 'Nova Pessoa',
            'nickname' => 'Nova',
            'email' => 'nova@example.com',
            'password' => 'segredo123',
            'password_confirmation' => 'segredo123',
        ], $extra);
    }

    public function test_new_account_defaults_to_indigo(): void
    {
        $this->postJson('/api/register', $this->payload())
            ->assertCreated()
            ->assertJsonPath('user.theme_color', 'indigo');
    }

    public function test_new_account_keeps_the_chosen_theme(): void
    {
        $this->postJson('/api/register', $this->payload(['theme_color' => 'emerald']))
            ->assertCreated()
            ->assertJsonPath('user.theme_color', 'emerald');
    }

    public function test_login_keeps_the_theme_of_an_existing_account(): void
    {
        User::factory()->create([
            'email' => 'antiga@example.com',
            'password' => 'segredo123',
            'theme_color' => 'orange',
        ]);

        $this->postJson('/api/login', ['email' => 'antiga@example.com', 'password' => 'segredo123'])
            ->assertOk()
            ->assertJsonPath('user.theme_color', 'orange');
    }
}
