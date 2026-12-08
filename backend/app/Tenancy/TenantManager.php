<?php

namespace App\Tenancy;

use App\Models\Clinic;
use App\Models\Tenant;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class TenantManager
{
    /**
     * Resolve and activate the current clinic tenant from request.
     */
    public function resolveTenantFromRequest(Request $request): ?Clinic
    {
        $clinic = null;

        // 1. Check authenticated user's clinic
        if ($request->user() && isset($request->user()->clinic_id)) {
            $clinicId = $request->user()->clinic_id;
            if (is_int($clinicId) || ctype_digit((string) $clinicId)) {
                $clinic = Clinic::find((int) $clinicId);
            }
        }

        // 2. Check Subdomain / Host (unauthenticated header-based tenant switching removed)
        if (!$clinic) {
            $host = strtolower((string) $request->getHost());
            $centralDomains = array_map(
                static fn ($domain) => strtolower(trim((string) $domain)),
                (array) config('tenancy.central_domains', [])
            );

            if (!in_array($host, $centralDomains, true) && !str_ends_with($host, '.onrender.com')) {
                $subdomain = explode('.', $host)[0] ?? null;

                if ($subdomain && !in_array($subdomain, ['localhost', '127', 'admin', 'superadmin', 'api'], true)) {
                    $tenant = Tenant::where('subdomain', $subdomain)->first();
                    if ($tenant) {
                        $clinic = $tenant->clinics()->first();
                    }
                }
            }
        }

        // 4. Fallback: Default first active clinic in development
        if (!$clinic && app()->environment('local')) {
            $clinic = Clinic::where('status', 'active')->first() ?: Clinic::first();
        }

        if ($clinic) {
            TenantContext::setClinic($clinic);
            $this->applyTenantSchema($clinic);
        }

        return $clinic;
    }

    /**
     * Switch PostgreSQL search_path only when dedicated per-clinic schemas are explicitly enabled.
     * By default Pivodent uses single-database row-level isolation via BelongsToClinic (`clinic_id`).
     */
    public function applyTenantSchema(Clinic $clinic): void
    {
        if (!config('tenancy.enable_pgsql_schema_switch', false)) {
            return;
        }

        try {
            $connection = config('database.default');
            if ($connection === 'pgsql') {
                $schemaName = 'clinic_' . (int) $clinic->id . '_schema';
                DB::statement("SET search_path TO {$schemaName}, public");
            }
        } catch (\Throwable $e) {
            Log::warning("Tenant schema switch skipped: " . $e->getMessage());
        }
    }
}
