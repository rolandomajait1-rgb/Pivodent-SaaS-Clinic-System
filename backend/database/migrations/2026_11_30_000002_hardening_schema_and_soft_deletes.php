<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $driver = DB::getDriverName();

        // 1. Add soft deletes to clinic_staff so staff removal preserves historical FK integrity
        if (Schema::hasTable('clinic_staff') && !Schema::hasColumn('clinic_staff', 'deleted_at')) {
            Schema::table('clinic_staff', function (Blueprint $table) {
                $table->softDeletes();
            });
        }

        // 2. Widen clinics.logo_url from VARCHAR(255) to TEXT to safely store data URIs / long URLs
        if (Schema::hasTable('clinics') && Schema::hasColumn('clinics', 'logo_url')) {
            if ($driver === 'pgsql') {
                DB::statement('ALTER TABLE clinics ALTER COLUMN logo_url TYPE TEXT');
            } elseif ($driver === 'mysql' || $driver === 'mariadb') {
                DB::statement('ALTER TABLE clinics MODIFY logo_url TEXT NULL');
            } else {
                Schema::table('clinics', function (Blueprint $table) {
                    $table->text('logo_url')->nullable()->change();
                });
            }
        }

        // 3. Ensure PostgreSQL / MySQL enum CHECK constraints permit all lifecycle statuses on clinics.status
        //    and notifications.status. (SQLite tests use TEXT columns or recreate checks.)
        if ($driver === 'pgsql') {
            if (Schema::hasTable('clinics')) {
                DB::statement('ALTER TABLE clinics DROP CONSTRAINT IF EXISTS clinics_status_check');
                DB::statement("ALTER TABLE clinics ADD CONSTRAINT clinics_status_check CHECK (status IN ('pending', 'trial', 'active', 'suspended', 'expired', 'cancelled'))");
            }
            if (Schema::hasTable('notifications')) {
                DB::statement('ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_status_check');
                DB::statement("ALTER TABLE notifications ADD CONSTRAINT notifications_status_check CHECK (status IN ('pending', 'sent', 'delivered', 'failed', 'skipped'))");
            }
        } elseif ($driver === 'mysql' || $driver === 'mariadb') {
            if (Schema::hasTable('clinics')) {
                DB::statement("ALTER TABLE clinics MODIFY status ENUM('pending', 'trial', 'active', 'suspended', 'expired', 'cancelled') DEFAULT 'trial'");
            }
            if (Schema::hasTable('notifications')) {
                DB::statement("ALTER TABLE notifications MODIFY status ENUM('pending', 'sent', 'delivered', 'failed', 'skipped') DEFAULT 'pending'");
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('clinic_staff') && Schema::hasColumn('clinic_staff', 'deleted_at')) {
            Schema::table('clinic_staff', function (Blueprint $table) {
                $table->dropSoftDeletes();
            });
        }
    }
};
