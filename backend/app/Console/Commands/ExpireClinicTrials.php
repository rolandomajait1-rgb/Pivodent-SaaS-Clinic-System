<?php

namespace App\Console\Commands;

use App\Models\{AuditLog, Clinic, ClinicStaff, Subscription};
use Carbon\Carbon;
use Illuminate\Console\Command;

class ExpireClinicTrials extends Command
{
    /**
     * The name and signature of the console command.
     */
    protected $signature = 'clinics:expire-trials';

    /**
     * The console command description.
     */
    protected $description = 'Automatically expire clinics whose free trial window has ended and revoke active staff sessions';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $today = Carbon::today();
        $expiredCount = 0;

        $expiredTrials = Subscription::with(['clinic.tenant'])
            ->where('status', 'trial')
            ->whereNotNull('trial_ends_at')
            ->whereDate('trial_ends_at', '<', $today)
            ->get();

        foreach ($expiredTrials as $subscription) {
            $subscription->update(['status' => 'expired']);

            $clinic = $subscription->clinic;
            if (!$clinic) {
                continue;
            }

            if ($clinic->status !== 'expired') {
                $clinic->update(['status' => 'expired']);
            }

            if ($clinic->tenant) {
                $clinic->tenant->update(['status' => 'suspended']);
            }

            // Revoke all active Sanctum tokens for staff of this clinic
            ClinicStaff::withoutGlobalScopes()
                ->where('clinic_id', $clinic->id)
                ->get()
                ->each(fn ($staff) => $staff->tokens()->delete());

            AuditLog::create([
                'clinic_id' => $clinic->id,
                'user_type' => 'system',
                'action' => 'TRIAL_EXPIRED',
                'resource_type' => 'Clinic',
                'resource_id' => $clinic->id,
                'details' => [
                    'message' => "Free trial automatically expired for {$clinic->clinic_name} (ended {$subscription->trial_ends_at->toDateString()})",
                    'admin_email' => 'system@pivodent.io',
                ],
            ]);

            $expiredCount++;
        }

        $this->info("Expired {$expiredCount} clinic trial(s).");

        return self::SUCCESS;
    }
}
