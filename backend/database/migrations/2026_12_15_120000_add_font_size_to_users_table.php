<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Tamanho da fonte escolhido na conta. Nulo = nunca escolheu: vale o que estiver no aparelho.
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (! Schema::hasColumn('users', 'font_size')) {
                $table->string('font_size', 10)->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (Schema::hasColumn('users', 'font_size')) {
                $table->dropColumn('font_size');
            }
        });
    }
};
