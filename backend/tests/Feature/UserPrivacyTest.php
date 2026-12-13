<?php

namespace Tests\Feature;

use App\Models\House;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class UserPrivacyTest extends TestCase
{
    use RefreshDatabase;

    private User $me;

    private User $target;

    protected function setUp(): void
    {
        parent::setUp();

        $this->me = User::factory()->create(['name' => 'Quem Busca', 'nickname' => 'Busca']);
        $this->target = User::factory()->create([
            'name' => 'Fulano Teste',
            'nickname' => 'Fulaninho',
            'email' => 'Fulano.Silva@Example.com',
        ]);
    }

    private function search(string $q): TestResponse
    {
        Sanctum::actingAs($this->me);

        return $this->getJson('/api/social/search?q='.rawurlencode($q))->assertOk();
    }

    public function test_phone_column_no_longer_exists(): void
    {
        $this->assertFalse(Schema::hasColumn('users', 'phone'));
    }

    public function test_register_works_without_phone_and_ignores_it_if_sent(): void
    {
        $this->postJson('/api/register', [
            'name' => 'Nova Pessoa',
            'nickname' => 'Nova',
            'email' => 'nova@example.com',
            'password' => 'segredo123',
            'password_confirmation' => 'segredo123',
        ])->assertCreated()->assertJsonMissingPath('user.phone');

        // PWA antigo em cache ainda manda o campo: não pode quebrar o cadastro
        $this->postJson('/api/register', [
            'name' => 'Outra Pessoa',
            'nickname' => 'Outra',
            'phone' => '(88) 99999-9999',
            'email' => 'outra@example.com',
            'password' => 'segredo123',
            'password_confirmation' => 'segredo123',
        ])->assertCreated()->assertJsonMissingPath('user.phone');
    }

    public function test_profile_update_ignores_phone(): void
    {
        Sanctum::actingAs($this->me);

        $this->putJson('/api/user', ['nickname' => 'Caio', 'phone' => '(88) 99999-9999'])
            ->assertOk()
            ->assertJsonPath('nickname', 'Caio')
            ->assertJsonMissingPath('phone');
    }

    public function test_search_does_not_match_partial_email(): void
    {
        $this->search('silva@example')->assertJsonCount(0);
        $this->search('@example.com')->assertJsonCount(0);
        $this->search('Fulano.Silva')->assertJsonCount(0);
    }

    public function test_search_matches_full_email_ignoring_case_and_spaces_without_returning_it(): void
    {
        $response = $this->search('  fulano.silva@EXAMPLE.COM  ')
            ->assertJsonCount(1)
            ->assertJsonPath('0.id', $this->target->id);

        $this->assertArrayNotHasKey('email', $response->json('0'));
    }

    public function test_search_by_id_name_and_nickname_still_works_without_email(): void
    {
        foreach (['#'.$this->target->id, (string) $this->target->id, 'fulano teste', 'FULANINHO'] as $q) {
            $response = $this->search($q)->assertJsonPath('0.id', $this->target->id);
            $this->assertArrayNotHasKey('email', $response->json('0'), $q);
            $this->assertSame('none', $response->json('0.friendship_status'), $q);
        }
    }

    public function test_like_wildcards_do_not_list_everyone(): void
    {
        $this->search('%')->assertJsonCount(0);
        $this->search('_')->assertJsonCount(0);
    }

    public function test_search_never_returns_the_searcher(): void
    {
        $this->search('#'.$this->me->id)->assertJsonCount(0);
    }

    /**
     * @param  array<int, array<string, mixed>>  $users
     */
    private function assertNoEmails(array $users, string $where): void
    {
        $this->assertNotEmpty($users, $where);
        foreach ($users as $u) {
            $this->assertArrayHasKey('id', $u, $where);
            $this->assertArrayNotHasKey('email', $u, $where);
        }
    }

    public function test_space_members_never_expose_email(): void
    {
        $house = House::create(['name' => 'Espaço']);
        $house->members()->attach($this->me->id, ['role' => 'owner']);
        $house->members()->attach($this->target->id, ['role' => 'resident']);
        Sanctum::actingAs($this->me);

        $state = $this->getJson('/api/hub/state')->assertOk();
        $this->assertNoEmails($state->json('spaces.0.members'), 'hub state');

        $show = $this->getJson("/api/houses/{$house->id}")->assertOk();
        $this->assertNoEmails($show->json('members'), 'houses.show');
        $this->assertSame('resident', collect($show->json('members'))->firstWhere('id', $this->target->id)['pivot']['role']);

        $update = $this->putJson("/api/houses/{$house->id}", ['name' => 'Espaço 2'])->assertOk();
        $this->assertNoEmails($update->json('members'), 'houses.update');

        $hubUpdate = $this->postJson('/api/hub/action', [
            'action' => 'update_space',
            'house_id' => $house->id,
            'name' => 'Espaço 3',
        ])->assertOk();
        $this->assertNoEmails($hubUpdate->json('house.members'), 'hub update_space');

        $store = $this->postJson('/api/houses', ['name' => 'Novo'])->assertCreated();
        $this->assertNoEmails($store->json('members'), 'houses.store');
    }

    public function test_friends_and_friend_requests_never_expose_email(): void
    {
        $requester = User::factory()->create();
        DB::table('friendships')->insert([
            ['sender_id' => $this->me->id, 'receiver_id' => $this->target->id, 'status' => 'accepted', 'created_at' => now(), 'updated_at' => now()],
            ['sender_id' => $requester->id, 'receiver_id' => $this->me->id, 'status' => 'pending', 'created_at' => now(), 'updated_at' => now()],
        ]);
        Sanctum::actingAs($this->me);

        $social = $this->getJson('/api/social/state')->assertOk();
        $this->assertNoEmails($social->json('friends'), 'friends');
        $this->assertSame($this->target->id, $social->json('friends.0.id'));
        $this->assertSame($requester->id, $social->json('friend_requests.0.user_id'));
        $this->assertArrayNotHasKey('email', $social->json('friend_requests.0'));
    }

    public function test_own_profile_still_returns_email(): void
    {
        Sanctum::actingAs($this->me);

        $this->getJson('/api/user')->assertOk()->assertJsonPath('email', $this->me->email);
    }
}
