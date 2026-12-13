<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Task extends Model
{
    protected $fillable = [
        'house_id',
        'created_by',
        'assigned_to',
        'completed_by',
        'title',
        'description',
        'priority',
        'recurrence',
        'due_date',
        'completed_at',
        'type',
        'checklist',
        'is_numbered',
        'is_completed',
        'in_progress_by',
        'completion_note',
        'notify_at',
        'notified',
        'points',
    ];

    protected $with = [
        'assignees:id,name,nickname',
        'completer:id,name,nickname',
    ];

    protected function casts(): array
    {
        return [
            'checklist'    => 'array',
            'is_numbered'  => 'boolean',
            'is_completed' => 'boolean',
            'notified'     => 'boolean',
            'due_date'     => 'datetime',
            'completed_at' => 'datetime',
            'notify_at'    => 'datetime',
        ];
    }

    /**
     * Tarefas "de ação": as que contam como pendência. Listas e notas ficam de fora.
     */
    public function scopeActionable(Builder $query): Builder
    {
        return $query->where(fn (Builder $q) => $q->whereNull('type')->orWhereNotIn('type', ['list', 'note']));
    }

    /** Listas e notas (o complemento de actionable). */
    public function scopeListsAndNotes(Builder $query): Builder
    {
        return $query->whereIn('type', ['list', 'note']);
    }

    public function house(): BelongsTo
    {
        return $this->belongsTo(House::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function assignees(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'task_assignees')->withTimestamps();
    }

    public function completer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'completed_by');
    }

    public function doingUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'in_progress_by');
    }

    public function mentionedUsers(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'task_mentions')->withTimestamps();
    }
}
