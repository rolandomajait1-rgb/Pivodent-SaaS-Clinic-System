<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('patient_history', function (Blueprint $table) {
            $table->unsignedBigInteger('appointment_id')->nullable()->change();
            $table->unsignedBigInteger('dental_service_id')->nullable()->change();
            $table->text('service_provided')->nullable()->change();
            $table->unsignedBigInteger('performed_by')->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('patient_history', function (Blueprint $table) {
            $table->unsignedBigInteger('appointment_id')->nullable(false)->change();
            $table->unsignedBigInteger('dental_service_id')->nullable(false)->change();
            $table->text('service_provided')->nullable(false)->change();
            $table->unsignedBigInteger('performed_by')->nullable(false)->change();
        });
    }
};
