<?php

namespace App\Http\Controllers\Clinic;

use App\Http\Controllers\Controller;
use App\Models\{Appointment, Clinic, Patient, CalendarSlot};
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{DB, Gate, Log};
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use App\Services\AuditLogger;

class AppointmentController extends Controller
{
    /**
     * Get dashboard counts and today's schedule
     */
    public function getOverview(Request $request)
    {
        $clinicId = $request->user()->clinic_id;
        $clinic = Clinic::with('subscription.plan')->find($clinicId);
        $now = Carbon::now();
        $today = Carbon::today()->toDateString();

        $startThisMonth = $now->copy()->startOfMonth();
        $endThisMonth = $now->copy()->endOfMonth();
        $startLastMonth = $now->copy()->subMonth()->startOfMonth();
        $endLastMonth = $now->copy()->subMonth()->endOfMonth();

        // 1. Patient metrics (single aggregate query instead of 3 separate COUNT round-trips)
        $patientStats = Patient::where('clinic_id', $clinicId)
            ->selectRaw(
                'COUNT(*) as total_patients, ' .
                'SUM(CASE WHEN created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) as new_this_month, ' .
                'SUM(CASE WHEN created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) as new_last_month',
                [$startThisMonth, $endThisMonth, $startLastMonth, $endLastMonth]
            )
            ->first();
        $totalPatients = (int) ($patientStats->total_patients ?? 0);
        $newPatientsThisMonth = (int) ($patientStats->new_this_month ?? 0);
        $newPatientsLastMonth = (int) ($patientStats->new_last_month ?? 0);
        $newPatientsGrowth = $newPatientsThisMonth - $newPatientsLastMonth;

        // 2. Pending bookings (requiring clinic staff action)
        $pendingCount = Appointment::where('clinic_id', $clinicId)
            ->whereIn('status', ['pending', 'Pending'])
            ->count();

        // 3. Today's Appointments
        $todayAppointments = Appointment::where('clinic_id', $clinicId)
            ->whereDate('appointment_date', $today)
            ->with(['patient', 'service'])
            ->orderBy('appointment_time')
            ->get();

        $totalAppointmentsToday = $todayAppointments->count();

        $completedToday = $todayAppointments->filter(fn($a) => in_array(strtolower($a->status), ['completed']))->count();

        $noShowsToday = $todayAppointments->filter(fn($a) => in_array(strtolower($a->status), ['cancelled', 'no_show', 'missed', 'rejected']))->count();
        $noShowsRateToday = $totalAppointmentsToday > 0 ? round(($noShowsToday / $totalAppointmentsToday) * 100, 1) : 0;

        $remainingToday = $todayAppointments->filter(fn($a) => in_array(strtolower($a->status), ['pending', 'approved', 'waiting', 'serving', 'in_progress', 'confirmed', 'scheduled']))->count();

        $activeQueue = $todayAppointments->filter(fn($a) => in_array(strtolower($a->status), ['approved', 'serving', 'in_progress', 'confirmed']))->count();

        // 4. Monthly Appointments, Revenue, and Cancellation Rate
        $thisMonthAppointments = Appointment::where('clinic_id', $clinicId)
            ->whereBetween('appointment_date', [$startThisMonth->toDateString(), $endThisMonth->toDateString()])
            ->with(['service', 'patient'])
            ->get();

        $totalAppointmentsThisMonth = $thisMonthAppointments->count();
        $cancelledThisMonth = $thisMonthAppointments->filter(fn($a) => in_array(strtolower($a->status), ['cancelled', 'rejected', 'no_show']))->count();
        $cancellationRateThisMonth = $totalAppointmentsThisMonth > 0 ? round(($cancelledThisMonth / $totalAppointmentsThisMonth) * 100, 1) : 0;

        $revenueThisMonth = $thisMonthAppointments
            ->filter(fn($a) => in_array(strtolower($a->status), ['completed', 'approved', 'serving']))
            ->sum(fn($a) => $a->service ? (float)$a->service->price : 0);

        $revenueLastMonth = (float) DB::table('appointments')
            ->join('dental_services', 'appointments.dental_service_id', '=', 'dental_services.id')
            ->where('appointments.clinic_id', $clinicId)
            ->whereBetween('appointments.appointment_date', [$startLastMonth->toDateString(), $endLastMonth->toDateString()])
            ->whereIn(DB::raw('LOWER(appointments.status)'), ['completed', 'approved', 'serving'])
            ->sum('dental_services.price');

        if ($revenueLastMonth > 0) {
            $revenueGrowth = round((($revenueThisMonth - $revenueLastMonth) / $revenueLastMonth) * 100, 1);
        } else {
            $revenueGrowth = $revenueThisMonth > 0 ? 100.0 : 0.0;
        }

        // 5. Enrich today's appointments with patient history frequency
        $patientIds = $todayAppointments->pluck('patient_id')->unique()->filter();
        $patientHistoryCounts = $patientIds->isNotEmpty()
            ? Appointment::where('clinic_id', $clinicId)
                ->whereIn('patient_id', $patientIds)
                ->select('patient_id', DB::raw('count(*) as count'))
                ->groupBy('patient_id')
                ->pluck('count', 'patient_id')
            : collect();

        $enrichedTodayAppointments = $todayAppointments->map(function ($appt) use ($patientHistoryCounts) {
            $count = $patientHistoryCounts[$appt->patient_id] ?? 1;
            $appt->patient_type = $count > 1 ? 'Returning' : 'New Patient';
            $appt->duration = ($appt->service && $appt->service->duration_minutes) ? $appt->service->duration_minutes . 'min' : '30min';
            return $appt;
        });

        // 6. Clinic Alerts
        $alerts = [];
        if ($pendingCount > 0) {
            $alerts[] = [
                'id' => 'alert-pending',
                'type' => 'warning',
                'message' => "{$pendingCount} appointment request" . ($pendingCount > 1 ? 's' : '') . " awaiting clinic staff confirmation.",
                'time' => 'Action required',
                'tab' => 'schedule'
            ];
        }

        if ($noShowsToday > 0) {
            $alerts[] = [
                'id' => 'alert-noshow',
                'type' => 'info',
                'message' => "{$noShowsToday} patient" . ($noShowsToday > 1 ? 's' : '') . " cancelled or no-show today.",
                'time' => 'Today',
                'tab' => 'schedule'
            ];
        }

        $upcomingNext = $todayAppointments->filter(fn($a) => in_array(strtolower($a->status), ['approved', 'serving', 'in_progress', 'pending']))->first();
        if ($upcomingNext) {
            $formattedTime = Carbon::parse($upcomingNext->appointment_time)->format('g:i A');
            $patientName = $upcomingNext->patient?->full_name ?? 'Walk-in Patient';
            $serviceName = $upcomingNext->service?->service_name ?? 'Consultation';
            $alerts[] = [
                'id' => 'alert-upcoming',
                'type' => 'notice',
                'message' => "Next in queue: {$patientName} ({$serviceName}) at {$formattedTime}.",
                'time' => 'Upcoming',
                'tab' => 'schedule'
            ];
        }

        if (empty($alerts)) {
            $alerts[] = [
                'id' => 'alert-all-clear',
                'type' => 'success',
                'message' => 'All schedules and patient queues are up to date.',
                'time' => 'Just now',
                'tab' => 'schedule'
            ];
        }

        $canViewRevenue = !Gate::has('view-revenue') || Gate::allows('view-revenue');

        // 7. Appointment Sources Breakdown for this month
        $messengerCount = 0;
        $emailCount = 0;
        foreach ($thisMonthAppointments as $appt) {
            $fbId = $appt->patient?->fb_messenger_id ?? '';
            if ($fbId !== '' && !str_starts_with($fbId, 'walkin_') && !str_starts_with($fbId, 'web_')) {
                $messengerCount++;
            } elseif (!empty($appt->patient?->email)) {
                $emailCount++;
            }
        }
        $sourceTotal = $totalAppointmentsThisMonth > 0 ? $totalAppointmentsThisMonth : 1;
        $appointmentSources = [
            ['label' => 'Messenger', 'percentage' => $totalAppointmentsThisMonth > 0 ? (int) round(($messengerCount / $sourceTotal) * 100) : 0],
            ['label' => 'Email', 'percentage' => $totalAppointmentsThisMonth > 0 ? (int) round(($emailCount / $sourceTotal) * 100) : 0],
        ];

        // 8. Weekly Completed Treatments (Mon-Sat of current week)
        $weekStart = $now->copy()->startOfWeek(Carbon::MONDAY);
        $weekEnd = $weekStart->copy()->addDays(5); // Saturday
        $weeklyCompletedRows = Appointment::where('clinic_id', $clinicId)
            ->whereBetween('appointment_date', [$weekStart->toDateString(), $weekEnd->toDateString()])
            ->whereRaw('LOWER(status) = ?', ['completed'])
            ->get(['appointment_date']);

        $weeklyCountByDate = [];
        foreach ($weeklyCompletedRows as $row) {
            $dateKey = $row->appointment_date instanceof Carbon
                ? $row->appointment_date->toDateString()
                : substr((string) $row->appointment_date, 0, 10);
            $weeklyCountByDate[$dateKey] = ($weeklyCountByDate[$dateKey] ?? 0) + 1;
        }

        $weeklyTreatments = [];
        $dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        for ($i = 0; $i < 6; $i++) {
            $dayDate = $weekStart->copy()->addDays($i)->toDateString();
            $weeklyTreatments[] = [
                'day' => $dayLabels[$i],
                'date' => $dayDate,
                'count' => $weeklyCountByDate[$dayDate] ?? 0,
            ];
        }

        return response()->json([
            'stats' => [
                // Backward-compatible fields
                'totalPatients' => $totalPatients,
                'pendingAppointments' => $pendingCount,
                'activeQueue' => $activeQueue,
                'completedToday' => $completedToday,

                // Dynamic Metric Cards
                'revenueThisMonth' => $canViewRevenue ? $revenueThisMonth : null,
                'revenueLastMonth' => $canViewRevenue ? $revenueLastMonth : null,
                'revenueGrowth' => $canViewRevenue ? $revenueGrowth : null,
                'newPatientsThisMonth' => $newPatientsThisMonth,
                'newPatientsLastMonth' => $newPatientsLastMonth,
                'newPatientsGrowth' => $newPatientsGrowth,
                'cancellationRateThisMonth' => $cancellationRateThisMonth,
                'cancelledThisMonth' => $cancelledThisMonth,
                'totalAppointmentsThisMonth' => $totalAppointmentsThisMonth,
                'noShowsToday' => $noShowsToday,
                'noShowsRateToday' => $noShowsRateToday,
                'totalAppointmentsToday' => $totalAppointmentsToday,
                'remainingToday' => $remainingToday,
            ],
            'clinic' => [
                'id' => $clinic?->id ?? $clinicId,
                'name' => $clinic?->clinic_name ?? 'Dental Clinic',
                'email' => $clinic?->email,
                'currency' => 'PHP',
                'plan' => $clinic?->subscription?->plan?->plan_name ?? 'Professional',
            ],
            'alerts' => $alerts,
            'todayAppointments' => $enrichedTodayAppointments,
            'appointmentSources' => $appointmentSources,
            'weeklyTreatments' => $weeklyTreatments,
        ]);
    }

