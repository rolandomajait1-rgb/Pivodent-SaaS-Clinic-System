<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('clinic_staff', function (Blueprint $table) {
            if (!Schema::hasColumn('clinic_staff', 'pending_email')) {
                $table->string('pending_email')->nullable()->after('email');
            }
            if (!Schema::hasColumn('clinic_staff', 'verification_token_expires_at')) {
                $table->timestamp('verification_token_expires_at')->nullable()->after('verification_token');
            }
        });
    }

    public function down(): void
    {
        Schema::table('clinic_staff', function (Blueprint $table) {
            if (Schema::hasColumn('clinic_staff', 'pending_email')) {
                $table->dropColumn('pending_email');
            }
            if (Schema::hasColumn('clinic_staff', 'verification_token_expires_at')) {
                $table->dropColumn('verification_token_expires_at');
            }
        });
    }
};
