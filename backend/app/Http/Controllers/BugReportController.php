<?php

namespace App\Http\Controllers;

use App\Models\BugReport;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class BugReportController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'type' => ['required', Rule::in(BugReport::TYPES)],
            'description' => 'required|string|min:10|max:2000',
        ], [
            'type.required' => 'Escolha o tipo do problema.',
            'type.in' => 'Escolha o tipo do problema.',
            'description.required' => 'Descreva o que aconteceu.',
            'description.min' => 'Conte um pouco mais: use pelo menos 10 caracteres.',
            'description.max' => 'O texto passou de 2.000 caracteres. Resuma um pouco.',
        ]);

        BugReport::create([
            'user_id' => $request->user()->id,
            'type' => $data['type'],
            'description' => $data['description'],
            'context' => $this->context($request),
        ]);

        return response()->json(['message' => 'Relato recebido.'], 201);
    }

    /**
     * Contexto técnico: só as chaves conhecidas, cortadas no limite. Um valor inesperado é
     * descartado, e não motivo para recusar o relato.
     *
     * @return array<string, string>
     */
    private function context(Request $request): array
    {
        return collect($request->input('context'))
            ->only(BugReport::CONTEXT_KEYS)
            ->filter(fn ($value) => is_scalar($value))
            ->map(fn ($value) => Str::limit((string) $value, 120, ''))
            ->put('user_agent', Str::limit((string) $request->userAgent(), 255, ''))
            ->all();
    }
}
