<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Papel atribuído a quem entra no espaço por código ou convite aceito (resident | guest)
    public function up(): void
    {
        Schema::table('houses', function (Blueprint $table) {
            if (! Schema::hasColumn('houses', 'default_role')) {
                $table->string('default_role', 20)->default('resident');
            }
        });
    }

    public function down(): void
    {
        Schema::table('houses', function (Blueprint $table) {
            if (Schema::hasColumn('houses', 'default_role')) {
                $table->dropColumn('default_role');
            }
        });
    }
};
