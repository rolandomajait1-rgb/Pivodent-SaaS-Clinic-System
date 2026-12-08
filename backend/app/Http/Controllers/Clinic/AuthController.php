<?php

namespace App\Http\Controllers\Clinic;

use App\Http\Controllers\Controller;
use App\Models\{Clinic, ClinicStaff, Tenant, SubscriptionPlan, Subscription, DentalService};
use App\Services\AuditLogger;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{Hash, DB, Log, Http};
use Illuminate\Support\Str;

class AuthController extends Controller
{
    /**
     * Authenticate staff member
     */
    public function login(Request $request)
    {
        $request->validate([
            'email' => 'required|email|max:255',
            'password' => 'required|string|max:255',
        ]);

        $normalizedEmail = strtolower(trim($request->email));
        $staff = ClinicStaff::withoutGlobalScopes()
            ->whereRaw('LOWER(email) = ?', [$normalizedEmail])
            ->first();

        if (!$staff || !Hash::check($request->password, $staff->password)) {
            return response()->json([
                'message' => 'Invalid email or password.'
            ], 401);
        }

        if (!$staff->email_verified_at) {
            return response()->json([
                'requires_verification' => true,
                'email' => $staff->email,
                'message' => 'Please verify your email address to activate your account. Check your inbox for the verification link.'
            ], 403);
        }

        if (!$staff->is_active) {
            return response()->json([
                'message' => 'Your account is deactivated. Please contact support.'
            ], 403);
        }

        $clinic = Clinic::with(['fbPageIntegration', 'subscription.plan'])->find($staff->clinic_id);

        if ($blockedResponse = $this->checkClinicAccessStatus($clinic)) {
            return $blockedResponse;
        }

        // Delete old tokens for this user
        $staff->tokens()->delete();

        // Create new Sanctum token
        $token = $staff->createToken('dashboard-access')->plainTextToken;

        return response()->json([
            'user' => [
                'id' => $staff->id,
                'name' => $staff->name,
                'email' => $staff->email,
                'pending_email' => $staff->pending_email,
                'role' => $staff->role,
                'role_display' => $staff->permissions['role_title'] ?? $staff->role,
                'clinic_id' => $staff->clinic_id,
                'permissions' => $staff->permissions ?? [],
            ],
            'clinic' => $clinic,
            'token' => $token
        ]);
    }

    /**
     * Get current authenticated user profile & session validity
     */
    public function me(Request $request)
    {
        $staff = $request->user();
        if (!$staff || !$staff->is_active) {
            return response()->json([
                'message' => 'Your account has been deactivated or removed by the clinic administrator.'
            ], 401);
        }

        $clinic = Clinic::with(['fbPageIntegration', 'subscription.plan'])->find($staff->clinic_id);
        $staffCount = $staff->clinic_id
            ? ClinicStaff::where('clinic_id', $staff->clinic_id)->count()
            : 1;
        $planName = $clinic?->subscription?->plan?->plan_name ?? 'Free Trial';

        return response()->json([
            'user' => [
                'id' => $staff->id,
                'name' => $staff->name,
                'email' => $staff->email,
                'pending_email' => $staff->pending_email,
                'role' => $staff->role,
                'role_display' => $staff->permissions['role_title'] ?? $staff->role,
                'job_title' => $staff->permissions['job_title'] ?? null,
                'phone' => $staff->permissions['phone'] ?? null,
                'avatar_url' => $staff->permissions['avatar_url'] ?? null,
                'member_since' => $staff->created_at ? $staff->created_at->format('M Y') : 'Jan 2024',
                'is_active' => (bool) $staff->is_active,
                'clinic_id' => $staff->clinic_id,
                'permissions' => $staff->permissions ?? [],
                'stats' => [
                    'member_since' => $staff->created_at ? $staff->created_at->format('M Y') : 'Jan 2024',
                    'staff_count' => $staffCount,
                    'plan_name' => $planName,
                ],
            ],
            'clinic' => $clinic
        ]);
    }

