<?php

namespace Tests;

use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    private const DESTRUCTIVE_DB_TRAITS = [
        RefreshDatabase::class,
        DatabaseMigrations::class,
        DatabaseTruncation::class,
    ];

    /**
     * Trava de segurança para todo teste que recria ou limpa o banco: só em SQLite :memory:.
     * Fica aqui (e não em beforeRefreshingDatabase) porque o método da trait RefreshDatabase
     * tem precedência sobre o herdado desta classe.
     */
    protected function setUpTraits()
    {
        $uses = class_uses_recursive(static::class);

        if (array_intersect(self::DESTRUCTIVE_DB_TRAITS, $uses)
            && (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:')) {
            throw new RuntimeException('Testes devem rodar em SQLite :memory:. Rode `php artisan config:clear`.');
        }

        return parent::setUpTraits();
    }
}
