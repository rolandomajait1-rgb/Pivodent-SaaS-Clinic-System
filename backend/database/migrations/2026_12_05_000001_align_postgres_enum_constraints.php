<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Align PostgreSQL and MySQL/MariaDB CHECK/ENUM constraints with the actual
     * status, notification_type, and gender values written by the application.
     */
    public function up(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            if (Schema::hasTable('clinics')) {
                DB::statement('ALTER TABLE clinics DROP CONSTRAINT IF EXISTS clinics_status_check');
                DB::statement("ALTER TABLE clinics ADD CONSTRAINT clinics_status_check CHECK (status IN ('pending', 'trial', 'active', 'suspended', 'expired', 'cancelled'))");
            }

            if (Schema::hasTable('appointments')) {
                DB::statement('ALTER TABLE appointments DROP CONSTRAINT IF EXISTS appointments_status_check');
                DB::statement(
                    "ALTER TABLE appointments ADD CONSTRAINT appointments_status_check CHECK (status IN (" .
                    "'pending', 'confirmed', 'checked_in', 'in_progress', 'completed', 'cancelled', 'no_show', " .
                    "'Pending', 'Approved', 'Waiting', 'Serving', 'Completed', 'Cancelled', 'No Show'" .
                    "))"
                );
            }

            if (Schema::hasTable('notifications')) {
                DB::statement('ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_status_check');
                DB::statement("ALTER TABLE notifications ADD CONSTRAINT notifications_status_check CHECK (status IN ('pending', 'sent', 'delivered', 'failed', 'skipped'))");

                DB::statement('ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_notification_type_check');
                DB::statement(
                    "ALTER TABLE notifications ADD CONSTRAINT notifications_notification_type_check CHECK (notification_type IN (" .
                    "'booking_confirmation', 'confirmation', 'approval', 'rejection', 'reminder_24h', 'reminder_3h', 'reminder_1h', 'queue_update', 'follow_up', 'cancellation', 'reschedule'" .
                    "))"
                );
            }

            if (Schema::hasTable('patients')) {
                DB::statement('ALTER TABLE patients DROP CONSTRAINT IF EXISTS patients_gender_check');
                DB::statement('ALTER TABLE patients ALTER COLUMN gender TYPE VARCHAR(50)');
            }
        } elseif ($driver === 'mysql' || $driver === 'mariadb') {
            if (Schema::hasTable('clinics')) {
                DB::statement("ALTER TABLE clinics MODIFY status ENUM('pending', 'trial', 'active', 'suspended', 'expired', 'cancelled') DEFAULT 'trial'");
            }

            if (Schema::hasTable('appointments')) {
                DB::statement("ALTER TABLE appointments MODIFY status VARCHAR(50) NOT NULL DEFAULT 'pending'");
            }

            if (Schema::hasTable('notifications')) {
                DB::statement("ALTER TABLE notifications MODIFY status ENUM('pending', 'sent', 'delivered', 'failed', 'skipped') DEFAULT 'pending'");
                DB::statement("ALTER TABLE notifications MODIFY notification_type VARCHAR(50) NOT NULL");
            }

            if (Schema::hasTable('patients')) {
                DB::statement("ALTER TABLE patients MODIFY gender VARCHAR(50) NULL");
            }
        }
    }

    public function down(): void
    {
        // Forward-only constraint alignment; intentionally non-destructive on rollback.
    }
};
