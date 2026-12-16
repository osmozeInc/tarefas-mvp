<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BugReport extends Model
{
    /** blocker = trava o uso; broken = funciona errado; visual = problema visual ou de texto. */
    public const TYPES = ['blocker', 'broken', 'visual'];

    /** Chaves aceitas do aparelho. O user_agent é acrescentado pelo servidor. */
    public const CONTEXT_KEYS = ['screen', 'theme', 'font_size', 'viewport', 'display_mode'];

    protected $fillable = [
        'user_id',
        'type',
        'description',
        'context',
    ];

    protected function casts(): array
    {
        return [
            'context' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