    /**
     * Update authenticated user's profile (and clinic info if owner)
     */
    public function updateProfile(Request $request)
    {
        $staff = $request->user();
        if (!$staff || !$staff->is_active) {
            return response()->json(['message' => 'Unauthorized.'], 401);
        }

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|max:255',
            'job_title' => 'nullable|string|max:255',
            'phone' => 'nullable|string|max:50',
            'avatar_url' => [
                'nullable',
                'string',
                function ($attribute, $value, $fail) {
                    $val = trim((string) $value);
                    if ($val === '') {
                        return;
                    }
                    if (preg_match('/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+\/=\r\n]+$/i', $val)) {
                        if (strlen($val) > 5 * 1024 * 1024) {
                            $fail('The avatar image data is too large.');
                        }
                        return;
                    }
                    if (strlen($val) <= 2048 && filter_var($val, FILTER_VALIDATE_URL)) {
                        $scheme = strtolower((string) parse_url($val, PHP_URL_SCHEME));
                        if (in_array($scheme, ['http', 'https'], true)) {
                            return;
                        }
                    }
                    $fail('The avatar URL must be a valid http(s) URL or a base64 image data URI.');
                },
            ],
            // Optional clinic fields (only applied if user is clinic owner)
            'clinic_name' => 'nullable|string|max:255',
            'city' => 'nullable|string|max:120',
            'clinic_phone' => 'nullable|string|max:50',
            'clinic_email' => 'nullable|email|max:255',
            'website' => 'nullable|url:http,https|max:255',
            'address' => 'nullable|string|max:500',
        ]);

        $normalizedEmail = strtolower(trim($validated['email']));
        $currentEmail = strtolower(trim((string) $staff->email));
        $emailChanged = $normalizedEmail !== $currentEmail;

        if ($emailChanged) {
            $emailExists = ClinicStaff::withoutGlobalScopes()
                ->where(function ($query) use ($normalizedEmail) {
                    $query->whereRaw('LOWER(email) = ?', [$normalizedEmail])
                        ->orWhereRaw('LOWER(pending_email) = ?', [$normalizedEmail]);
                })
                ->where('id', '!=', $staff->id)
                ->exists();

            if ($emailExists) {
                return response()->json([
                    'success' => false,
                    'message' => 'That email address is already in use by another account.',
                ], 422);
            }
        }

        $perms = is_array($staff->permissions) ? $staff->permissions : [];
        if (array_key_exists('job_title', $validated)) {
            $perms['job_title'] = $validated['job_title'];
        }
        if (array_key_exists('phone', $validated)) {
            $perms['phone'] = $validated['phone'];
        }
        if (array_key_exists('avatar_url', $validated)) {
            $perms['avatar_url'] = $validated['avatar_url'];
        }

        $staffUpdate = [
            'name' => trim($validated['name']),
            'permissions' => $perms,
        ];

        $emailVerificationPending = false;
        $verificationEmailSent = true;
        if ($emailChanged) {
            $verificationToken = Str::random(64);
            $staffUpdate['pending_email'] = $normalizedEmail;
            $staffUpdate['verification_token'] = hash('sha256', $verificationToken);
            $staffUpdate['verification_token_expires_at'] = now()->addHours(24);
            $emailVerificationPending = true;
            $verificationEmailSent = false;

            try {
                $mailService = resolve(\App\Services\MailService::class);
                $frontendUrl = config('app.frontend_url', 'http://localhost:5173');
                $verifyUrl = rtrim($frontendUrl, '/') . '/verify-email?token=' . $verificationToken;
                $subject = 'Confirm your new email address - Pivodent Dental System';
                $escapedName = e(trim($validated['name']));
                $escapedNewEmail = e($normalizedEmail);
                $clinicForEmail = Clinic::find($staff->clinic_id);
                $clinicLabel = $clinicForEmail?->clinic_name ?: 'Pivodent';
                $verificationEmailSent = $mailService->sendEmail($normalizedEmail, $subject, '', $clinicLabel, $clinicForEmail, [
                    'badge_text' => 'EMAIL VERIFICATION',
                    'headline' => 'Confirm your<br />new email.',
                    'greeting' => "Hello {$escapedName},",
                    'intro' => "You requested to update your Pivodent account email to <strong style=\"color: #0F3E38; font-weight: 600;\">{$escapedNewEmail}</strong>. Confirm ownership below to apply this change.",
                    'card_title' => 'Account update details',
                    'meta_columns' => [
                        ['label' => 'STATUS', 'value' => 'Pending', 'is_pill' => true],
                        ['label' => 'NEW EMAIL', 'value' => $normalizedEmail],
                        ['label' => 'DENTAL CLINIC', 'value' => $clinicLabel],
                    ],
                    'cta_url' => $verifyUrl,
                    'cta_label' => 'Confirm New Email Address',
                    'expiry_text' => 'This confirmation link is unique to you and will expire in <strong style="color: #0F3E38; font-weight: 700;">24 hours.</strong>',
                    'fallback_label' => 'click here to confirm your new email.',
                    'footer_question' => 'Didn’t request this change?',
                ]);
            } catch (\Throwable $e) {
                Log::error('Failed to send pending email verification: ' . $e->getMessage());
            }
        }

        $staff->update($staffUpdate);
        $staff->refresh();

        $clinic = Clinic::with(['fbPageIntegration', 'subscription.plan'])->find($staff->clinic_id);
        if ($clinic && $staff->isOwner()) {
            $branding = is_array($clinic->branding_settings) ? $clinic->branding_settings : [];
            if (array_key_exists('city', $validated)) {
                $branding['city'] = $validated['city'];
            }
            if (array_key_exists('website', $validated)) {
                $branding['website'] = $validated['website'];
            }

            $clinicUpdate = ['branding_settings' => $branding];
            if (!empty($validated['clinic_name'])) {
                $clinicUpdate['clinic_name'] = trim($validated['clinic_name']);
            }
            if (array_key_exists('clinic_phone', $validated) && $validated['clinic_phone'] !== null) {
                $clinicUpdate['contact_number'] = $validated['clinic_phone'];
            }
            if (array_key_exists('clinic_email', $validated) && $validated['clinic_email'] !== null) {
                $clinicUpdate['email'] = strtolower(trim($validated['clinic_email']));
            }
            if (array_key_exists('address', $validated) && $validated['address'] !== null) {
                $clinicUpdate['address'] = $validated['address'];
            }

            $clinic->update($clinicUpdate);
            $clinic->refresh();
        }

        $staffCount = $staff->clinic_id
            ? ClinicStaff::where('clinic_id', $staff->clinic_id)->count()
            : 1;
        $planName = $clinic?->subscription?->plan?->plan_name ?? 'Free Trial';

        return response()->json([
            'success' => true,
            'email_verification_pending' => $emailVerificationPending,
            'email_verification_sent' => $verificationEmailSent,
            'pending_email' => $staff->pending_email,
            'message' => $emailVerificationPending
                ? ($verificationEmailSent
                    ? 'Profile updated. Please check your new email inbox to verify and complete the email change.'
                    : 'Profile updated, but we could not send the confirmation email to your new address. Please try again later.')
                : 'Profile updated successfully.',
            'user' => [
                'id' => $staff->id,
                'name' => $staff->name,
                'email' => $staff->email,
                'pending_email' => $staff->pending_email,
                'role' => $staff->role,
                'role_display' => $staff->permissions['role_title'] ?? $staff->role,
                'job_title' => $staff->permissions['job_title'] ?? null,
                'phone' => $staff->permissions['phone'] ?? null,
                'avatar_url' => $staff->permissions['avatar_url'] ?? null,
                'member_since' => $staff->created_at ? $staff->created_at->format('M Y') : 'Jan 2024',
                'is_active' => (bool) $staff->is_active,
                'clinic_id' => $staff->clinic_id,
                'permissions' => $staff->permissions ?? [],
                'stats' => [
                    'member_since' => $staff->created_at ? $staff->created_at->format('M Y') : 'Jan 2024',
                    'staff_count' => $staffCount,
                    'plan_name' => $planName,
                ],
            ],
            'clinic' => $clinic,
        ]);
    }

    /**
     * Change authenticated staff member's password from My Profile
     */
    public function changePassword(Request $request)
    {
        $staff = $request->user();
        if (!$staff || !$staff->is_active) {
            return response()->json(['message' => 'Unauthorized.'], 401);
        }

        $validated = $request->validate([
            'current_password' => 'required|string|max:255',
            'password' => 'required|string|min:8|max:128|confirmed',
        ]);

        if (!Hash::check($validated['current_password'], $staff->password)) {
            return response()->json([
                'message' => 'Your current password is incorrect.',
                'errors' => [
                    'current_password' => ['Your current password is incorrect.'],
                ],
            ], 422);
        }

        if (Hash::check($validated['password'], $staff->password)) {
            return response()->json([
                'message' => 'New password must be different from your current password.',
                'errors' => [
                    'password' => ['New password must be different from your current password.'],
                ],
            ], 422);
        }

        $staff->password = Hash::make($validated['password']);
        $staff->save();

        // Revoke other active tokens while preserving the current session token
        $currentToken = $staff->currentAccessToken();
        if ($currentToken && isset($currentToken->id)) {
            $staff->tokens()->where('id', '!=', $currentToken->id)->delete();
        }

        AuditLogger::log(
            $staff->clinic_id,
            'change_password',
            'ClinicStaff',
            $staff->id,
            ['email' => $staff->email],
            $request
        );

        return response()->json([
            'success' => true,
            'message' => 'Password updated successfully.',
        ]);
    }

    /**
     * Logout staff member
     */
    public function logout(Request $request)
    {
        if ($request->user() && $request->user()->currentAccessToken()) {
            $request->user()->currentAccessToken()->delete();
        }

        return response()->json([
            'message' => 'Logged out successfully.'
        ]);
    }

    /**
     * Register new clinic and owner account
     */
    public function register(Request $request)
    {
        $request->validate([
            'clinic_name' => 'required|string|max:255',
            'owner_name' => 'required|string|max:255',
            'email' => 'required|email|max:255',
            'password' => 'required|string|min:8|max:255|confirmed',
            'contact_number' => 'required|string|max:50',
            'address' => 'required|string|max:500',
        ]);

        $normalizedEmail = strtolower(trim($request->email));
        $emailTaken = ClinicStaff::withoutGlobalScopes()
            ->withTrashed()
            ->where(function ($q) use ($normalizedEmail) {
                $q->whereRaw('LOWER(email) = ?', [$normalizedEmail])
                    ->orWhereRaw('LOWER(pending_email) = ?', [$normalizedEmail]);
            })
            ->exists()
            || Clinic::withTrashed()
                ->whereRaw('LOWER(email) = ?', [$normalizedEmail])
                ->exists();

        if ($emailTaken) {
            return response()->json([
                'message' => 'The email has already been taken.',
                'errors' => [
                    'email' => ['The email has already been taken.'],
                ],
            ], 422);
        }

        try {
            DB::beginTransaction();

            // Create tenant first with a collision-safe subdomain
            $baseSlug = Str::slug($request->clinic_name) ?: 'clinic';
            $subdomain = $baseSlug . '-' . Str::lower(Str::random(4));
            while (Tenant::withTrashed()->where('subdomain', $subdomain)->exists()) {
                $subdomain = $baseSlug . '-' . Str::lower(Str::random(6));
            }

            $tenant = Tenant::create([
                'tenant_name' => $request->clinic_name,
                'subdomain' => $subdomain,
                'status' => 'active',
            ]);

            // Create clinic linked to tenant
            $clinic = Clinic::create([
                'tenant_id' => $tenant->id,
                'clinic_name' => $request->clinic_name,
                'owner_name' => $request->owner_name,
                'email' => $normalizedEmail,
                'contact_number' => $request->contact_number,
                'address' => $request->address,
                'status' => 'trial',
                'notification_settings' => [
                    'email_enabled' => true,
                    'chatbot_enabled' => true,
                    'email_confirmation_enabled' => true,
                    'email_reminder_enabled' => true,
                    'email_post_visit_enabled' => true,
                    'email_subject_approved' => 'Confirmed: Your Appointment at {clinic_name}',
                    'email_body_approved' => '<p>Dear <strong>{patient_name}</strong>,</p><p>Great news! Your dental appointment for <strong>{service_name}</strong> on <strong>{date}</strong> at <strong>{time}</strong> has been approved and confirmed by our team.</p><p>Reference: <strong>{reference}</strong></p><p>See you soon!</p>',
                    'email_subject_cancelled' => 'Cancelled: Your Appointment at {clinic_name}',
                    'email_body_cancelled' => '<p>Dear <strong>{patient_name}</strong>,</p><p>Please be advised that your appointment (Ref: {reference}) has been cancelled.</p><p>{reason}</p>',
                ]
            ]);

            // Create subscription
            $freePlan = SubscriptionPlan::where('plan_code', 'FREE')->first() 
                ?? SubscriptionPlan::first();
                
            if ($freePlan) {
                Subscription::create([
                    'clinic_id' => $clinic->id,
                    'subscription_plan_id' => $freePlan->id,
                    'status' => 'trial',
                    'start_date' => now(),
                    'end_date' => now()->addMonth(),
                    'trial_ends_at' => now()->addDays(30),
                ]);
            }

            $verificationToken = Str::random(64);

            // Create owner staff account (unverified until email link is clicked)
            $staff = ClinicStaff::create([
                'clinic_id' => $clinic->id,
                'name' => $request->owner_name,
                'email' => $normalizedEmail,
                'password' => Hash::make($request->password),
                'role' => 'owner',
                'permissions' => ['all'],
                'is_active' => false,
                'email_verified_at' => null,
                'verification_token' => hash('sha256', $verificationToken),
                'verification_token_expires_at' => now()->addHours(24),
            ]);

            // Create default dental services
            $defaultServices = [
                ['service_name' => 'General Checkup', 'price' => 500, 'category' => 'General Dentistry'],
                ['service_name' => 'Teeth Cleaning', 'price' => 800, 'category' => 'Preventive'],
                ['service_name' => 'Tooth Extraction', 'price' => 1500, 'category' => 'Oral Surgery'],
                ['service_name' => 'Dental Filling', 'price' => 1200, 'category' => 'Restorative'],
            ];

            foreach ($defaultServices as $index => $service) {
                DentalService::create([
                    'clinic_id' => $clinic->id,
                    'service_name' => $service['service_name'],
                    'price' => $service['price'],
                    'duration_minutes' => 45,
                    'category' => $service['category'],
                    'is_active' => true,
                    'sort_order' => $index + 1,
                ]);
            }

            DB::commit();

            // Send registration email verification link
            $verificationEmailSent = false;
            try {
                $mailService = resolve(\App\Services\MailService::class);
                $frontendUrl = config('app.frontend_url', 'http://localhost:5173');
                $verifyUrl = rtrim($frontendUrl, '/') . '/verify-email?token=' . $verificationToken;
                $subject = "Verify your email - Pivodent Dental System";
                $escapedOwnerName = e($request->owner_name);
                $escapedClinicName = e($request->clinic_name);
                $verificationEmailSent = $mailService->sendEmail($staff->email, $subject, '', $clinic->clinic_name, $clinic, [
                    'badge_text' => 'ACCOUNT ACTIVATION',
                    'headline' => 'Verify your<br />clinic account.',
                    'greeting' => "Hello {$escapedOwnerName},",
                    'intro' => "Thank you for registering <strong style=\"color: #0F3E38; font-weight: 600;\">{$escapedClinicName}</strong> on the Pivodent Dental SaaS platform. Verify your email address to activate your clinic dashboard.",
                    'card_title' => 'Your clinic workspace',
                    'meta_columns' => [
                        ['label' => 'ACCOUNT ROLE', 'value' => 'Clinic Owner', 'is_pill' => true],
                        ['label' => 'DENTAL CLINIC', 'value' => $clinic->clinic_name],
                        ['label' => 'LOCATION', 'value' => $clinic->address ?: 'Clinic Directory'],
                    ],
                    'checklist_label' => 'INCLUDED SETUP',
                    'checklist' => [
                        'Appointment Calendar & Queue Management',
                        'Messenger AI Chatbot & Patient Inbox',
                        'Patient Records, Reports & Staff Access',
                    ],
                    'cta_url' => $verifyUrl,
                    'cta_label' => 'Verify Email & Activate Clinic',
                    'expiry_text' => 'This activation link is unique to you and will expire in <strong style="color: #0F3E38; font-weight: 700;">24 hours.</strong>',
                    'fallback_label' => 'click here to verify your clinic account.',
                    'footer_question' => 'Need help getting started?',
                ]);
            } catch (\Throwable $e) {
                Log::error('Failed to send registration verification email: ' . $e->getMessage());
            }

            if (!$verificationEmailSent) {
                // Roll back the uncommitted-equivalent registration artifacts so the user can retry without "email already taken"
                try {
                    DB::transaction(function () use ($clinic, $tenant, $staff) {
                        DentalService::where('clinic_id', $clinic->id)->delete();
                        Subscription::where('clinic_id', $clinic->id)->delete();
                        $staff->forceDelete();
                        $clinic->forceDelete();
                        $tenant->forceDelete();
                    });
                } catch (\Throwable $cleanupException) {
                    Log::error('Failed to clean up registration after verification email failure: ' . $cleanupException->getMessage());
                }

                return response()->json([
                    'requires_verification' => false,
                    'verification_email_sent' => false,
                    'email' => $staff->email,
                    'message' => 'We could not send your verification email right now, so your registration was not completed. Please try again shortly or contact support.',
                ], 503);
            }

            return response()->json([
                'requires_verification' => true,
                'verification_email_sent' => true,
                'email' => $staff->email,
                'message' => 'Registration initiated! Please check your email to verify your account.'
            ], 201);

        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Registration failed: ' . $e->getMessage());
            
            return response()->json([
                'message' => 'Registration failed. Please try again.'
            ], 500);
        }
    }

    /**
     * Verify email via token (handles both initial registration and pending email changes)
     */
    public function verifyEmail(Request $request)
    {
        $request->validate([
            'token' => 'required|string|max:255',
        ]);

        $hashedToken = hash('sha256', $request->token);
        $staff = ClinicStaff::withoutGlobalScopes()
            ->where('verification_token', $hashedToken)
            ->first();

        if (!$staff) {
            return response()->json([
                'message' => 'Invalid or expired verification link.'
            ], 400);
        }

        if ($staff->verification_token_expires_at && $staff->verification_token_expires_at->isPast()) {
            $staff->update([
                'verification_token' => null,
                'verification_token_expires_at' => null,
            ]);

            return response()->json([
                'expired' => true,
                'message' => 'This verification link has expired. Please request a new verification email.'
            ], 400);
        }

        $emailChanged = false;
        $updatePayload = [
            'email_verified_at' => now(),
            'is_active' => true,
            'verification_token' => null,
            'verification_token_expires_at' => null,
        ];

        if (!empty($staff->pending_email)) {
            $pendingEmail = strtolower(trim($staff->pending_email));
            $conflict = ClinicStaff::withoutGlobalScopes()
                ->withTrashed()
                ->whereRaw('LOWER(email) = ?', [$pendingEmail])
                ->where('id', '!=', $staff->id)
                ->exists();

            if ($conflict) {
                $staff->update([
                    'pending_email' => null,
                    'verification_token' => null,
                    'verification_token_expires_at' => null,
                ]);

                return response()->json([
                    'message' => 'That email address is already in use by another account.'
                ], 422);
            }

            $updatePayload['email'] = $pendingEmail;
            $updatePayload['pending_email'] = null;
            $emailChanged = true;
        }

        $staff->update($updatePayload);
        $staff->refresh();

        $clinic = Clinic::with(['fbPageIntegration', 'subscription.plan'])->find($staff->clinic_id);

        // Delete old tokens and generate new session token
        $staff->tokens()->delete();
        $token = $staff->createToken('dashboard-access')->plainTextToken;

        return response()->json([
            'verified' => true,
            'email_changed' => $emailChanged,
            'message' => $emailChanged
                ? 'Your new email address has been verified and updated!'
                : 'Email verified successfully! Your clinic account is now active.',
            'user' => [
                'id' => $staff->id,
                'name' => $staff->name,
                'email' => $staff->email,
                'pending_email' => $staff->pending_email,
                'role' => $staff->role,
                'role_display' => $staff->permissions['role_title'] ?? $staff->role,
                'clinic_id' => $staff->clinic_id,
                'permissions' => $staff->permissions ?? [],
            ],
            'clinic' => $clinic,
            'token' => $token,
        ]);
    }

    /**
     * Resend verification email (initial registration or pending email change)
     */
    public function resendVerification(Request $request)
    {
        $request->validate([
            'email' => 'required|email|max:255',
        ]);

        $normalizedEmail = strtolower(trim($request->email));
        $staff = ClinicStaff::withoutGlobalScopes()
            ->where(function ($query) use ($normalizedEmail) {
                $query->whereRaw('LOWER(email) = ?', [$normalizedEmail])
                    ->orWhereRaw('LOWER(pending_email) = ?', [$normalizedEmail]);
            })
            ->first();

        $isPendingEmailChange = $staff && !empty($staff->pending_email)
            && strtolower(trim($staff->pending_email)) === $normalizedEmail;

        if ($staff && (!$staff->email_verified_at || $isPendingEmailChange)) {
            $verificationToken = Str::random(64);
            $staff->update([
                'verification_token' => hash('sha256', $verificationToken),
                'verification_token_expires_at' => now()->addHours(24),
            ]);

            $targetEmail = $isPendingEmailChange ? $normalizedEmail : $staff->email;
            $clinic = Clinic::find($staff->clinic_id);
            $clinicName = e($clinic ? $clinic->clinic_name : 'your clinic');

            $verificationEmailSent = false;
            try {
                $mailService = resolve(\App\Services\MailService::class);
                $frontendUrl = config('app.frontend_url', 'http://localhost:5173');
                $verifyUrl = rtrim($frontendUrl, '/') . '/verify-email?token=' . $verificationToken;
                $subject = $isPendingEmailChange
                    ? 'Confirm your new email address - Pivodent Dental System'
                    : 'Verify your email - Pivodent Dental System';
                $escapedStaffName = e($staff->name);
                $rawClinicName = $clinic ? $clinic->clinic_name : 'Pivodent';
                $verificationEmailSent = $mailService->sendEmail($targetEmail, $subject, '', $rawClinicName, $clinic, [
                    'badge_text' => 'EMAIL VERIFICATION',
                    'headline' => $isPendingEmailChange
                        ? 'Confirm your<br />new email.'
                        : 'Verify your<br />email address.',
                    'greeting' => "Hello {$escapedStaffName},",
                    'intro' => "Here is your fresh verification link for <strong style=\"color: #0F3E38; font-weight: 600;\">{$clinicName}</strong>. Confirm below to activate your access.",
                    'card_title' => 'Verification details',
                    'meta_columns' => [
                        ['label' => 'STATUS', 'value' => 'Pending Verification', 'is_pill' => true],
                        ['label' => 'EMAIL ADDRESS', 'value' => $targetEmail],
                        ['label' => 'DENTAL CLINIC', 'value' => $rawClinicName],
                    ],
                    'cta_url' => $verifyUrl,
                    'cta_label' => 'Verify Email Address',
                    'expiry_text' => 'This verification link is unique to you and will expire in <strong style="color: #0F3E38; font-weight: 700;">24 hours.</strong>',
                    'fallback_label' => 'click here to verify your email address.',
                    'footer_question' => 'Questions about this verification?',
                ]);
            } catch (\Throwable $e) {
                Log::error('Failed to resend verification email: ' . $e->getMessage());
            }

            if (!$verificationEmailSent) {
                Log::warning('Verification resend request could not dispatch an email.', [
                    'staff_id' => $staff->id,
                    'pending_email_change' => $isPendingEmailChange,
                ]);

                return response()->json([
                    'verification_email_sent' => false,
                    'message' => 'We could not send your verification email right now. Please try again later or contact support.',
                ], 503);
            }
        }

        return response()->json([
            'verification_email_sent' => true,
            'message' => 'If an unverified account exists with that email address, we have sent a fresh verification email. Check your inbox and spam folder.'
        ]);
    }

    /**
     * Authenticate staff member via Google Sign-In
     */
    public function googleLogin(Request $request)
    {
        $request->validate([
            'credential' => 'required|string',
        ]);

        $idToken = $request->credential;

        // Verify token via Google API with resilient timeout and error handling
        try {
            $response = Http::timeout(15)
                ->get("https://oauth2.googleapis.com/tokeninfo", [
                    'id_token' => $idToken,
                ]);
        } catch (\Throwable $e) {
            Log::error('Google Auth verification request failed: ' . $e->getMessage());
            return response()->json([
                'message' => 'Unable to contact Google authentication service. Please check your internet connection or try again.'
            ], 500);
        }

        if ($response->failed()) {
            Log::warning('Google Auth tokeninfo rejected token', [
                'status' => $response->status(),
                'body' => $response->body(),
            ]);
            return response()->json([
                'message' => 'Google authentication failed. The token is invalid or expired. Please sign in again.'
            ], 400);
        }

        $payload = $response->json();

        $clientId = config('services.google.client_id');
        if (empty($clientId) || ($payload['aud'] ?? null) !== $clientId) {
            Log::warning('Google Auth client ID missing or mismatch', [
                'configured' => !empty($clientId),
                'received' => $payload['aud'] ?? null,
            ]);
            return response()->json([
                'message' => 'Google authentication failed. Client ID mismatch or not configured.'
            ], 400);
        }

        if (filter_var($payload['email_verified'] ?? false, FILTER_VALIDATE_BOOLEAN) !== true) {
            return response()->json([
                'message' => 'Google authentication failed. Email address is not verified.'
            ], 400);
        }

        $email = $payload['email'] ?? null;
        if (!$email) {
            return response()->json([
                'message' => 'Unable to retrieve email address from Google profile.'
            ], 400);
        }

        // Case-insensitive lookup for staff (allows unverified newly-registered owners to activate via Google)
        $staff = ClinicStaff::withoutGlobalScopes()
            ->whereRaw('LOWER(email) = ?', [strtolower(trim($email))])
            ->first();

        if (!$staff) {
            Log::info('Google Auth staff not found', ['email' => $email]);
            return response()->json([
                'message' => 'No registered staff account found for this Google email address (' . $email . '). Please make sure you are using your registered clinic email.'
            ], 401);
        }

        if (!$staff->is_active && $staff->email_verified_at) {
            return response()->json([
                'message' => 'Your account is deactivated. Please contact support.'
            ], 403);
        }

        // Automatically mark email as verified and activate since Google has verified it
        if (!$staff->email_verified_at || !$staff->is_active) {
            $staff->email_verified_at = $staff->email_verified_at ?: now();
            $staff->is_active = true;
            $staff->verification_token = null;
            $staff->verification_token_expires_at = null;
            $staff->save();
        }

        $clinic = Clinic::with(['fbPageIntegration', 'subscription.plan'])->find($staff->clinic_id);

        if ($blockedResponse = $this->checkClinicAccessStatus($clinic)) {
            return $blockedResponse;
        }

        $staff->tokens()->delete();
        $token = $staff->createToken('dashboard-access')->plainTextToken;

        Log::info('Google Auth login successful', [
            'staff_id' => $staff->id,
            'clinic_id' => $staff->clinic_id,
            'email' => $staff->email,
        ]);

        return response()->json([
            'user' => [
                'id' => $staff->id,
                'name' => $staff->name,
                'email' => $staff->email,
                'pending_email' => $staff->pending_email,
                'role' => $staff->role,
                'role_display' => $staff->permissions['role_title'] ?? $staff->role,
                'clinic_id' => $staff->clinic_id,
                'permissions' => $staff->permissions ?? [],
            ],
            'clinic' => $clinic,
            'token' => $token
        ]);
    }

    /**
     * Send password reset link to staff email
     */
    public function forgotPassword(Request $request)
    {
        $request->validate(['email' => 'required|email']);

        $normalizedEmail = strtolower(trim($request->email));
        $staff = ClinicStaff::withoutGlobalScopes()
            ->whereRaw('LOWER(email) = ?', [$normalizedEmail])
            ->first();
        if ($staff) {
            $token = Str::random(64);
            $storedEmail = strtolower(trim($staff->email));

            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $storedEmail],
                ['token' => Hash::make($token), 'created_at' => now()]
            );

            try {
                $mailService = resolve(\App\Services\MailService::class);
                $clinic = Clinic::find($staff->clinic_id);
                $appBaseUrl = rtrim(config('app.frontend_url', 'http://localhost:5173'), '/');
                $resetUrl = "{$appBaseUrl}/reset-password?token={$token}&email=" . urlencode($staff->email);

                $subject = "Reset Your Pivodent Password";
                $escapedStaffName = e($staff->name);
                $clinicLabel = $clinic?->clinic_name ?: 'Pivodent';
                $mailService->sendClinicMail($clinic, $staff->email, $subject, '', [
                    'badge_text' => 'ACCOUNT SECURITY',
                    'headline' => 'Reset your<br />account password.',
                    'greeting' => "Hello {$escapedStaffName},",
                    'intro' => "We received a request to reset the password for your <strong style=\"color: #0F3E38; font-weight: 600;\">{$clinicLabel}</strong> account. Click below to choose a new password.",
                    'card_title' => 'Password reset request',
                    'meta_columns' => [
                        ['label' => 'SECURITY', 'value' => 'Password Reset', 'is_pill' => true],
                        ['label' => 'ACCOUNT EMAIL', 'value' => $staff->email],
                        ['label' => 'DENTAL CLINIC', 'value' => $clinicLabel],
                    ],
                    'cta_url' => $resetUrl,
                    'cta_label' => 'Reset Password & Sign In',
                    'expiry_text' => 'This reset link is unique to you and will expire in <strong style="color: #0F3E38; font-weight: 700;">60 minutes.</strong>',
                    'fallback_label' => 'click here to reset your password.',
                    'footer_question' => 'Didn’t request a password reset?',
                ]);
            } catch (\Throwable $e) {
                Log::warning('Failed to dispatch password reset email: ' . $e->getMessage());
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'If an account exists with that email address, a password reset link has been dispatched.'
        ]);
    }

    /**
     * Reset staff password using verification token
     */
    public function resetPassword(Request $request)
    {
        $request->validate([
            'token' => 'required|string|max:255',
            'email' => 'required|email|max:255',
            'password' => 'required|string|min:8|max:255|confirmed',
        ]);

        $normalizedEmail = strtolower(trim($request->email));
        $record = DB::table('password_reset_tokens')
            ->whereRaw('LOWER(email) = ?', [$normalizedEmail])
            ->first();
        if (!$record || !Hash::check($request->token, $record->token)) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid or expired password reset token.'
            ], 422);
        }

        // Token expires after 60 minutes
        if (Carbon::parse($record->created_at)->addMinutes(60)->isPast()) {
            DB::table('password_reset_tokens')->whereRaw('LOWER(email) = ?', [$normalizedEmail])->delete();
            return response()->json([
                'success' => false,
                'message' => 'Password reset token has expired. Please request a new link.'
            ], 422);
        }

        $staff = ClinicStaff::withoutGlobalScopes()
            ->whereRaw('LOWER(email) = ?', [$normalizedEmail])
            ->firstOrFail();
        $staff->password = Hash::make($request->password);
        $staff->save();
        $staff->tokens()->delete();

        DB::table('password_reset_tokens')->whereRaw('LOWER(email) = ?', [$normalizedEmail])->delete();

        AuditLogger::log(
            $staff->clinic_id,
            'password_reset_completed',
            'ClinicStaff',
            $staff->id,
            ['email' => $staff->email],
            $request
        );

        return response()->json([
            'success' => true,
            'message' => 'Password reset successfully. You may now log in with your new password.'
        ]);
    }

    /**
     * Check if a staff invitation token is still valid and pending
     */
    public function checkInvite(Request $request)
    {
        $token = (string) $request->query('token', '');
        if ($token === '') {
            return response()->json([
                'valid' => false,
                'message' => 'Missing invitation token.',
            ]);
        }

        $hashedToken = hash('sha256', $token);
        $staff = ClinicStaff::withoutGlobalScopes()
            ->where('invite_token', $hashedToken)
            ->first();
        if (!$staff) {
            return response()->json([
                'valid' => false,
                'already_accepted' => true,
                'message' => 'This invitation has already been activated. Please sign in with your password.',
            ]);
        }

        if ($staff->invite_expires_at && $staff->invite_expires_at->isPast()) {
            return response()->json([
                'valid' => false,
                'expired' => true,
                'message' => 'This invitation has expired. Please ask your clinic administrator to re-invite you.',
            ]);
        }

        return response()->json([
            'valid' => true,
            'name' => $staff->name,
            'email' => $staff->email,
            'role' => $staff->permissions['role_title'] ?? $staff->role,
        ]);
    }

    /**
     * Accept staff invitation and activate account
     */
    public function acceptInvite(Request $request)
    {
        $request->validate([
            'token' => 'required|string|max:255',
            'password' => 'required|string|min:8|max:255|confirmed',
        ]);

        $hashedToken = hash('sha256', (string) $request->token);
        $staff = ClinicStaff::withoutGlobalScopes()
            ->where('invite_token', $hashedToken)
            ->first();

        if (!$staff) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid invitation link or token.'
            ], 404);
        }

        if ($staff->invite_expires_at && $staff->invite_expires_at->isPast()) {
            return response()->json([
                'success' => false,
                'message' => 'This invitation has expired. Please ask your clinic administrator to re-invite you.'
            ], 410);
        }

        $staff->password = Hash::make($request->password);
        $staff->invite_token = null;
        $staff->invite_expires_at = null;
        $staff->is_active = true;
        $staff->email_verified_at = now();
        $staff->save();

        $clinic = Clinic::with('fbPageIntegration')->find($staff->clinic_id);
        $token = $staff->createToken('dashboard-access')->plainTextToken;

        AuditLogger::log(
            $staff->clinic_id,
            'accept_staff_invitation',
            'ClinicStaff',
            $staff->id,
            ['email' => $staff->email, 'role' => $staff->role],
            $request
        );

        return response()->json([
            'success' => true,
            'message' => 'Invitation accepted and account activated successfully!',
            'user' => [
                'id' => $staff->id,
                'name' => $staff->name,
                'email' => $staff->email,
                'pending_email' => $staff->pending_email,
                'role' => $staff->role,
                'role_display' => $staff->permissions['role_title'] ?? $staff->role,
                'clinic_id' => $staff->clinic_id,
                'permissions' => $staff->permissions ?? [],
            ],
            'clinic' => $clinic,
            'token' => $token
        ]);
    }

    /**
     * Block login when the staff member's clinic is suspended, expired, pending, or missing.
     */
    private function checkClinicAccessStatus(?Clinic $clinic): ?\Illuminate\Http\JsonResponse
    {
        if (!$clinic) {
            return response()->json([
                'message' => 'The clinic associated with your account is no longer active.',
                'clinic_status' => 'missing',
            ], 403);
        }

        $status = strtolower((string) $clinic->status);
        if (in_array($status, ['suspended', 'expired', 'pending', 'deleted', 'cancelled'], true)) {
            $message = match ($status) {
                'suspended' => 'Your clinic account has been suspended. Please contact Pivodent platform support.',
                'expired' => 'Your clinic subscription or trial has expired. Please contact support to renew.',
                'pending' => 'Your clinic application is currently pending superadmin approval.',
                default => 'Your clinic account is not active. Please contact support.',
            };

            return response()->json([
                'message' => $message,
                'clinic_status' => $status,
            ], 403);
        }

        return null;
    }
}
