<?php

namespace App\Http\Controllers\Clinic;

use App\Http\Controllers\Controller;
use App\Models\{Patient, Prescription};
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class PrescriptionController extends Controller
{
    /**
     * Create a new patient prescription (Handed F2F at Clinic)
     */
    public function createPrescription(Request $request, int $patientId)
    {
        $clinicId = $request->user()->clinic_id;

        $patient = Patient::where('clinic_id', $clinicId)->findOrFail($patientId);

        // RBAC gate check: only dentists/doctors can issue prescriptions
        if (Gate::has('manage-prescriptions') && !Gate::allows('manage-prescriptions')) {
            return response()->json([
                'message' => 'Unauthorized: Only licensed dentists/doctors can generate prescriptions.'
            ], 403);
        }

        $request->validate([
            'prescription_date' => 'required|date',
            'doctor_name' => 'required|string|max:255',
            'prc_license_number' => 'nullable|string|max:100',
            'items' => 'required|array|min:1|max:50',
            'items.*.name' => 'required|string|max:255',
            'items.*.dosage' => 'nullable|string|max:255',
            'items.*.frequency' => 'nullable|string|max:255',
            'items.*.quantity' => [
                'nullable',
                function ($attribute, $value, $fail) {
                    if ((!is_string($value) && !is_int($value) && !is_float($value)) || strlen((string) $value) > 100) {
                        $fail("The {$attribute} must be a string or number up to 100 characters.");
                    }
                },
            ],
            'instructions' => 'nullable|string|max:1000',
        ]);

        $prescription = Prescription::create([
            'clinic_id' => $clinicId,
            'patient_id' => $patient->id,
            'prescription_date' => $request->prescription_date,
            'doctor_name' => $request->doctor_name,
            'prc_license_number' => $request->prc_license_number,
            'items' => $request->items,
            'instructions' => $request->instructions,
        ]);

        AuditLogger::log(
            $clinicId,
            'create_prescription',
            'Prescription',
            $prescription->id,
            ['patient_id' => $patient->id, 'doctor_name' => $prescription->doctor_name],
            $request
        );

        return response()->json([
            'success' => true,
            'message' => 'F2F Prescription created and recorded successfully.',
            'prescription' => $prescription
        ]);
    }
}
