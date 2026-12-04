<?php

namespace App\Http\Middleware;

use Closure;
use App\Models\ClinicStaff;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureStaffIsActive
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && $user instanceof ClinicStaff) {
            // Check if staff user was deactivated (false or 0)
            if (isset($user->is_active) && ($user->is_active === false || $user->is_active === 0 || $user->is_active === '0')) {
                if (method_exists($user, 'tokens')) {
                    $user->tokens()->delete();
                }
                return response()->json([
                    'message' => 'Your account has been deactivated or removed by the clinic administrator.',
                    'account_status' => 'deactivated'
                ], 401);
            }

            // Check if associated clinic exists and is valid (if staff has clinic_id)
            if ($user->clinic_id) {
                $clinic = $user->clinic;
                $clinicStatus = $clinic ? strtolower((string) $clinic->status) : null;
                if (!$clinic || in_array($clinicStatus, ['suspended', 'expired', 'pending', 'deleted', 'cancelled'], true)) {
                    if (method_exists($user, 'tokens')) {
                        $user->tokens()->delete();
                    }

                    $message = match ($clinicStatus) {
                        'suspended' => 'Your clinic account has been suspended. Please contact platform support.',
                        'expired' => 'Your clinic subscription or trial has expired. Please contact platform support to renew.',
                        'pending' => 'Your clinic application is still pending superadmin approval.',
                        default => 'The clinic associated with your account is no longer active.',
                    };

                    return response()->json([
                        'message' => $message,
                        'account_status' => 'clinic_inactive',
                        'clinic_status' => $clinicStatus ?? 'missing',
                    ], 401);
                }
            }
        }

        return $next($request);
    }
}
