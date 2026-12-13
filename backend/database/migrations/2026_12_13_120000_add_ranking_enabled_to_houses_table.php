<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Permite ao dono ocultar o Ranking da Semana no Resumo do espaço
    public function up(): void
    {
        Schema::table('houses', function (Blueprint $table) {
            if (! Schema::hasColumn('houses', 'ranking_enabled')) {
                $table->boolean('ranking_enabled')->default(true);
            }
        });
    }

    public function down(): void
    {
        Schema::table('houses', function (Blueprint $table) {
            if (Schema::hasColumn('houses', 'ranking_enabled')) {
                $table->dropColumn('ranking_enabled');
            }
        });
    }
};
