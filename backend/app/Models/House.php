<?php

namespace App\Models;

use App\Enums\HouseRole;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class House extends Model
{
    protected $fillable = [
        'name',
        'description',
        'invite_code',
        'context_type',
        'icon',
        'default_role',
        'ranking_enabled',
    ];

    protected $casts = [
        'ranking_enabled' => 'boolean',
    ];

    /** Papéis que podem ser atribuídos automaticamente na entrada (nunca owner). */
    public const JOINABLE_ROLES = [HouseRole::RESIDENT->value, HouseRole::GUEST->value];

    // Colunas de participante que podem ir para outros usuários: e-mail e demais dados pessoais ficam de fora
    public const MEMBERS_PUBLIC = 'members:id,name,nickname,avatar';

    // Sem caracteres ambíguos (0/O, 1/I/L): o código é digitado à mão
    private const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    protected static function booted(): void
    {
        static::creating(function (House $house) {
            if (empty($house->invite_code)) {
                $house->invite_code = static::generateInviteCode();
            }
        });
    }

    /** Gera um código de convite de 8 caracteres que ainda não está em uso. */
    public static function generateInviteCode(): string
    {
        do {
            $code = '';
            for ($i = 0; $i < 8; $i++) {
                $code .= self::INVITE_ALPHABET[random_int(0, strlen(self::INVITE_ALPHABET) - 1)];
            }
        } while (static::where('invite_code', $code)->exists());

        return $code;
    }

    /** Papel de quem entra por código ou convite aceito. */
    public function joinRole(): string
    {
        return in_array($this->default_role, self::JOINABLE_ROLES, true)
            ? $this->default_role
            : HouseRole::RESIDENT->value;
    }

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class)
            ->withPivot('role')
            ->withTimestamps();
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    public function getUserRole(User $user): ?HouseRole
    {
        $member = $this->members()->where('user_id', $user->id)->first();
        return $member ? HouseRole::tryFrom($member->pivot->role) : null;
    }
}