    /**
     * Get all appointments (for schedule calendar & history list)
     */
    public function getAppointments(Request $request)
    {
        $clinicId = $request->user()->clinic_id;

        $query = Appointment::where('clinic_id', $clinicId)
            ->with(['patient', 'service'])
            ->orderBy('appointment_date', 'desc')
            ->orderBy('appointment_time', 'asc');

        if ($request->filled('per_page')) {
            $perPage = max(1, min(200, (int) $request->query('per_page', 50)));
            return response()->json($query->paginate($perPage));
        }

        return response()->json($query->limit(500)->get());
    }

    /**
     * Update appointment status (Approve, Cancel, Complete, Serve)
     */
    public function updateAppointmentStatus(Request $request, int $id)
    {
        $clinicId = $request->user()->clinic_id;

        $request->validate([
            'status' => 'required|in:Pending,Approved,Waiting,Serving,Completed,Cancelled,No Show',
            'cancellation_reason' => 'nullable|string|max:500',
            'move_to_end_of_queue' => 'nullable|boolean'
        ]);

        $appointment = Appointment::where('clinic_id', $clinicId)->with(['patient', 'service'])->findOrFail($id);
        $status = $request->status;

        if ($request->boolean('move_to_end_of_queue') || $status === 'Approved') {
            if ($request->boolean('move_to_end_of_queue') || empty($appointment->queue_number)) {
                $maxQueue = Appointment::where('clinic_id', $appointment->clinic_id)
                    ->whereDate('appointment_date', $appointment->appointment_date)
                    ->max('queue_number') ?? 0;
                $appointment->queue_number = $maxQueue + 1;
            }
            if ($request->boolean('move_to_end_of_queue')) {
                $status = 'Approved';
                $appointment->staff_notes = trim(($appointment->staff_notes ? $appointment->staff_notes . "\n" : '') . 'Late arrival - moved to end of queue');
            }
            if ($request->user()) {
                $appointment->approved_by = $request->user()->id;
            }
            $appointment->approved_at = now();
        }

        if ($request->has('cancellation_reason') && $status === 'Cancelled') {
            $appointment->cancellation_reason = $request->cancellation_reason;
        }

        $appointment->status = $status;
        $appointment->save();

        // Free the linked calendar slot when an appointment is cancelled or marked no-show
        if (in_array($status, ['Cancelled', 'No Show'], true)) {
            CalendarSlot::where('clinic_id', $clinicId)
                ->where('appointment_id', $appointment->id)
                ->update([
                    'status' => 'available',
                    'appointment_id' => null,
                ]);
        }

        // Multi-channel notifications
        if (in_array($status, ['Approved', 'Cancelled', 'Completed', 'No Show'], true)) {
            try {
                $patient = $appointment->patient;
                $clinic = Clinic::with('fbPageIntegration')->find($appointment->clinic_id);
                if ($patient && $clinic) {
                    $eventType = match ($status) {
                        'Approved' => 'appointment_approved',
                        'Cancelled', 'No Show' => 'appointment_cancelled',
                        'Completed' => 'appointment_completed',
                        default => 'appointment_approved',
                    };
                    $workflowService = resolve(\App\Services\WorkflowAutomationService::class);
                    $workflowService->triggerWorkflow($clinic, $patient, $appointment, $eventType);
                }
            } catch (\Exception $e) {
                Log::error('Failed to send status update workflow notification: ' . $e->getMessage());
            }
        }

        return response()->json([
            'message' => 'Appointment status updated to ' . $status,
            'appointment' => $appointment->load(['patient', 'service'])
        ]);
    }

