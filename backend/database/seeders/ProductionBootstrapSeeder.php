<?php

namespace Database\Seeders;

use App\Models\{SubscriptionPlan, User};
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class ProductionBootstrapSeeder extends Seeder
{
    /**
     * Idempotent production bootstrap:
     * 1. Seeds default SaaS subscription plans ONLY when none exist yet.
     * 2. Creates the initial Superadmin account ONLY when no superadmin exists
     *    and SUPERADMIN_EMAIL + SUPERADMIN_PASSWORD are configured in env.
     */
    public function run(): void
    {
        if (SubscriptionPlan::count() === 0) {
            $defaultPlans = [
                [
                    'plan_name' => 'Free Trial',
                    'plan_code' => 'FREE',
                    'monthly_price' => 0,
                    'appointment_limit' => 50,
                    'staff_limit' => 2,
                    'branch_limit' => 1,
                    'features' => ['basic_booking', 'messenger_bot', 'email_notifications'],
                    'is_active' => true,
                    'trial_days' => 30,
                ],
                [
                    'plan_name' => 'Basic',
                    'plan_code' => 'BASIC',
                    'monthly_price' => 999,
                    'appointment_limit' => 200,
                    'staff_limit' => 5,
                    'branch_limit' => 1,
                    'features' => ['basic_booking', 'messenger_bot', 'email_notifications', 'basic_analytics'],
                    'is_active' => true,
                    'trial_days' => 0,
                ],
                [
                    'plan_name' => 'Professional',
                    'plan_code' => 'PRO',
                    'monthly_price' => 1999,
                    'appointment_limit' => null,
                    'staff_limit' => 15,
                    'branch_limit' => 1,
                    'features' => ['basic_booking', 'messenger_bot', 'email_notifications', 'advanced_analytics', 'custom_branding'],
                    'is_active' => true,
                    'trial_days' => 0,
                ],
                [
                    'plan_name' => 'Enterprise',
                    'plan_code' => 'ENTERPRISE',
                    'monthly_price' => 3999,
                    'appointment_limit' => null,
                    'staff_limit' => null,
                    'branch_limit' => 10,
                    'features' => ['basic_booking', 'messenger_bot', 'email_notifications', 'advanced_analytics', 'custom_branding', 'priority_support'],
                    'is_active' => true,
                    'trial_days' => 0,
                ],
            ];

            foreach ($defaultPlans as $plan) {
                SubscriptionPlan::create($plan);
            }

            $this->command?->info('Seeded default Pivodent subscription plans.');
        }

        $superadminEmail = trim((string) config('services.superadmin.email', ''));
        $superadminPassword = (string) config('services.superadmin.password', '');
        $superadminName = trim((string) config('services.superadmin.name', 'Pivodent Superadmin')) ?: 'Pivodent Superadmin';

        if (
            $superadminEmail !== ''
            && strlen($superadminPassword) >= 8
            && !User::where('is_superadmin', true)->exists()
        ) {
            $admin = User::firstOrNew(['email' => strtolower($superadminEmail)]);
            $admin->name = $superadminName;
            $admin->password = Hash::make($superadminPassword);
            $admin->email_verified_at = now();
            $admin->is_superadmin = true;
            $admin->save();

            $this->command?->info("Bootstrapped initial superadmin account: {$admin->email}");
        }
    }
}
