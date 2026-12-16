<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Carbon;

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

    /**
     * Prazo da próxima ocorrência de uma recorrente, sempre em data cheia (00:00).
     *
     * Mantém a cadência: soma intervalos inteiros ao prazo atual até passar de hoje, então
     * concluir adiantado ou atrasado não desloca o calendário nem gera prazo já vencido.
     * Sem prazo, conta um intervalo a partir de hoje.
     *
     * "Hoje" é a data local do aparelho ($clientDate), aceita só se estiver a no máximo 1 dia
     * da data do servidor (UTC): concluir às 22h em Brasília não pode pular um dia.
     */
    public function nextDueDate(?string $clientDate = null): Carbon
    {
        $today = now()->startOfDay();
        if ($clientDate) {
            $candidate = Carbon::createFromFormat('Y-m-d', $clientDate)->startOfDay();
            if (abs($candidate->diffInDays($today)) <= 1) {
                $today = $candidate;
            }
        }

        $base = $this->due_date ? Carbon::parse($this->due_date)->startOfDay() : $today->copy();

        if ($this->recurrence === 'weekdays') {
            return $base->max($today)->copy()->addWeekday();
        }

        [$interval, $unit] = $this->recurrenceInterval();

        if ($unit === 'days') {
            $elapsed = $base->lt($today) ? (int) $base->diffInDays($today) : 0;

            return $base->addDays((intdiv($elapsed, $interval) + 1) * $interval);
        }

        // Sempre a partir do prazo original: somar mês a mês perderia o dia 31 no caminho
        $elapsed = $base->lt($today) ? (int) $base->diffInMonths($today) : 0;
        $steps = max(1, intdiv($elapsed, $interval));
        while (($next = $base->copy()->addMonthsNoOverflow($steps * $interval))->lte($today)) {
            $steps++;
        }

        return $next;
    }

    /** @return array{0: int, 1: 'days'|'months'} */
    private function recurrenceInterval(): array
    {
        $recurrence = (string) $this->recurrence;

        if (str_starts_with($recurrence, 'custom:')) {
            $parts = explode(':', $recurrence);
            $interval = max(1, (int) ($parts[1] ?? 1));

            return match ($parts[2] ?? 'days') {
                'weeks' => [$interval * 7, 'days'],
                'months' => [$interval, 'months'],
                default => [$interval, 'days'],
            };
        }

        return match ($recurrence) {
            'weekly' => [7, 'days'],
            'biweekly' => [15, 'days'], // "Quinzenal (15 dias)" na UI
            'monthly' => [1, 'months'],
            'yearly' => [12, 'months'],
            default => [1, 'days'],
        };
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