    /**
     * Manually book / Walk-in appointment from dashboard
     */
    public function createAppointment(Request $request)
    {
        $clinicId = $request->user()->clinic_id;

        $request->validate([
            'patient_name' => 'required|string|max:255',
            'phone' => 'required|string|max:50',
            'service_id' => ['required', Rule::exists('dental_services', 'id')->where('clinic_id', $clinicId)],
            'date' => 'required|date_format:Y-m-d',
            'time' => ['required', 'string', 'regex:/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/'],
            'medical_notes' => 'nullable|string|max:2000'
        ]);

        $clinic = Clinic::with('subscription.plan')->find($clinicId);
        $plan = $clinic?->subscription?->plan;

        // Check subscription plan limit on appointments
        if ($plan && $plan->appointment_limit) {
            $monthCount = Appointment::where('clinic_id', $clinicId)
                ->whereMonth('appointment_date', Carbon::parse($request->date)->month)
                ->whereYear('appointment_date', Carbon::parse($request->date)->year)
                ->count();
            if ($monthCount >= $plan->appointment_limit) {
                return response()->json([
                    'message' => 'Monthly appointment limit reached for your subscription plan (' . $plan->appointment_limit . ' max). Please upgrade to schedule more appointments.'
                ], 403);
            }
        }

        $result = DB::transaction(function () use ($clinicId, $request) {
            // Concurrency lock: If there is a slot for this date & time, ensure it is available
            $formattedTime = Carbon::parse($request->time)->format('H:i:s');
            $slot = CalendarSlot::where('clinic_id', $clinicId)
                ->whereDate('slot_date', $request->date)
                ->where('slot_time', $formattedTime)
                ->lockForUpdate()
                ->first();

            if ($slot && $slot->status !== 'available') {
                return ['conflict' => true];
            }

            // Find or create patient
            $patient = Patient::firstOrCreate(
                ['clinic_id' => $clinicId, 'contact_number' => $request->phone],
                [
                    'fb_messenger_id' => 'walkin_' . Str::random(12),
                    'full_name' => $request->patient_name,
                    'medical_history' => $request->medical_notes ?? '',
                ]
            );

            $maxQueue = Appointment::where('clinic_id', $clinicId)
                ->whereDate('appointment_date', $request->date)
                ->lockForUpdate()
                ->max('queue_number') ?? 0;

            $appt = Appointment::create([
                'clinic_id' => $clinicId,
                'patient_id' => $patient->id,
                'dental_service_id' => $request->service_id,
                'appointment_date' => $request->date,
                'appointment_time' => $request->time,
                'status' => 'Approved',
                'queue_number' => $maxQueue + 1,
                'reason_for_visit' => 'Staff / Walk-In Scheduled',
            ]);

            if ($slot) {
                $slot->update([
                    'status' => 'booked',
                    'appointment_id' => $appt->id,
                ]);
            }

            AuditLogger::log(
                $clinicId,
                'staff_created_appointment',
                'Appointment',
                $appt->id,
                ['patient_name' => $patient->full_name, 'date' => $request->date, 'time' => $request->time],
                $request
            );

            return ['appointment' => $appt];
        });

        if (!empty($result['conflict'])) {
            return response()->json([
                'message' => 'The selected time slot is already booked or unavailable. Please choose another time slot.',
            ], 409);
        }

        $appointment = $result['appointment'];

        return response()->json([
            'message' => 'Appointment booked successfully.',
            'appointment' => $appointment->load(['patient', 'service'])
        ]);
    }

