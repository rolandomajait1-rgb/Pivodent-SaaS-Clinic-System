<?php

namespace App\Http\Controllers\Clinic;

use App\Http\Controllers\Controller;
use App\Models\{Appointment, Clinic, Notification};
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

class NotificationController extends Controller
{
    /**
     * Get clinic dashboard notifications.
     * Pass ?history=1 to include full past notification history (appointments older than 7 days,
     * completed/no-show visits, cleared items, and dispatched email/Messenger logs).
     */
    public function getNotifications(Request $request)
    {
        $staff = $request->user();
        $clinicId = $staff->clinic_id;
        $clinic = Clinic::with('fbPageIntegration')->find($clinicId);
        $includeHistory = $request->boolean('history');

        $clearedAt = Cache::get("clinic_notifs_cleared_at_{$staff->id}");
        $clearedCarbon = $clearedAt ? Carbon::parse($clearedAt) : null;
        $readIds = Cache::get("clinic_notifs_read_{$staff->id}", []);
        if (!is_array($readIds)) {
            $readIds = [];
        }

        $isMarkedRead = static function (string $notifId, ?Carbon $timestamp) use ($readIds, $clearedCarbon, $includeHistory): bool {
            if (in_array($notifId, $readIds, true)) {
                return true;
            }
            if ($includeHistory && $clearedCarbon && $timestamp && $timestamp->lte($clearedCarbon)) {
                return true;
            }
            return false;
        };

        $notifications = [];

        // 1. Pending appointment requests requiring staff action
        $pendingQuery = Appointment::where('clinic_id', $clinicId)
            ->whereIn('status', ['pending', 'Pending'])
            ->with(['patient', 'service'])
            ->orderByDesc('created_at')
            ->limit(100);

        if (!$includeHistory && $clearedAt) {
            $pendingQuery->where('created_at', '>', $clearedAt);
        }

        $pendingAppointments = $pendingQuery->get();

        foreach ($pendingAppointments as $appt) {
            $patientName = $appt->patient?->full_name ?? 'Online Patient';
            $serviceName = $appt->service?->service_name ?? 'Dental Service';
            $dateFormatted = Carbon::parse($appt->appointment_date)->format('M j, Y');
            $timeFormatted = Carbon::parse($appt->appointment_time)->format('g:i A');
            $isFb = !empty($appt->patient?->fb_messenger_id) && !str_starts_with($appt->patient->fb_messenger_id, 'walkin_');

            $title = $isFb ? 'New Facebook Booking Request' : 'New Appointment Request';
            $description = "{$patientName} requested {$serviceName} for {$dateFormatted} at {$timeFormatted}.";

            $notifId = "appt_pending_{$appt->id}";
            $timestamp = $appt->created_at ?? now();

            $notifications[] = [
                'id' => $notifId,
                'title' => $title,
                'description' => $description,
                'time' => $timestamp->toISOString(),
                'type' => 'appointment_pending',
                'read' => $isMarkedRead($notifId, $timestamp),
                'icon' => $isFb ? 'facebook' : 'chat',
                'actionTab' => 'schedule',
                'appointmentId' => $appt->id,
            ];
        }

        // 2. Cancelled & No-Show appointments (7 days for recent, all-time up to 30 for history)
        $cancelledQuery = Appointment::where('clinic_id', $clinicId)
            ->whereIn('status', ['cancelled', 'Cancelled', 'no_show', 'No Show'])
            ->with(['patient', 'service'])
            ->orderByDesc('updated_at')
            ->take($includeHistory ? 30 : 10);

        if (!$includeHistory) {
            $cancelledQuery->where('updated_at', '>=', now()->subDays(7));
            if ($clearedAt) {
                $cancelledQuery->where('updated_at', '>', $clearedAt);
            }
        }

        $cancelledAppointments = $cancelledQuery->get();

        foreach ($cancelledAppointments as $appt) {
            $patientName = $appt->patient?->full_name ?? 'Patient';
            $serviceName = $appt->service?->service_name ?? 'Dental Service';
            $isNoShow = in_array(strtolower((string) $appt->status), ['no_show', 'no show'], true);
            $reason = !empty($appt->cancellation_reason) ? ": \"{$appt->cancellation_reason}\"" : '.';

            $notifId = "appt_cancelled_{$appt->id}";
            $timestamp = $appt->updated_at ?? now();

            $notifications[] = [
                'id' => $notifId,
                'title' => $isNoShow ? 'Patient No-Show' : 'Appointment Cancelled',
                'description' => $isNoShow
                    ? "Appointment for {$patientName} ({$serviceName}) was marked as No-Show."
                    : "Appointment for {$patientName} ({$serviceName}) was cancelled{$reason}",
                'time' => $timestamp->toISOString(),
                'type' => 'appointment_cancelled',
                'read' => $isMarkedRead($notifId, $timestamp),
                'icon' => 'cancel',
                'actionTab' => 'schedule',
                'appointmentId' => $appt->id,
            ];
        }

        // 3. Confirmed/Approved appointments (7 days for recent, all-time up to 30 for history)
        $approvedQuery = Appointment::where('clinic_id', $clinicId)
            ->whereIn('status', ['approved', 'Approved', 'confirmed', 'Confirmed'])
            ->with(['patient', 'service'])
            ->orderByDesc('updated_at')
            ->take($includeHistory ? 30 : 10);

        if (!$includeHistory) {
            $approvedQuery->where('updated_at', '>=', now()->subDays(7));
            if ($clearedAt) {
                $approvedQuery->where('updated_at', '>', $clearedAt);
            }
        }

        $approvedAppointments = $approvedQuery->get();

        foreach ($approvedAppointments as $appt) {
            $patientName = $appt->patient?->full_name ?? 'Patient';
            $serviceName = $appt->service?->service_name ?? 'Dental Service';
            $dateFormatted = Carbon::parse($appt->appointment_date)->format('M j, Y');
            $timeFormatted = Carbon::parse($appt->appointment_time)->format('g:i A');
            $queueSuffix = $appt->queue_number ? " (Queue #{$appt->queue_number})" : '';

            $notifId = "appt_approved_{$appt->id}";
            $timestamp = $appt->updated_at ?? now();

            $notifications[] = [
                'id' => $notifId,
                'title' => 'Appointment Confirmed',
                'description' => "{$patientName}'s appointment for {$serviceName} is confirmed for {$dateFormatted} at {$timeFormatted}{$queueSuffix}.",
                'time' => $timestamp->toISOString(),
                'type' => 'appointment_approved',
                'read' => $isMarkedRead($notifId, $timestamp),
                'icon' => 'check_circle',
                'actionTab' => 'schedule',
                'appointmentId' => $appt->id,
            ];
        }

        // 4. History-only: Completed visits & logged patient notification dispatches
        if ($includeHistory) {
            $completedAppointments = Appointment::where('clinic_id', $clinicId)
                ->whereIn('status', ['completed', 'Completed'])
                ->with(['patient', 'service'])
                ->orderByDesc('updated_at')
                ->take(30)
                ->get();

            foreach ($completedAppointments as $appt) {
                $patientName = $appt->patient?->full_name ?? 'Patient';
                $serviceName = $appt->service?->service_name ?? 'Dental Service';
                $dateFormatted = Carbon::parse($appt->appointment_date)->format('M j, Y');

                $notifId = "appt_completed_{$appt->id}";
                $timestamp = $appt->updated_at ?? now();

                $notifications[] = [
                    'id' => $notifId,
                    'title' => 'Visit Completed',
                    'description' => "{$patientName} completed {$serviceName} on {$dateFormatted}.",
                    'time' => $timestamp->toISOString(),
                    'type' => 'appointment_approved',
                    'read' => true,
                    'icon' => 'check_circle',
                    'actionTab' => 'schedule',
                    'appointmentId' => $appt->id,
                ];
            }

            $dispatchedLogs = Notification::where('clinic_id', $clinicId)
                ->whereIn('status', ['sent', 'delivered', 'failed'])
                ->with('patient')
                ->orderByDesc('created_at')
                ->take(25)
                ->get();

            foreach ($dispatchedLogs as $log) {
                $patientName = $log->patient?->full_name ?? 'Patient';
                $channelLabel = match (strtolower((string) $log->channel)) {
                    'email' => 'Email',
                    'messenger' => 'Messenger',
                    'sms' => 'SMS',
                    default => 'Message',
                };
                $typeLabel = match (strtolower((string) $log->notification_type)) {
                    'approval' => 'Confirmation',
                    'booking_confirmation', 'confirmation' => 'Booking Notice',
                    'cancellation' => 'Cancellation Notice',
                    'reminder_24h', 'reminder_3h', 'reminder_1h' => 'Visit Reminder',
                    'follow_up' => 'Post-Visit Follow-up',
                    default => 'Notification',
                };
                $isFailed = strtolower((string) $log->status) === 'failed';
                $notifId = "notif_log_{$log->id}";
                $timestamp = $log->sent_at ?? $log->created_at ?? now();

                $notifications[] = [
                    'id' => $notifId,
                    'title' => $isFailed
                        ? "{$channelLabel} {$typeLabel} Failed"
                        : "{$channelLabel} {$typeLabel} Sent",
                    'description' => $isFailed
                        ? "Could not deliver {$channelLabel} to {$patientName}."
                        : "Delivered to {$patientName} via {$channelLabel}.",
                    'time' => $timestamp->toISOString(),
                    'type' => $isFailed ? 'appointment_cancelled' : 'system',
                    'read' => true,
                    'icon' => $isFailed ? 'cancel' : ($log->channel === 'messenger' ? 'facebook' : 'sync'),
                    'actionTab' => $log->channel === 'messenger' ? 'inbox' : 'schedule',
                    'appointmentId' => $log->appointment_id,
                ];
            }
        }

        // 5. System status notification
        $sysId = "sys_clinic_live_{$clinicId}";
        if ($includeHistory || !$clearedAt || Carbon::parse($clearedAt)->lt(now()->subDays(1))) {
            $hasFb = $clinic && $clinic->fbPageIntegration && $clinic->fbPageIntegration->is_active;
            $pageNameRaw = $clinic?->fbPageIntegration?->fb_page_name;
            $pageName = !empty($pageNameRaw) ? "'{$pageNameRaw}'" : 'Facebook Page';
            $sysTime = $clinic?->updated_at ?? now()->subHours(2);
            $notifications[] = [
                'id' => $sysId,
                'title' => $hasFb ? 'Facebook Chatbot Connected' : 'Online Booking Portal Active',
                'description' => $hasFb
                    ? "Clinic {$pageName} is connected and listening for patient messages."
                    : "Public booking portal is live and accepting patient appointments at /book/{$clinic->slug}.",
                'time' => $sysTime->toISOString(),
                'type' => 'system',
                'read' => $isMarkedRead($sysId, $sysTime),
                'icon' => $hasFb ? 'facebook' : 'sync',
                'actionTab' => 'settings',
                'appointmentId' => null,
            ];
        }

        // Sort descending by time
        usort($notifications, function ($a, $b) {
            return strtotime($b['time']) <=> strtotime($a['time']);
        });

        if ($includeHistory && count($notifications) > 60) {
            $notifications = array_slice($notifications, 0, 60);
        }

        $unreadCount = count(array_filter($notifications, fn($n) => !$n['read']));

        return response()->json([
            'notifications' => $notifications,
            'unread_count' => $unreadCount,
            'is_history' => $includeHistory,
        ]);
    }

