<?php

namespace App\Http\Controllers\Clinic;

use App\Http\Controllers\Controller;
use App\Models\{Clinic, ClinicStaff};
use App\Services\{AuditLogger, MailService};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class StaffController extends Controller
{
    /**
     * Get list of staff users for the clinic
     */
    public function getStaff(Request $request)
    {
        $clinicId = $request->user()->clinic_id;
        if (!$clinicId) {
            return response()->json(['success' => false, 'message' => 'Unauthorized: User has no associated clinic.'], 403);
        }

        if (Gate::has('manage-staff') && !Gate::allows('manage-staff')) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only clinic owners and administrators can view staff.'
            ], 403);
        }

        $staff = ClinicStaff::where('clinic_id', $clinicId)
            ->orderBy('id', 'asc')
            ->get();

        // If no records in database yet, return the default mock list matching Figma
        if ($staff->isEmpty()) {
            return response()->json([
                'success' => true,
                'staff' => [
                    [
                        'id' => 1,
                        'name' => 'Admin_Name',
                        'email' => 'admin@pivodent.com',
                        'role' => 'Admin',
                        'role_display' => 'Admin',
                        'last_login' => 'Jul 19, 2026 10:30 AM',
                        'started' => 'Dec 12, 2022',
                        'is_active' => true,
                    ],
                    [
                        'id' => 2,
                        'name' => 'Dr. Park',
                        'email' => 'park@pivodent.com',
                        'role' => 'Dentist',
                        'role_display' => 'Dentist',
                        'last_login' => 'Jul 19, 2026 10:30 AM',
                        'started' => 'Jan 15, 2023',
                        'is_active' => true,
                    ],
                    [
                        'id' => 3,
                        'name' => 'Dr. Lee',
                        'email' => 'lee@pivodent.com',
                        'role' => 'Dentist',
                        'role_display' => 'Dentist',
                        'last_login' => 'Jul 19, 2026 10:30 AM',
                        'started' => 'Jan 10, 2023',
                        'is_active' => true,
                    ],
                    [
                        'id' => 4,
                        'name' => 'Miranda Bailey',
                        'email' => 'bailey@pivodent.com',
                        'role' => 'Dental Assistant',
                        'role_display' => 'Dental Assistant',
                        'last_login' => 'Jul 19, 2026 10:30 AM',
                        'started' => 'Jan 10, 2023',
                        'is_active' => true,
                    ],
                    [
                        'id' => 5,
                        'name' => 'Pia Carlos',
                        'email' => 'pia@pivodent.com',
                        'role' => 'Admin (restricted)',
                        'role_display' => 'Admin (restricted)',
                        'last_login' => 'Jul 19, 2026 10:30 AM',
                        'started' => 'Jan 10, 2023',
                        'is_active' => true,
                    ],
                ]
            ]);
        }

        $formatted = $staff
            ->unique(fn ($s) => strtolower(trim((string) $s->email)))
            ->values()
            ->map(function ($s) use ($request) {
            $roleDisplay = $s->permissions['role_title'] ?? match (strtolower($s->role)) {
                'owner', 'clinic owner' => 'Clinic Owner',
                'admin' => 'Admin',
                'doctor', 'dentist' => 'Dentist',
                'assistant', 'dental assistant' => 'Dental Assistant',
                'restricted', 'admin (restricted)' => 'Admin (restricted)',
                default => ucfirst($s->role),
            };

            return [
                'id' => $s->id,
                'name' => $s->name,
                'email' => $s->email,
                'role' => $roleDisplay,
                'role_display' => $roleDisplay,
                'last_login' => $s->updated_at ? $s->updated_at->format('M d, Y h:i A') : 'Jul 19, 2026 10:30 AM',
                'started' => $s->created_at ? $s->created_at->format('M d, Y') : 'Jan 10, 2023',
                'is_active' => (bool) $s->is_active,
                'invite_pending' => $s->isInvitationPending(),
            ];
        });

        return response()->json([
            'success' => true,
            'staff' => $formatted,
        ]);
    }

    /**
     * Create a new staff user and dispatch invite token email
     */
    public function createStaff(Request $request)
    {
        $clinicId = $request->user()->clinic_id;
        if (!$clinicId) {
            return response()->json(['success' => false, 'message' => 'Unauthorized: User has no associated clinic.'], 403);
        }

        if (Gate::has('manage-staff') && !Gate::allows('manage-staff')) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only clinic owners and administrators can view staff.'
            ], 403);
        }

        if (Gate::has('manage-staff') && !Gate::allows('manage-staff')) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only clinic owners and administrators can add staff.'
            ], 403);
        }

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|max:255',
            'role' => 'required|string|max:100',
            'password' => 'nullable|string|min:8|max:255',
        ]);

        // Check subscription tier limit on staff members
        $clinic = Clinic::with('subscription.plan')->find($clinicId);
        $plan = $clinic?->subscription?->plan;
        if ($plan && $plan->staff_limit) {
            $currentCount = ClinicStaff::where('clinic_id', $clinicId)->count();
            if ($currentCount >= $plan->staff_limit) {
                return response()->json([
                    'success' => false,
                    'message' => "Your subscription plan limit has been reached ({$plan->staff_limit} staff max). Please upgrade to add more team members."
                ], 403);
            }
        }

        // Map role to standard DB enum if needed
        $dbRole = match (strtolower($validated['role'])) {
            'clinic owner', 'owner', 'owner/administrator', 'owner / administrator' => 'owner',
            'dentist', 'doctor' => 'doctor',
            'admin', 'admin (restricted)', 'restricted' => 'admin',
            default => 'staff',
        };

        if ($dbRole === 'owner' && !$request->user()->isOwner()) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only a clinic owner can create another owner account.'
            ], 403);
        }

        $permissions = [
            'role_title' => $validated['role'],
        ];

        $normalizedEmail = strtolower(trim($validated['email']));
        $inviteToken = Str::random(40);
        $hashedInviteToken = hash('sha256', $inviteToken);
        $inviteExpiresAt = now()->addHours(48);

        // Check if email already exists globally (case-insensitive, across all clinics)
        $existing = ClinicStaff::withoutGlobalScopes()
            ->whereRaw('LOWER(email) = ?', [$normalizedEmail])
            ->first();
        if ($existing) {
            if ((int) $existing->clinic_id === (int) $clinicId && ($existing->isInvitationPending() || !$existing->email_verified_at)) {
                // Re-use and refresh existing pending invitation instead of duplicating the staff record
                $existing->update([
                    'name'              => trim($validated['name']),
                    'email'             => $normalizedEmail,
                    'role'              => $dbRole,
                    'permissions'       => $permissions,
                    'is_active'         => true,
                    'invite_token'      => $hashedInviteToken,
                    'invite_expires_at' => $inviteExpiresAt,
                ]);
                $staff = $existing;
            } else {
                return response()->json([
                    'success' => false,
                    'message' => 'A staff member or user with this email address already exists.',
                ], 422);
            }
        } else {
            $staff = ClinicStaff::create([
                'clinic_id'         => $clinicId,
                'name'              => trim($validated['name']),
                'email'             => $normalizedEmail,
                'password'          => Hash::make($validated['password'] ?? Str::random(16)),
                'role'              => $dbRole,
                'permissions'       => $permissions,
                'is_active'         => true,
                'invite_token'      => $hashedInviteToken,
                'invite_expires_at' => $inviteExpiresAt,
                'email_verified_at' => !empty($validated['password']) ? now() : null,
            ]);
        }

        // Send customized, high-end invitation email with activation link
        $appBaseUrl = rtrim(config('app.frontend_url', config('app.url', 'http://localhost:5173')), '/');
        $roleEncoded = urlencode($validated['role']);
        $rawClinicName = $clinic ? $clinic->clinic_name : 'Pivodent Dental Clinic';
        $clinicNameDisplay = ucwords(strtolower($rawClinicName));
        $clinicNameEncoded = urlencode($clinicNameDisplay);
        $staffNameEncoded = urlencode($staff->name);
        $inviteUrl = "{$appBaseUrl}/accept-invite?token={$inviteToken}&role={$roleEncoded}&clinic={$clinicNameEncoded}&name={$staffNameEncoded}";

        $inviteEmailSent = false;
        try {
            $mailService = resolve(MailService::class);
            $inviteEmailSent = $mailService->sendStaffInvitationEmail($clinic, $staff, $inviteUrl, $validated['role']);
        } catch (\Throwable $e) {
            Log::warning('Failed to dispatch staff invitation email: ' . $e->getMessage());
        }

        AuditLogger::log(
            $clinicId,
            'create_staff',
            'ClinicStaff',
            $staff->id,
            ['name' => $staff->name, 'email' => $staff->email, 'role' => $staff->role],
            $request
        );

        return response()->json([
            'success' => true,
            'invite_email_sent' => $inviteEmailSent,
            'message' => $inviteEmailSent
                ? 'Staff member created successfully. An invitation email has been dispatched.'
                : 'Staff member created, but the invitation email could not be sent. Share the invite link manually or check mail settings.',
            'staff' => [
                'id' => $staff->id,
                'name' => $staff->name,
                'email' => $staff->email,
                'role' => $validated['role'],
                'role_display' => $validated['role'],
                'last_login' => now()->format('M d, Y h:i A'),
                'started' => now()->format('M d, Y'),
                'is_active' => true,
                'invite_pending' => true,
                'invite_url' => $inviteUrl,
            ]
        ], 201);
    }

    /**
     * Update an existing staff user's profile and role
     */
    public function updateStaff(Request $request, int $id)
    {
        $clinicId = $request->user()->clinic_id;
        if (!$clinicId) {
            return response()->json(['success' => false, 'message' => 'Unauthorized: User has no associated clinic.'], 403);
        }

        if (Gate::has('manage-staff') && !Gate::allows('manage-staff')) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only clinic owners and administrators can view staff.'
            ], 403);
        }

        $staff = ClinicStaff::where('id', $id)->where('clinic_id', $clinicId)->first();
        if (!$staff) {
            return response()->json([
                'success' => false,
                'message' => 'Staff member not found.'
            ], 404);
        }

        if (is_string($request->input('email'))) {
            $request->merge(['email' => strtolower(trim($request->input('email')))]);
        }

        $validated = $request->validate([
            'name'        => 'required|string|max:255',
            'email'       => ['required', 'email', 'max:255', Rule::unique('clinic_staff', 'email')->ignore($id)],
            'role'        => 'required|string|max:100',
            'is_active'   => 'nullable|boolean',
            'permissions' => 'nullable|array',
        ]);

        $normalizedEmail = strtolower(trim($validated['email']));
        $duplicateExists = ClinicStaff::withoutGlobalScopes()
            ->whereRaw('LOWER(email) = ?', [$normalizedEmail])
            ->where('id', '!=', $id)
            ->exists();
        if ($duplicateExists) {
            return response()->json([
                'success' => false,
                'message' => 'The email has already been taken.',
                'errors'  => ['email' => ['The email has already been taken.']],
            ], 422);
        }

        if ($staff->isOwner() && !$request->user()->isOwner()) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only a clinic owner can modify an owner account.'
            ], 403);
        }

        $dbRole = match (strtolower($validated['role'])) {
            'clinic owner', 'owner', 'owner/administrator', 'owner / administrator' => 'owner',
            'dentist', 'doctor'     => 'doctor',
            'admin', 'admin (restricted)', 'restricted' => 'admin',
            default                 => 'staff',
        };

        if ($dbRole === 'owner' && !$request->user()->isOwner()) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only a clinic owner can assign the owner role.'
            ], 403);
        }

        if ($staff->id === $request->user()->id && $request->has('is_active') && !$request->boolean('is_active')) {
            return response()->json([
                'success' => false,
                'message' => 'You cannot deactivate your own account.'
            ], 403);
        }

        $permissions = is_array($staff->permissions) ? $staff->permissions : [];
        $permissions['role_title'] = $validated['role'];

        $updateData = [
            'name'        => trim($validated['name']),
            'email'       => $normalizedEmail,
            'role'        => $dbRole,
            'permissions' => $permissions,
        ];

        if ($request->has('is_active')) {
            $isActive = $request->boolean('is_active');
            $updateData['is_active'] = $isActive;
            if (!$isActive) {
                $staff->tokens()->delete();
                DB::table('personal_access_tokens')
                    ->where('tokenable_type', ClinicStaff::class)
                    ->where('tokenable_id', $staff->id)
                    ->delete();
            }
        }

        $staff->update($updateData);

        AuditLogger::log(
            $clinicId,
            'update_staff',
            'ClinicStaff',
            $staff->id,
            ['name' => $staff->name, 'email' => $staff->email, 'role' => $staff->role],
            $request
        );

        return response()->json([
            'success' => true,
            'message' => 'Staff member updated successfully.',
            'staff' => [
                'id'           => $staff->id,
                'name'         => $staff->name,
                'email'        => $staff->email,
                'role'         => $validated['role'],
                'role_display' => $validated['role'],
            ],
        ]);
    }

    /**
     * Delete a staff user and immediately revoke all session/API access
     */
    public function deleteStaff(Request $request, int $id)
    {
        $clinicId = $request->user()->clinic_id;
        if (!$clinicId) {
            return response()->json(['success' => false, 'message' => 'Unauthorized: User has no associated clinic.'], 403);
        }

        if (Gate::has('manage-staff') && !Gate::allows('manage-staff')) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only clinic owners and administrators can view staff.'
            ], 403);
        }

        if (Gate::has('manage-staff') && !Gate::allows('manage-staff')) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only clinic owners and administrators can remove staff.'
            ], 403);
        }

        $staff = ClinicStaff::where('id', $id)->where('clinic_id', $clinicId)->first();
        if (!$staff) {
            return response()->json([
                'success' => false,
                'message' => 'Staff member not found.'
            ], 404);
        }

        // Cannot remove the primary owner or oneself
        if ($staff->isOwner() || $staff->id === $request->user()->id) {
            return response()->json([
                'success' => false,
                'message' => 'Cannot remove yourself or the primary clinic owner.'
            ], 403);
        }

        DB::transaction(function () use ($staff, $clinicId, $request) {
            // 1. Immediately revoke and delete all personal access tokens
            $staff->tokens()->delete();
            DB::table('personal_access_tokens')
                ->where('tokenable_type', ClinicStaff::class)
                ->where('tokenable_id', $staff->id)
                ->delete();

            // 2. Mark inactive and invalidate any pending invite
            $staff->is_active = false;
            $staff->invite_token = null;
            $staff->invite_expires_at = null;
            $staff->save();

            // 3. Log audit action
            AuditLogger::log(
                $clinicId,
                'delete_staff',
                'ClinicStaff',
                $staff->id,
                ['name' => $staff->name, 'email' => $staff->email, 'role' => $staff->role],
                $request
            );

            // 4. Soft-delete the staff record to preserve historical FK integrity
            $staff->delete();
        });

        return response()->json([
            'success' => true,
            'message' => 'Staff member removed successfully and all dashboard access has been revoked immediately.',
        ]);
    }
}