    /**
     * Get Reports & Analytics data with dynamic time range
     */
    public function getAnalytics(Request $request)
    {
        if (Gate::has('view-analytics') && !Gate::allows('view-analytics')) {
            return response()->json([
                'message' => 'Unauthorized: Your role does not have access to reports and analytics.'
            ], 403);
        }

        $validated = $request->validate([
            'range' => 'nullable|string|in:30days,3months,6months,year,all,custom',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date|after_or_equal:start_date',
        ]);

        $clinicId = $request->user()->clinic_id;
        $range = $validated['range'] ?? '6months';
        $customStart = $validated['start_date'] ?? null;
        $customEnd = $validated['end_date'] ?? null;

        $now = Carbon::now();
        $endDate = $now->copy()->endOfDay();

        if ($customStart && $customEnd) {
            $startDate = Carbon::parse($customStart)->startOfDay();
            $endDate = Carbon::parse($customEnd)->endOfDay();
            $monthsCount = max(1, min(12, (int) ceil($startDate->diffInMonths($endDate)) + 1));
            $range = 'custom';
        } else {
            switch ($range) {
                case '30days':
                    $startDate = $now->copy()->subDays(30)->startOfDay();
                    $monthsCount = 2;
                    break;
                case '3months':
                    $startDate = $now->copy()->subMonths(2)->startOfMonth();
                    $monthsCount = 3;
                    break;
                case 'year':
                    $startDate = $now->copy()->startOfYear();
                    $monthsCount = max(1, $now->month);
                    break;
                case 'all':
                    $startDate = Carbon::createFromTimestamp(0);
                    $monthsCount = 6;
                    break;
                case '6months':
                default:
                    $startDate = $now->copy()->subMonths(5)->startOfMonth();
                    $monthsCount = 6;
                    break;
            }
        }

        $query = Appointment::where('clinic_id', $clinicId);
        if ($range !== 'all') {
            $query->whereBetween('appointment_date', [$startDate->toDateString(), $endDate->toDateString()]);
        }
        $appointments = $query->with('service')->get();

        $totalAppointments = $appointments->count();
        $completedAppointments = $appointments->filter(fn($a) => in_array(strtolower($a->status), ['completed', 'approved', 'serving']))->count();
        $completionRate = $totalAppointments > 0 ? round(($completedAppointments / $totalAppointments) * 100, 1) : 0.0;

        $noShowAppointments = $appointments->filter(fn($a) => in_array(strtolower($a->status), ['cancelled', 'no_show', 'missed', 'rejected']))->count();
        $noShowRate = $totalAppointments > 0 ? round(($noShowAppointments / $totalAppointments) * 100, 1) : 0.0;

        $totalRevenue = $appointments->filter(fn($a) => in_array(strtolower($a->status), ['completed', 'approved', 'serving']))
            ->sum(fn($a) => $a->service ? (float)$a->service->price : 0);

        // Calculate Timeline Trends (Weekly for 30days, Monthly otherwise)
        $monthlyTrends = [];
        if ($range === '30days') {
            for ($w = 3; $w >= 0; $w--) {
                $wEnd = $now->copy()->subDays($w * 7)->endOfDay();
                $wStart = $wEnd->copy()->subDays(6)->startOfDay();
                $label = $wStart->format('M j');

                $wAppts = $appointments->filter(function ($a) use ($wStart, $wEnd) {
                    if (!$a->appointment_date) return false;
                    $d = Carbon::parse($a->appointment_date);
                    return $d->betweenIncluded($wStart, $wEnd);
                });

                $appCount = $wAppts->count();
                $noShows = $wAppts->filter(fn($a) => in_array(strtolower($a->status), ['cancelled', 'no_show', 'missed', 'rejected']))->count();
                $wRev = $wAppts->filter(fn($a) => in_array(strtolower($a->status), ['completed', 'approved', 'serving']))
                    ->sum(fn($a) => $a->service ? (float)$a->service->price : 0);

                $monthlyTrends[] = [
                    'month' => $label,
                    'appointments' => $appCount,
                    'noShows' => $noShows,
                    'revenue' => $wRev,
                ];
            }
        } else {
            $anchorEnd = $range === 'custom' ? $endDate->copy() : $now->copy();
            $buckets = max(2, $monthsCount);
            for ($i = $buckets - 1; $i >= 0; $i--) {
                $m = $anchorEnd->copy()->subMonths($i);
                $monthKey = $m->format('Y-m');
                $monthLabel = $m->format('M');

                $mAppts = $appointments->filter(function ($a) use ($monthKey) {
                    return Str::startsWith((string) $a->appointment_date, $monthKey);
                });

                $appCount = $mAppts->count();
                $noShows = $mAppts->filter(fn($a) => in_array(strtolower($a->status), ['cancelled', 'no_show', 'missed', 'rejected']))->count();
                $mRev = $mAppts->filter(fn($a) => in_array(strtolower($a->status), ['completed', 'approved', 'serving']))
                    ->sum(fn($a) => $a->service ? (float)$a->service->price : 0);

                $monthlyTrends[] = [
                    'month' => $monthLabel,
                    'appointments' => $appCount,
                    'noShows' => $noShows,
                    'revenue' => $mRev,
                ];
            }
        }

        // Calculate Revenue Growth between last two trend buckets
        $revenueGrowth = 0.0;
        $trendCount = count($monthlyTrends);
        if ($trendCount >= 2) {
            $currRev = (float) $monthlyTrends[$trendCount - 1]['revenue'];
            $prevRev = (float) $monthlyTrends[$trendCount - 2]['revenue'];
            if ($prevRev > 0) {
                $revenueGrowth = round((($currRev - $prevRev) / $prevRev) * 100, 1);
            } elseif ($currRev > 0) {
                $revenueGrowth = 100.0;
            }
        }

        // Service Distribution (sorted descending by count)
        $serviceCounts = [];
        foreach ($appointments as $a) {
            $name = $a->service ? $a->service->service_name : 'General Dental';
            $serviceCounts[$name] = ($serviceCounts[$name] ?? 0) + 1;
        }
        arsort($serviceCounts);

        $serviceDistribution = [];
        $colors = ['#0E3F39', '#2A7D74', '#4DB8AC', '#1E2939', '#3D5A80', '#6B9AB8'];
        $cIdx = 0;
        foreach ($serviceCounts as $name => $count) {
            $pct = $totalAppointments > 0 ? round(($count / $totalAppointments) * 100, 1) : 0;
            $serviceDistribution[] = [
                'name' => $name,
                'count' => $count,
                'percentage' => $pct,
                'color' => $colors[$cIdx % count($colors)],
            ];
            $cIdx++;
        }

        // Peak Hours Distribution (8AM to 5PM)
        $hoursConfig = ['8AM', '9AM', '10AM', '11AM', '12PM', '1PM', '2PM', '3PM', '4PM', '5PM'];
        $peakHours = [];
        $maxHourCount = 0;
        $peakHourLabel = null;
        foreach ($hoursConfig as $h) {
            $count = $appointments->filter(function ($a) use ($h) {
                if (!$a->appointment_time) return false;
                $hourInt = (int) explode(':', $a->appointment_time)[0];
                $hInt = (int) filter_var($h, FILTER_SANITIZE_NUMBER_INT);
                if (str_contains($h, 'PM') && $hInt !== 12) $hInt += 12;
                return $hourInt === $hInt;
            })->count();

            if ($count > $maxHourCount) {
                $maxHourCount = $count;
                $peakHourLabel = $h;
            }

            $peakHours[] = [
                'hour' => $h,
                'count' => $count,
            ];
        }

        // Peak Days Distribution (Mon - Sun)
        $daysConfig = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        $peakDays = [];
        $maxDayCount = 0;
        $busiestDay = 'No visits recorded yet';
        $busiestDayShort = null;
        foreach ($daysConfig as $d) {
            $count = $appointments->filter(function ($a) use ($d) {
                if (!$a->appointment_date) return false;
                return Carbon::parse($a->appointment_date)->format('D') === $d;
            })->count();
            if ($count > $maxDayCount) {
                $maxDayCount = $count;
                $busiestDay = Carbon::parse('next ' . $d)->format('l');
                $busiestDayShort = $d;
            }
            $peakDays[] = [
                'day' => $d,
                'count' => $count,
            ];
        }

        // Patient Segmentation (New vs Returning & VIP)
        $allPatients = Patient::where('clinic_id', $clinicId)->withCount('appointments')->get();
        $totalPts = $allPatients->count();
        $returningPts = $allPatients->filter(fn($p) => $p->appointments_count > 1)->count();
        $newPts = $allPatients->filter(fn($p) => $p->appointments_count <= 1)->count();
        $vipPts = $allPatients->filter(fn($p) => $p->appointments_count >= 5)->count();

        $patientSegmentation = [
            'newPatients' => $newPts,
            'newPercentage' => $totalPts > 0 ? round(($newPts / $totalPts) * 100) : 0,
            'returningPatients' => $returningPts,
            'returningPercentage' => $totalPts > 0 ? round(($returningPts / $totalPts) * 100) : 0,
            'vipPatients' => $vipPts,
        ];

        return response()->json([
            'range' => $range,
            'metrics' => [
                'totalAppointments' => $totalAppointments,
                'completedAppointments' => $completedAppointments,
                'completionRate' => $completionRate,
                'noShowAppointments' => $noShowAppointments,
                'noShowRate' => $noShowRate,
                'totalRevenue' => $totalRevenue,
                'revenueGrowth' => $revenueGrowth,
            ],
            'monthlyTrends' => $monthlyTrends,
            'serviceDistribution' => $serviceDistribution,
            'peakHours' => $peakHours,
            'peakHourLabel' => $peakHourLabel,
            'peakDays' => $peakDays,
            'busiestDay' => $busiestDay,
            'busiestDayShort' => $busiestDayShort,
            'patientSegmentation' => $patientSegmentation,
        ]);
    }
}