    /**
     * Mark single notification as read
     */
    public function markAsRead(Request $request, string $id)
    {
        if (!preg_match('/^[A-Za-z0-9_\-:]{1,100}$/', $id)) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid notification ID format.',
                'errors' => ['id' => ['The notification ID format is invalid.']],
            ], 422);
        }

        $staff = $request->user();
        $readIds = Cache::get("clinic_notifs_read_{$staff->id}", []);
        if (!is_array($readIds)) {
            $readIds = [];
        }

        if (!in_array($id, $readIds, true)) {
            $readIds[] = $id;
            if (count($readIds) > 500) {
                $readIds = array_slice($readIds, -500);
            }
            Cache::put("clinic_notifs_read_{$staff->id}", $readIds, now()->addDays(30));
        }

        return response()->json([
            'success' => true,
            'message' => 'Notification marked as read.',
            'read_ids' => $readIds,
        ]);
    }

    /**
     * Mark all notifications as read
     */
    public function markAllAsRead(Request $request)
    {
        $staff = $request->user();
        $current = $this->getNotifications($request)->getData(true);
        $notifications = $current['notifications'] ?? [];

        $allIds = array_column($notifications, 'id');
        Cache::put("clinic_notifs_read_{$staff->id}", $allIds, now()->addDays(30));

        return response()->json([
            'success' => true,
            'message' => 'All notifications marked as read.',
        ]);
    }

    /**
     * Clear all notifications history
     */
    public function clearAll(Request $request)
    {
        $staff = $request->user();
        Cache::put("clinic_notifs_cleared_at_{$staff->id}", now()->toISOString(), now()->addDays(30));
        Cache::forget("clinic_notifs_read_{$staff->id}");

        return response()->json([
            'success' => true,
            'message' => 'Notification history cleared.',
        ]);
    }
}
