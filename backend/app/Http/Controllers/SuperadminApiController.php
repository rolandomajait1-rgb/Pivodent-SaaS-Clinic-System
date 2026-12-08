<?php

namespace App\Http\Controllers;

use App\Models\{User, Clinic, ClinicStaff, Appointment, Patient, SubscriptionPlan, Subscription, AuditLog, PlatformAnnouncement};
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{Artisan, Hash, DB, Log};
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class SuperadminApiController extends Controller
{
    /**
     * Authenticate superadmin
     */
    public function login(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'password' => 'required',
        ]);

        $normalizedEmail = strtolower(trim((string) $request->email));
        $user = User::whereRaw('LOWER(email) = ?', [$normalizedEmail])
            ->where('is_superadmin', true)
            ->first();

        if (!$user || !Hash::check($request->password, $user->password)) {
            return response()->json([
                'message' => 'Invalid admin credentials.'
            ], 401);
        }

        // Delete old tokens
        $user->tokens()->delete();

        // Create Sanctum token
        $token = $user->createToken('superadmin-access')->plainTextToken;

        return response()->json([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => 'superadmin',
                'is_superadmin' => true,
            ],
            'token' => $token
        ]);
    }

    /**
     * Logout superadmin and revoke current Sanctum token
     */
    public function logout(Request $request)
    {
        $user = $request->user();
        if ($user && $user->currentAccessToken()) {
            $user->currentAccessToken()->delete();
        }

        return response()->json([
            'success' => true,
            'message' => 'Signed out successfully.',
        ]);
    }

    /**
     * Send a password reset link to a superadmin email address
     */
    public function forgotPassword(Request $request)
    {
        $request->validate([
            'email' => 'required|email|max:255',
        ]);

        $normalizedEmail = strtolower(trim($request->email));
        $user = User::whereRaw('LOWER(email) = ?', [$normalizedEmail])
            ->where('is_superadmin', true)
            ->first();

        if ($user) {
            $token = Str::random(64);
            $tokenKey = "superadmin:{$normalizedEmail}";

            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $tokenKey],
                [
                    'token' => Hash::make($token),
                    'created_at' => now(),
                ]
            );

            try {
                $mailService = resolve(\App\Services\MailService::class);
                $frontendUrl = rtrim((string) config('app.frontend_url', 'http://localhost:5173'), '/');
                $resetUrl = "{$frontendUrl}/superadmin?reset_token={$token}&email=" . urlencode($user->email);

                $mailService->sendEmail(
                    $user->email,
                    'Reset Your PivoDent Super Admin Password',
                    "<p>Hello " . e($user->name) . ",</p>"
                    . "<p>We received a request to reset the password for your <strong>PivoDent Super Admin</strong> account.</p>"
                    . "<p><a href=\"{$resetUrl}\">Click here to choose a new password</a></p>"
                    . "<p>This reset link expires in 60 minutes. If you did not request this, you can safely ignore this email.</p>",
                    'PivoDent Platform'
                );
            } catch (\Throwable $e) {
                Log::warning('Failed to dispatch superadmin password reset email', [
                    'email' => $user->email,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'If a superadmin account exists with that email, a password reset link has been sent.',
        ]);
    }

    /**
     * Complete superadmin password reset using email token
     */
    public function resetPassword(Request $request)
    {
        $request->validate([
            'token' => 'required|string|max:255',
            'email' => 'required|email|max:255',
            'password' => 'required|string|min:8|max:255|confirmed',
        ]);

        $normalizedEmail = strtolower(trim($request->email));
        $tokenKey = "superadmin:{$normalizedEmail}";

        $record = DB::table('password_reset_tokens')
            ->where('email', $tokenKey)
            ->first();

        if (!$record || !Hash::check($request->token, $record->token)) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid or expired password reset token.',
            ], 422);
        }

        if (Carbon::parse($record->created_at)->addMinutes(60)->isPast()) {
            DB::table('password_reset_tokens')->where('email', $tokenKey)->delete();
            return response()->json([
                'success' => false,
                'message' => 'Password reset token has expired. Please request a new link.',
            ], 422);
        }

        $user = User::whereRaw('LOWER(email) = ?', [$normalizedEmail])
            ->where('is_superadmin', true)
            ->firstOrFail();

        $user->update([
            'password' => Hash::make($request->password),
        ]);
        $user->tokens()->delete();

        DB::table('password_reset_tokens')->where('email', $tokenKey)->delete();

        AuditLog::create([
            'clinic_id' => null,
            'user_id' => $user->id,
            'user_type' => 'superadmin',
            'action' => 'SUPERADMIN_PASSWORD_RESET',
            'resource_type' => 'User',
            'resource_id' => $user->id,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'details' => [
                'message' => "Superadmin {$user->email} completed password reset via email token",
                'admin_email' => $user->email,
                'admin_name' => $user->name,
            ],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Password reset successfully. You may now sign in with your new password.',
        ]);
    }

    /**
     * Get platform statistics
     */
    public function getStats()
    {
        $totalClinics = Clinic::count();
        $activeClinics = Clinic::where('status', 'active')->count();
        $trialClinics = Clinic::where('status', 'trial')->count();
        $suspendedClinics = Clinic::where('status', 'suspended')->count();
        $pendingClinics = Clinic::where('status', 'pending')->count();
        $inactiveClinics = Clinic::whereNotIn('status', ['active', 'trial'])->count();
        $newClinicsThisMonth = Clinic::where('created_at', '>=', now()->startOfMonth())->count();
        $seatsInUse = ClinicStaff::withoutGlobalScopes()->count();

        // Last 6 months new tenant trend (inclusive of current month)
        $monthlyNewTenants = [];
        for ($i = 5; $i >= 0; $i--) {
            $monthStart = now()->startOfMonth()->subMonths($i);
            $monthEnd = $monthStart->copy()->endOfMonth();
            $monthlyNewTenants[] = [
                'month' => $monthStart->format('Y-m'),
                'label' => $monthStart->format('M'),
                'count' => Clinic::whereBetween('created_at', [$monthStart, $monthEnd])->count(),
            ];
        }

        $totalPatients = Patient::withoutGlobalScopes()->count();
        $totalAppointments = Appointment::withoutGlobalScopes()->count();
        $activeTrials = Subscription::where('status', 'trial')->count();
        $activePlans = Subscription::where('status', 'active')->count();

        // Estimated Monthly Recurring Revenue (active clinics with active subscriptions)
        $estimatedMrr = (float) DB::table('subscriptions')
            ->join('subscription_plans', 'subscriptions.subscription_plan_id', '=', 'subscription_plans.id')
            ->join('clinics', 'subscriptions.clinic_id', '=', 'clinics.id')
            ->where('subscriptions.status', 'active')
            ->where('clinics.status', 'active')
            ->whereNull('clinics.deleted_at')
            ->sum('subscription_plans.monthly_price');

        // Expiring trials (subscriptions with trial status or clinic trial)
        $expiringTrials = Clinic::with(['subscription.plan'])
            ->where(function ($q) {
                $q->where('status', 'trial')
                  ->orWhereHas('subscription', function ($sq) {
                      $sq->where('status', 'trial');
                  });
            })
            ->get()
            ->map(function ($clinic) {
                $sub = $clinic->subscription;
                $daysLeft = 14;
                if ($sub && $sub->trial_ends_at) {
                    $daysLeft = max(0, (int) now()->startOfDay()->diffInDays($sub->trial_ends_at->copy()->startOfDay(), false));
                }
                return [
                    'id' => $clinic->id,
                    'clinic_name' => $clinic->clinic_name,
                    'owner_name' => $clinic->owner_name ?: 'Dr. ' . ($clinic->clinic_name),
                    'plan_name' => $sub?->plan?->plan_name ?: 'Free Trial',
                    'plan_code' => $sub?->plan?->plan_code ?: 'FREE',
                    'days_left' => $daysLeft,
                    'trial_ends_at' => $sub?->trial_ends_at?->toDateString(),
                ];
            })
            ->sortBy('days_left')
            ->values();

        // Recent activity
        $recentLogs = AuditLog::withoutGlobalScopes()
            ->with('clinic')
            ->latest('created_at')
            ->take(10)
            ->get();

        $recentActivity = $this->formatAuditLogs($recentLogs);

        // Stats by plan
        $planBreakdown = DB::table('subscriptions')
            ->join('subscription_plans', 'subscriptions.subscription_plan_id', '=', 'subscription_plans.id')
            ->select('subscription_plans.plan_name', DB::raw('count(subscriptions.id) as count'))
            ->groupBy('subscription_plans.plan_name')
            ->get();

        return response()->json([
            'stats' => [
                'totalClinics' => $totalClinics,
                'activeClinics' => $activeClinics,
                'trialClinics' => $trialClinics,
                'suspendedClinics' => $suspendedClinics,
                'pendingClinics' => $pendingClinics,
                'inactiveClinics' => $inactiveClinics,
                'newClinicsThisMonth' => $newClinicsThisMonth,
                'seatsInUse' => $seatsInUse,
                'totalPatients' => $totalPatients,
                'totalAppointments' => $totalAppointments,
                'activeTrials' => $activeTrials,
                'activePlans' => $activePlans,
                'estimatedMrr' => $estimatedMrr,
            ],
            'expiringTrials' => $expiringTrials,
            'recentActivity' => $recentActivity,
            'planBreakdown' => $planBreakdown,
            'monthlyNewTenants' => $monthlyNewTenants,
        ]);
    }

    /**
     * Get list of clinics with their tenants, subscriptions, and privacy-safe aggregated usage metrics
     */
    public function getClinics()
    {
        $staffCounts = ClinicStaff::withoutGlobalScopes()
            ->selectRaw('clinic_id, count(*) as cnt')
            ->groupBy('clinic_id')
            ->pluck('cnt', 'clinic_id');

        $patientCounts = Patient::withoutGlobalScopes()
            ->selectRaw('clinic_id, count(*) as cnt')
            ->groupBy('clinic_id')
            ->pluck('cnt', 'clinic_id');

        $appointmentCounts = Appointment::withoutGlobalScopes()
            ->selectRaw('clinic_id, count(*) as cnt')
            ->groupBy('clinic_id')
            ->pluck('cnt', 'clinic_id');

        $monthStart = now()->startOfMonth();
        $monthlyAppointmentCounts = Appointment::withoutGlobalScopes()
            ->where('created_at', '>=', $monthStart)
            ->selectRaw('clinic_id, count(*) as cnt')
            ->groupBy('clinic_id')
            ->pluck('cnt', 'clinic_id');

        $clinicOwners = ClinicStaff::withoutGlobalScopes()
            ->where('role', 'owner')
            ->get(['id', 'clinic_id', 'email', 'is_active', 'email_verified_at'])
            ->keyBy('clinic_id');

        $clinics = Clinic::with(['tenant', 'subscription.plan', 'fbPageIntegration'])
            ->get()
            ->map(function ($clinic) use ($staffCounts, $patientCounts, $appointmentCounts, $monthlyAppointmentCounts, $clinicOwners) {
                $sub = $clinic->subscription;
                $plan = $sub?->plan;
                $owner = $clinicOwners->get($clinic->id);
                $daysLeft = null;
                if ($clinic->status === 'trial' || ($sub && $sub->status === 'trial')) {
                    $daysLeft = $sub && $sub->trial_ends_at
                        ? max(0, (int) now()->startOfDay()->diffInDays($sub->trial_ends_at->copy()->startOfDay(), false))
                        : 14;
                }

                $clinicArr = $clinic->toArray();
                $clinicArr['trial_days_left'] = $daysLeft;
                $clinicArr['trial_ends_at'] = $sub?->trial_ends_at?->toDateString();
                $clinicArr['subscription_plan_id'] = $sub?->subscription_plan_id;
                $clinicArr['subscription_status'] = $sub?->status;
                $clinicArr['plan_name'] = $plan?->plan_name ?: 'Basic';
                $clinicArr['plan_code'] = $plan?->plan_code ?: 'starter';
                $clinicArr['monthly_price'] = $plan ? (float) $plan->monthly_price : 0;
                $clinicArr['staff_limit'] = $plan?->staff_limit;
                $clinicArr['appointment_limit'] = $plan?->appointment_limit;
                $clinicArr['staff_count'] = (int) ($staffCounts[$clinic->id] ?? 0);
                $clinicArr['patients_count'] = (int) ($patientCounts[$clinic->id] ?? 0);
                $clinicArr['appointments_count'] = (int) ($appointmentCounts[$clinic->id] ?? 0);
                $clinicArr['appointments_this_month'] = (int) ($monthlyAppointmentCounts[$clinic->id] ?? 0);
                $clinicArr['fb_connected'] = (bool) ($clinic->fbPageIntegration && $clinic->fbPageIntegration->is_active);
                $clinicArr['fb_page_name'] = $clinic->fbPageIntegration?->fb_page_name;
                $clinicArr['owner_email'] = $owner?->email ?: $clinic->email;
                $clinicArr['owner_verified'] = $owner ? !is_null($owner->email_verified_at) : false;
                $clinicArr['owner_is_active'] = $owner ? (bool) $owner->is_active : false;
                $clinicArr['has_owner_account'] = (bool) $owner;
                return $clinicArr;
            });

        return response()->json($clinics);
    }

    /**
     * Update clinic status (approve, suspend, set trial, expire)
     */
    public function updateClinicStatus(Request $request, $id)
    {
        $request->validate([
            'status' => 'required|in:active,suspended,trial,expired,pending',
        ]);

        $clinic = Clinic::with(['tenant', 'subscription'])->findOrFail($id);
        $oldStatus = $clinic->status;
        $newStatus = $request->status;

        $clinic->update(['status' => $newStatus]);

        // Keep tenant status aligned
        if ($clinic->tenant) {
            $clinic->tenant->update([
                'status' => in_array($newStatus, ['suspended', 'expired'], true) ? 'suspended' : 'active',
            ]);
        }

        // Sync subscription status
        $subscription = Subscription::where('clinic_id', $clinic->id)->latest()->first();
        if ($subscription) {
            if ($newStatus === 'active') {
                $subscription->update(['status' => 'active']);
            } elseif (in_array($newStatus, ['suspended', 'expired'], true)) {
                $subscription->update(['status' => $newStatus]);
            } elseif ($newStatus === 'trial') {
                $subscription->update([
                    'status' => 'trial',
                    'trial_ends_at' => $subscription->trial_ends_at ?: now()->addDays(14),
                ]);
            }
        }

        // Immediately revoke active staff tokens when clinic is suspended or expired
        if (in_array($newStatus, ['suspended', 'expired'], true)) {
            $this->revokeClinicStaffTokens($clinic->id);
        }

        $this->recordSuperadminAudit(
            $request,
            $clinic->id,
            $newStatus === 'suspended' ? 'SUSPENDED' : ($newStatus === 'active' ? 'ACTIVATED' : 'STATUS_CHANGED'),
            'Clinic',
            $clinic->id,
            "Changed status of {$clinic->clinic_name} from {$oldStatus} to {$newStatus}"
        );

        return response()->json([
            'success' => true,
            'message' => "Clinic status updated to {$newStatus} successfully.",
            'clinic' => $clinic->fresh(['tenant', 'subscription.plan'])
        ]);
    }

    /**
     * Update clinic subscription plan, extend trial, or change status
     */
    public function updateClinicSubscription(Request $request, $id)
    {
        $request->validate([
            'subscription_plan_id' => 'nullable|integer|exists:subscription_plans,id',
            'status' => 'nullable|in:active,trial,suspended,expired,pending',
            'extend_trial_days' => 'nullable|integer|min:1|max:365',
        ]);

        $clinic = Clinic::with(['tenant', 'subscription.plan'])->findOrFail($id);
        $changes = [];

        $subscription = Subscription::where('clinic_id', $clinic->id)->latest()->first();
        $planId = $request->filled('subscription_plan_id')
            ? (int) $request->subscription_plan_id
            : ($subscription?->subscription_plan_id ?? SubscriptionPlan::first()?->id);

        if ($planId) {
            $targetPlan = SubscriptionPlan::findOrFail($planId);
            if (!$subscription) {
                $subscription = Subscription::create([
                    'clinic_id' => $clinic->id,
                    'subscription_plan_id' => $targetPlan->id,
                    'status' => $request->input('status', $clinic->status === 'trial' ? 'trial' : 'active'),
                    'start_date' => now()->toDateString(),
                    'end_date' => now()->addMonth()->toDateString(),
                    'next_billing_date' => now()->addMonth()->toDateString(),
                    'trial_ends_at' => $request->filled('extend_trial_days')
                        ? now()->addDays((int) $request->extend_trial_days)->toDateString()
                        : null,
                ]);
                $changes[] = "assigned plan {$targetPlan->plan_name}";
            } elseif ((int) $subscription->subscription_plan_id !== $targetPlan->id) {
                $oldPlanName = $subscription->plan?->plan_name ?? 'None';
                $subscription->subscription_plan_id = $targetPlan->id;
                $changes[] = "changed plan from {$oldPlanName} to {$targetPlan->plan_name}";
            }
        }

        if ($subscription && $request->filled('extend_trial_days')) {
            $days = (int) $request->extend_trial_days;
            $baseDate = ($subscription->trial_ends_at && $subscription->trial_ends_at->isFuture())
                ? $subscription->trial_ends_at->copy()
                : Carbon::today();
            $newTrialEnd = $baseDate->addDays($days);

            $subscription->trial_ends_at = $newTrialEnd->toDateString();
            if (!$request->filled('status')) {
                $subscription->status = 'trial';
                $clinic->update(['status' => 'trial']);
            }
            if (!$subscription->end_date || $subscription->end_date->lt($newTrialEnd)) {
                $subscription->end_date = $newTrialEnd->toDateString();
            }
            $changes[] = "extended trial by {$days} days (until {$newTrialEnd->toDateString()})";
        }

        if ($request->filled('status')) {
            $newStatus = $request->status;
            if ($clinic->status !== $newStatus) {
                $oldStatus = $clinic->status;
                $clinic->update(['status' => $newStatus]);
                $changes[] = "changed status from {$oldStatus} to {$newStatus}";
            }

            if ($clinic->tenant) {
                $clinic->tenant->update([
                    'status' => in_array($newStatus, ['suspended', 'expired'], true) ? 'suspended' : 'active',
                ]);
            }

            if ($subscription) {
                $subscription->status = $newStatus;
                if ($newStatus === 'active') {
                    $subscription->end_date = now()->addMonth()->toDateString();
                    $subscription->next_billing_date = now()->addMonth()->toDateString();
                }
            }

            if (in_array($newStatus, ['suspended', 'expired'], true)) {
                $this->revokeClinicStaffTokens($clinic->id);
            }
        }

        if ($subscription && $subscription->isDirty()) {
            $subscription->save();
        }

        $summary = count($changes) > 0
            ? "Updated {$clinic->clinic_name}: " . implode('; ', $changes)
            : "Saved subscription settings for {$clinic->clinic_name}";

        $this->recordSuperadminAudit(
            $request,
            $clinic->id,
            'SUBSCRIPTION_UPDATED',
            'Clinic',
            $clinic->id,
            $summary
        );

        return response()->json([
            'success' => true,
            'message' => 'Clinic subscription updated successfully.',
            'clinic' => $clinic->fresh(['tenant', 'subscription.plan']),
        ]);
    }

    /**
     * Get all subscription plans
     */
    public function getPlans()
    {
        $plans = SubscriptionPlan::orderBy('monthly_price', 'asc')->get();
        return response()->json($plans);
    }

    /**
     * Create or update subscription plan
     */
    public function savePlan(Request $request)
    {
        $request->validate([
            'id' => 'nullable|integer|exists:subscription_plans,id',
            'plan_name' => 'required|string|max:255',
            'plan_code' => ['required', 'string', 'max:64', Rule::unique('subscription_plans', 'plan_code')->ignore($request->input('id'))],
            'monthly_price' => 'required|numeric|min:0|max:9999999',
            'appointment_limit' => 'nullable|integer|min:-1',
            'staff_limit' => 'nullable|integer|min:-1',
            'features' => 'required|array',
        ]);

        $data = $request->only([
            'plan_name',
            'plan_code',
            'monthly_price',
            'appointment_limit',
            'staff_limit',
            'features',
        ]);

        // Standardize limits (-1 or null means unlimited)
        if (($data['appointment_limit'] ?? null) == -1) {
            $data['appointment_limit'] = null;
        }
        if (($data['staff_limit'] ?? null) == -1) {
            $data['staff_limit'] = null;
        }

        $isUpdate = $request->filled('id');
        if ($isUpdate) {
            $plan = SubscriptionPlan::findOrFail($request->id);
            $plan->update($data);
        } else {
            $plan = SubscriptionPlan::create($data);
        }

        $this->recordSuperadminAudit(
            $request,
            null,
            $isUpdate ? 'PLAN_UPDATED' : 'PLAN_CREATED',
            'SubscriptionPlan',
            $plan->id,
            ($isUpdate ? 'Updated' : 'Created') . " subscription plan {$plan->plan_name} ({$plan->plan_code}) at ₱" . number_format((float) $plan->monthly_price, 0) . "/mo"
        );

        return response()->json([
            'success' => true,
            'plan' => $plan
        ]);
    }

    /**
     * Get pending clinic applications
     */
    public function getPendingApplications()
    {
        $pending = Clinic::where('status', 'pending')
            ->with(['subscription.plan'])
            ->latest('created_at')
            ->get()
            ->map(function ($clinic) {
                return [
                    'id' => $clinic->id,
                    'clinic_name' => $clinic->clinic_name,
                    'owner_name' => $clinic->owner_name ?: 'Applicant',
                    'email' => $clinic->email,
                    'contact_number' => $clinic->contact_number,
                    'address' => $clinic->address ?: 'Metro Manila, PH',
                    'requested_plan' => $clinic->subscription?->plan?->plan_name ?: 'Growth — ₱3,500/mo',
                    'plan_code' => $clinic->subscription?->plan?->plan_code ?: 'growth',
                    'status' => 'pending',
                    'created_at' => $clinic->created_at ? $clinic->created_at->format('Y-m-d') : now()->format('Y-m-d'),
                ];
            });

        return response()->json($pending);
    }

    /**
     * Approve clinic application
     */
    public function approveApplication(Request $request, $id)
    {
        $clinic = Clinic::with(['tenant', 'subscription'])->findOrFail($id);
        $clinic->update(['status' => 'active']);

        if ($clinic->tenant) {
            $clinic->tenant->update(['status' => 'active']);
        }

        if ($clinic->subscription) {
            $clinic->subscription->update(['status' => 'active']);
        } else {
            $defaultPlan = SubscriptionPlan::orderBy('monthly_price', 'asc')->first();
            if ($defaultPlan) {
                Subscription::create([
                    'clinic_id' => $clinic->id,
                    'subscription_plan_id' => $defaultPlan->id,
                    'status' => 'active',
                    'start_date' => now()->toDateString(),
                    'end_date' => now()->addMonth()->toDateString(),
                    'next_billing_date' => now()->addMonth()->toDateString(),
                ]);
            }
        }

        // Ensure owner staff account is activated so they can immediately sign in
        ClinicStaff::withoutGlobalScopes()
            ->where('clinic_id', $clinic->id)
            ->where('role', 'owner')
            ->get()
            ->each(function ($owner) {
                $updates = ['is_active' => true];
                if (!$owner->email_verified_at) {
                    $updates['email_verified_at'] = now();
                }
                $owner->update($updates);
            });

        // Best-effort approval email notification
        if (!empty($clinic->email)) {
            try {
                $mailService = resolve(\App\Services\MailService::class);
                $frontendUrl = rtrim((string) config('app.frontend_url', 'http://localhost:5173'), '/');
                $mailService->sendEmail(
                    $clinic->email,
                    "Clinic Application Approved - {$clinic->clinic_name}",
                    "<p>Hello " . e($clinic->owner_name ?: 'Clinic Owner') . ",</p><p>Your clinic application for <strong>" . e($clinic->clinic_name) . "</strong> has been approved by the Pivodent platform team. You may now sign in to your dashboard at <a href=\"{$frontendUrl}/login\">{$frontendUrl}/login</a>.</p>",
                    $clinic->clinic_name,
                    $clinic
                );
            } catch (\Throwable $e) {
                Log::warning('Failed to send clinic approval email', [
                    'clinic_id' => $clinic->id,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        $this->recordSuperadminAudit(
            $request,
            $clinic->id,
            'APPROVED',
            'Clinic',
            $clinic->id,
            "Approved application for {$clinic->clinic_name} and activated clinic workspace"
        );

        return response()->json([
            'success' => true,
            'message' => "Application for {$clinic->clinic_name} approved successfully.",
            'clinic' => $clinic->fresh(['tenant', 'subscription.plan'])
        ]);
    }

    /**
     * Reject clinic application
     */
    public function rejectApplication(Request $request, $id)
    {
        $request->validate([
            'reason' => 'nullable|string|max:500',
        ]);

        $clinic = Clinic::with('tenant')->findOrFail($id);
        $clinicName = $clinic->clinic_name;
        $reason = trim((string) $request->input('reason', ''));

        $clinic->update(['status' => 'suspended']);
        if ($clinic->tenant) {
            $clinic->tenant->update(['status' => 'suspended']);
        }
        $this->revokeClinicStaffTokens($clinic->id);

        $detailMsg = $reason !== ''
            ? "Rejected application for {$clinicName} (Reason: {$reason})"
            : "Rejected application for {$clinicName}";

        $this->recordSuperadminAudit(
            $request,
            $clinic->id,
            'REJECTED',
            'Clinic',
            $clinic->id,
            $detailMsg
        );

        return response()->json([
            'success' => true,
            'message' => "Application for {$clinicName} rejected.",
        ]);
    }

    /**
     * Get platform activity logs with filtering & pagination
     */
    public function getActivityLogs(Request $request)
    {
        $perPage = min(100, max(5, (int) $request->query('per_page', 25)));
        $query = $this->buildActivityLogsQuery($request);

        $paginator = $query->paginate($perPage);
        $formatted = $this->formatAuditLogs(collect($paginator->items()));

        $availableActions = AuditLog::withoutGlobalScopes()
            ->select('action')
            ->distinct()
            ->orderBy('action')
            ->pluck('action')
            ->map(fn ($a) => strtoupper(str_replace('_', ' ', (string) $a)))
            ->unique()
            ->values();

        return response()->json([
            'data' => $formatted,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
            'available_actions' => $availableActions,
        ]);
    }

    /**
     * Export filtered platform activity logs as CSV
     */
    public function exportActivityLogs(Request $request)
    {
        $logs = $this->buildActivityLogsQuery($request)
            ->take(5000)
            ->get();

        $formatted = $this->formatAuditLogs($logs);
        $filename = 'pivodent-audit-logs-' . now()->format('Ymd-His') . '.csv';

        return response()->streamDownload(function () use ($formatted) {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, ['ID', 'Timestamp', 'Admin', 'Action', 'Target Clinic', 'Detail', 'IP Address']);

            foreach ($formatted as $row) {
                fputcsv($handle, [
                    $row['id'],
                    $this->sanitizeCsvCell($row['timestamp']),
                    $this->sanitizeCsvCell($row['admin']),
                    $this->sanitizeCsvCell($row['action']),
                    $this->sanitizeCsvCell($row['target']),
                    $this->sanitizeCsvCell($row['detail']),
                    $this->sanitizeCsvCell($row['ip']),
                ]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Secret-protected cron trigger for hosts without a built-in cron daemon (e.g. Render Free Web Service)
     */
    public function runScheduledCron(Request $request)
    {
        $expected = (string) config('services.cron.secret', '');
        $provided = (string) $request->header('X-Cron-Secret', '');

        if ($expected === '' || $provided === '' || !hash_equals($expected, $provided)) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        Artisan::call('schedule:run');

        return response()->json([
            'success' => true,
            'output' => trim((string) Artisan::output()),
        ]);
    }

    /**
     * Manually trigger expiration sweep for overdue clinic free trials
     */
    public function expireTrialsNow(Request $request)
    {
        Artisan::call('clinics:expire-trials');
        $output = trim((string) Artisan::output());

        $this->recordSuperadminAudit(
            $request,
            null,
            'TRIAL_SWEEP_RUN',
            'Platform',
            0,
            $output !== '' ? "Manual trial expiration sweep: {$output}" : 'Ran manual trial expiration sweep'
        );

        return response()->json([
            'success' => true,
            'message' => $output !== '' ? $output : 'Trial expiration check completed.',
        ]);
    }

    /**
     * Trigger a password reset link for a clinic's owner account (Tier-2 support)
     */
    public function sendOwnerPasswordReset(Request $request, $id)
    {
        $clinic = Clinic::findOrFail($id);
        $owner = ClinicStaff::withoutGlobalScopes()
            ->where('clinic_id', $clinic->id)
            ->where('role', 'owner')
            ->first();

        if (!$owner) {
            return response()->json([
                'message' => 'No owner staff account found for this clinic.'
            ], 404);
        }

        $token = Str::random(64);
        $storedEmail = strtolower(trim($owner->email));

        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => $storedEmail],
            [
                'token' => Hash::make($token),
                'created_at' => now(),
            ]
        );

        $emailSent = false;
        $frontendUrl = rtrim((string) config('app.frontend_url', 'http://localhost:5173'), '/');
        $resetUrl = "{$frontendUrl}/reset-password?token={$token}&email=" . urlencode($owner->email);
        $portalLink = "{$frontendUrl}/login";

        // Revoke active owner sessions so they must sign in again with reset credentials
        $owner->tokens()->delete();

        try {
            $mailService = resolve(\App\Services\MailService::class);
            $emailSent = $mailService->sendEmail(
                $owner->email,
                "Password Reset Requested - {$clinic->clinic_name}",
                "<p>Hello " . e($owner->name) . ",</p><p>Pivodent platform support initiated a password reset for your clinic owner account at <strong>" . e($clinic->clinic_name) . "</strong>.</p><p><a href=\"{$resetUrl}\">Click here to set a new password</a></p><p>This link expires in 60 minutes.</p>",
                $clinic->clinic_name,
                $clinic
            );
        } catch (\Throwable $e) {
            Log::warning('Superadmin owner password reset email failed to send', [
                'clinic_id' => $clinic->id,
                'owner_email' => $owner->email,
                'error' => $e->getMessage(),
            ]);
        }

        $this->recordSuperadminAudit(
            $request,
            $clinic->id,
            'OWNER_PASSWORD_RESET',
            'ClinicStaff',
            $owner->id,
            "Issued password reset link for {$owner->email} ({$clinic->clinic_name})"
        );

        return response()->json([
            'success' => true,
            'email_sent' => $emailSent,
            'owner_email' => $owner->email,
            'reset_url' => $resetUrl,
            'portal_link' => $portalLink,
            'message' => $emailSent
                ? "Password reset link sent to {$owner->email}."
                : "Password reset token created for {$owner->email}, but SMTP delivery failed. Please check mail settings.",
        ]);
    }

    /**
     * Force-verify and activate a clinic's owner account (Tier-2 support)
     */
    public function verifyOwnerAccount(Request $request, $id)
    {
        $clinic = Clinic::findOrFail($id);
        $owner = ClinicStaff::withoutGlobalScopes()
            ->where('clinic_id', $clinic->id)
            ->where('role', 'owner')
            ->first();

        if (!$owner) {
            return response()->json([
                'message' => 'No owner staff account found for this clinic.'
            ], 404);
        }

        $owner->update([
            'email_verified_at' => $owner->email_verified_at ?: now(),
            'is_active' => true,
            'verification_token' => null,
            'verification_token_expires_at' => null,
        ]);

        $this->recordSuperadminAudit(
            $request,
            $clinic->id,
            'OWNER_VERIFIED',
            'ClinicStaff',
            $owner->id,
            "Manually verified & activated owner account {$owner->email} for {$clinic->clinic_name}"
        );

        return response()->json([
            'success' => true,
            'message' => "Owner account ({$owner->email}) is now verified and active.",
        ]);
    }

    /**
     * Change current authenticated superadmin's password
     */
    public function changePassword(Request $request)
    {
        $request->validate([
            'current_password' => 'required|string',
            'password' => 'required|string|min:8|max:255|confirmed',
        ]);

        $user = $request->user();
        if (!Hash::check($request->current_password, $user->password)) {
            return response()->json([
                'message' => 'Your current password is incorrect.'
            ], 422);
        }

        $user->update([
            'password' => Hash::make($request->password),
        ]);

        $this->recordSuperadminAudit(
            $request,
            null,
            'PASSWORD_CHANGED',
            'User',
            $user->id,
            "Superadmin {$user->email} changed their account password"
        );

        return response()->json([
            'success' => true,
            'message' => 'Password updated successfully.',
        ]);
    }

    /**
     * Update current authenticated superadmin's display name
     */
    public function updateProfile(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|min:2|max:255',
        ]);

        $user = $request->user();
        $user->update(['name' => trim($validated['name'])]);

        $this->recordSuperadminAudit(
            $request,
            null,
            'PROFILE_UPDATED',
            'User',
            $user->id,
            "Superadmin {$user->email} updated display name to {$user->name}"
        );

        return response()->json([
            'success' => true,
            'message' => 'Profile updated successfully.',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => 'superadmin',
                'is_superadmin' => true,
            ],
        ]);
    }

    /**
     * List active Sanctum sessions for the current superadmin
     */
    public function getSessions(Request $request)
    {
        $user = $request->user();
        $currentTokenId = $user->currentAccessToken()?->id;

        $sessions = $user->tokens()
            ->orderByDesc('last_used_at')
            ->orderByDesc('created_at')
            ->get()
            ->map(function ($t) use ($currentTokenId, $request) {
                return [
                    'id' => $t->id,
                    'name' => $t->name ?: 'Superadmin Web Session',
                    'is_current' => $t->id === $currentTokenId,
                    'last_used_at' => $t->last_used_at?->toIso8601String(),
                    'created_at' => $t->created_at?->toIso8601String(),
                    'ip' => $t->id === $currentTokenId ? $request->ip() : null,
                ];
            })
            ->values();

        return response()->json([
            'sessions' => $sessions,
            'last_login_at' => $user->tokens()->max('created_at'),
        ]);
    }

    /**
     * Revoke a specific superadmin session token
     */
    public function revokeSession(Request $request, $tokenId)
    {
        $user = $request->user();
        $token = $user->tokens()->where('id', $tokenId)->first();

        if (!$token) {
            return response()->json(['message' => 'Session not found.'], 404);
        }

        $isCurrent = $user->currentAccessToken()?->id === $token->id;
        $token->delete();

        return response()->json([
            'success' => true,
            'revoked_current' => $isCurrent,
            'message' => 'Session signed out.',
        ]);
    }

    /**
     * Revoke all active superadmin session tokens
     */
    public function revokeAllSessions(Request $request)
    {
        $user = $request->user();
        $user->tokens()->delete();

        return response()->json([
            'success' => true,
            'message' => 'All active sessions have been signed out.',
        ]);
    }

    /**
     * List all platform superadmin accounts
     */
    public function getSuperadmins()
    {
        $admins = User::where('is_superadmin', true)
            ->orderBy('created_at', 'asc')
            ->get(['id', 'name', 'email', 'created_at']);

        return response()->json($admins);
    }

    /**
     * Create a new superadmin account
     */
    public function createSuperadmin(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|max:255|unique:users,email',
            'password' => 'required|string|min:8|max:255',
        ]);

        $newAdmin = new User([
            'name' => trim($validated['name']),
            'email' => strtolower(trim($validated['email'])),
            'password' => Hash::make($validated['password']),
        ]);
        $newAdmin->is_superadmin = true;
        $newAdmin->email_verified_at = now();
        $newAdmin->save();

        $this->recordSuperadminAudit(
            $request,
            null,
            'SUPERADMIN_CREATED',
            'User',
            $newAdmin->id,
            "Added new superadmin account {$newAdmin->email}"
        );

        return response()->json([
            'success' => true,
            'message' => "Superadmin account for {$newAdmin->email} created.",
            'admin' => $newAdmin->only(['id', 'name', 'email', 'created_at']),
        ], 201);
    }

    /**
     * Remove superadmin privileges / account (prevents self-delete or removing the last superadmin)
     */
    public function deleteSuperadmin(Request $request, $id)
    {
        $target = User::where('is_superadmin', true)->findOrFail($id);
        $current = $request->user();

        if ($current && (int) $target->id === (int) $current->id) {
            return response()->json([
                'message' => 'You cannot remove your own active superadmin account.'
            ], 400);
        }

        if (User::where('is_superadmin', true)->count() <= 1) {
            return response()->json([
                'message' => 'Cannot remove the last remaining superadmin account.'
            ], 400);
        }

        $targetEmail = $target->email;
        $targetId = $target->id;
        $target->tokens()->delete();
        $target->delete();

        $this->recordSuperadminAudit(
            $request,
            null,
            'SUPERADMIN_REMOVED',
            'User',
            $targetId,
            "Removed superadmin account {$targetEmail}"
        );

        return response()->json([
            'success' => true,
            'message' => "Superadmin {$targetEmail} removed successfully.",
        ]);
    }

    /**
     * List all platform announcements
     */
    public function getAnnouncements()
    {
        $announcements = PlatformAnnouncement::with('creator:id,name,email')
            ->latest('created_at')
            ->get()
            ->map(function ($item) {
                return [
                    'id' => $item->id,
                    'title' => $item->title,
                    'message' => $item->message,
                    'type' => $item->type,
                    'is_active' => (bool) $item->is_active,
                    'starts_at' => $item->starts_at?->toIso8601String(),
                    'ends_at' => $item->ends_at?->toIso8601String(),
                    'created_by_email' => $item->creator?->email ?: 'Platform Admin',
                    'created_at' => $item->created_at?->format('Y-m-d H:i'),
                ];
            });

        return response()->json($announcements);
    }

    /**
     * Create or update a platform announcement / maintenance banner
     */
    public function saveAnnouncement(Request $request)
    {
        $validated = $request->validate([
            'id' => 'nullable|integer|exists:platform_announcements,id',
            'title' => 'required|string|max:160',
            'message' => 'required|string|max:1000',
            'type' => 'required|in:info,warning,maintenance',
            'is_active' => 'nullable|boolean',
            'starts_at' => 'nullable|date',
            'ends_at' => 'nullable|date|after_or_equal:starts_at',
        ]);

        $payload = [
            'title' => trim($validated['title']),
            'message' => trim($validated['message']),
            'type' => $validated['type'],
            'is_active' => $request->has('is_active') ? (bool) $validated['is_active'] : true,
            'starts_at' => $validated['starts_at'] ?? null,
            'ends_at' => $validated['ends_at'] ?? null,
        ];

        $isUpdate = $request->filled('id');
        if ($isUpdate) {
            $announcement = PlatformAnnouncement::findOrFail($request->id);
            $announcement->update($payload);
        } else {
            $payload['created_by'] = $request->user()?->id;
            $announcement = PlatformAnnouncement::create($payload);
        }

        $this->recordSuperadminAudit(
            $request,
            null,
            $isUpdate ? 'ANNOUNCEMENT_UPDATED' : 'ANNOUNCEMENT_CREATED',
            'PlatformAnnouncement',
            $announcement->id,
            ($isUpdate ? 'Updated' : 'Published') . " [{$announcement->type}] announcement: {$announcement->title}"
        );

        return response()->json([
            'success' => true,
            'announcement' => $announcement,
        ], $isUpdate ? 200 : 201);
    }

    /**
     * Toggle active state of an announcement
     */
    public function toggleAnnouncement(Request $request, $id)
    {
        $announcement = PlatformAnnouncement::findOrFail($id);
        $announcement->update(['is_active' => !$announcement->is_active]);

        $state = $announcement->is_active ? 'enabled' : 'disabled';
        $this->recordSuperadminAudit(
            $request,
            null,
            'ANNOUNCEMENT_TOGGLED',
            'PlatformAnnouncement',
            $announcement->id,
            "Announcement \"{$announcement->title}\" {$state}"
        );

        return response()->json([
            'success' => true,
            'is_active' => (bool) $announcement->is_active,
            'message' => "Announcement {$state}.",
        ]);
    }

    /**
     * Delete a platform announcement
     */
    public function deleteAnnouncement(Request $request, $id)
    {
        $announcement = PlatformAnnouncement::findOrFail($id);
        $title = $announcement->title;
        $annId = $announcement->id;
        $announcement->delete();

        $this->recordSuperadminAudit(
            $request,
            null,
            'ANNOUNCEMENT_DELETED',
            'PlatformAnnouncement',
            $annId,
            "Deleted platform announcement: {$title}"
        );

        return response()->json([
            'success' => true,
            'message' => 'Announcement deleted.',
        ]);
    }

    /**
     * Build filtered AuditLog query shared by getActivityLogs and exportActivityLogs
     */
    private function buildActivityLogsQuery(Request $request)
    {
        $query = AuditLog::withoutGlobalScopes()
            ->with('clinic')
            ->latest('created_at');

        if ($request->filled('action') && strtolower((string) $request->query('action')) !== 'all') {
            $rawAction = trim((string) $request->query('action'));
            $normalizedUnderscore = strtoupper(str_replace(' ', '_', $rawAction));
            $normalizedLower = strtolower(str_replace(' ', '_', $rawAction));
            $query->where(function ($q) use ($rawAction, $normalizedUnderscore, $normalizedLower) {
                $q->where('action', $rawAction)
                  ->orWhere('action', $normalizedUnderscore)
                  ->orWhere('action', $normalizedLower);
            });
        }

        if ($request->filled('clinic_id') && is_numeric($request->query('clinic_id'))) {
            $query->where('clinic_id', (int) $request->query('clinic_id'));
        }

        if ($request->filled('date_from')) {
            try {
                $from = Carbon::parse($request->query('date_from'))->startOfDay();
                $query->where('created_at', '>=', $from);
            } catch (\Throwable) {
                // Ignore malformed date filter
            }
        }

        if ($request->filled('date_to')) {
            try {
                $to = Carbon::parse($request->query('date_to'))->endOfDay();
                $query->where('created_at', '<=', $to);
            } catch (\Throwable) {
                // Ignore malformed date filter
            }
        }

        if ($request->filled('search')) {
            $term = '%' . strtolower(trim((string) $request->query('search'))) . '%';
            $driver = DB::getDriverName();
            $query->where(function ($q) use ($term, $driver) {
                $q->whereRaw('LOWER(action) LIKE ?', [$term])
                  ->orWhereRaw('LOWER(COALESCE(ip_address, \'\')) LIKE ?', [$term])
                  ->orWhereHas('clinic', function ($cq) use ($term) {
                      $cq->whereRaw('LOWER(clinic_name) LIKE ?', [$term]);
                  });

                if ($driver === 'pgsql') {
                    $q->orWhereRaw('LOWER(CAST(details AS TEXT)) LIKE ?', [$term]);
                } else {
                    $q->orWhereRaw('LOWER(COALESCE(details, \'\')) LIKE ?', [$term]);
                }
            });
        }

        return $query;
    }

    /**
     * Prevent CSV spreadsheet formula injection
     */
    private function sanitizeCsvCell($value): string
    {
        $str = (string) ($value ?? '');
        if ($str !== '' && preg_match('/^[=+\-@\t\r]/', $str)) {
            return "'" . $str;
        }
        return $str;
    }

    /**
     * Delete subscription plan
     */
    public function deletePlan(Request $request, $id)
    {
        $plan = SubscriptionPlan::findOrFail($id);

        // Prevent deleting plan if there are active subscriptions
        if (Subscription::where('subscription_plan_id', $id)->exists()) {
            return response()->json([
                'message' => 'Cannot delete plan because it is currently assigned to one or more clinics.'
            ], 400);
        }

        $planName = $plan->plan_name;
        $planCode = $plan->plan_code;
        $planId = $plan->id;
        $plan->delete();

        $this->recordSuperadminAudit(
            $request,
            null,
            'PLAN_DELETED',
            'SubscriptionPlan',
            $planId,
            "Deleted subscription plan {$planName} ({$planCode})"
        );

        return response()->json([
            'success' => true,
            'message' => 'Plan deleted successfully.'
        ]);
    }

    /**
     * Revoke all active Sanctum tokens for all staff belonging to a clinic
     */
    private function revokeClinicStaffTokens(int $clinicId): void
    {
        ClinicStaff::withoutGlobalScopes()
            ->where('clinic_id', $clinicId)
            ->get()
            ->each(function ($staff) {
                $staff->tokens()->delete();
            });
    }

    /**
     * Record a superadmin audit log entry with the actual authenticated admin's identity
     */
    private function recordSuperadminAudit(
        Request $request,
        ?int $clinicId,
        string $action,
        string $resourceType,
        int $resourceId,
        string $message
    ): void {
        $adminUser = $request->user();

        AuditLog::create([
            'clinic_id' => $clinicId,
            'user_id' => $adminUser?->id,
            'user_type' => 'superadmin',
            'action' => $action,
            'resource_type' => $resourceType,
            'resource_id' => $resourceId,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'details' => [
                'message' => $message,
                'admin_email' => $adminUser?->email,
                'admin_name' => $adminUser?->name,
            ],
        ]);
    }

    /**
     * Format audit logs with real actor email resolution (no hardcoded admin email, no N+1 queries)
     */
    private function formatAuditLogs($logs)
    {
        $userIds = $logs->where('user_type', 'superadmin')
            ->pluck('user_id')
            ->filter()
            ->unique()
            ->values();

        $staffIds = $logs->where('user_type', '!=', 'superadmin')
            ->pluck('user_id')
            ->filter()
            ->unique()
            ->values();

        $adminEmails = $userIds->isNotEmpty()
            ? User::whereIn('id', $userIds)->pluck('email', 'id')
            : collect();

        $staffEmails = $staffIds->isNotEmpty()
            ? ClinicStaff::withoutGlobalScopes()->whereIn('id', $staffIds)->pluck('email', 'id')
            : collect();

        return $logs->map(function ($log) use ($adminEmails, $staffEmails) {
            $details = is_array($log->details) ? $log->details : [];
            $detailsMsg = $details['message']
                ?? $details['note']
                ?? (count($details) > 0 ? json_encode($details) : $log->action);

            $actorEmail = $details['admin_email'] ?? null;
            if (!$actorEmail && $log->user_id) {
                $actorEmail = $log->user_type === 'superadmin'
                    ? ($adminEmails[$log->user_id] ?? null)
                    : ($staffEmails[$log->user_id] ?? null);
            }

            return [
                'id' => $log->id,
                'timestamp' => $log->created_at ? $log->created_at->format('Y-m-d H:i') : now()->format('Y-m-d H:i'),
                'admin' => $actorEmail ?: ($log->user_type === 'superadmin' ? 'Platform Admin' : 'Clinic Staff'),
                'action' => strtoupper(str_replace('_', ' ', $log->action)),
                'target' => $log->clinic?->clinic_name ?: 'Platform Core',
                'detail' => $detailsMsg,
                'ip' => $log->ip_address ?: '127.0.0.1',
            ];
        })->values();
    }
}
