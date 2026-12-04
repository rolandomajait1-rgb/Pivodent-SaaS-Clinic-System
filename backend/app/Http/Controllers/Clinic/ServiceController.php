<?php

namespace App\Http\Controllers\Clinic;

use App\Http\Controllers\Controller;
use App\Models\DentalService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class ServiceController extends Controller
{
    /**
     * Get all active services for the clinic
     */
    public function getServices(Request $request)
    {
        $clinicId = $request->user()->clinic_id;

        $query = DentalService::where('clinic_id', $clinicId)
            ->orderBy('sort_order');

        if (!$request->boolean('include_inactive')) {
            $query->where('is_active', true);
        }

        $services = $query->get();

        return response()->json($services);
    }

    /**
     * Add new treatment service
     */
    public function addService(Request $request)
    {
        if (Gate::has('manage-clinic-settings') && !Gate::allows('manage-clinic-settings')) {
            return response()->json(['message' => 'Unauthorized: Only clinic owners and administrators can manage services.'], 403);
        }

        $clinicId = $request->user()->clinic_id;

        $request->validate([
            'service_name' => 'required|string|max:255',
            'price' => 'required|numeric|min:0|max:9999999',
            'category' => 'nullable|string|max:255',
            'duration_minutes' => 'required|integer|min:5|max:480',
        ]);

        $maxSort = DentalService::where('clinic_id', $clinicId)->max('sort_order') ?? 0;

        $service = DentalService::create([
            'clinic_id' => $clinicId,
            'service_name' => $request->service_name,
            'price' => $request->price,
            'duration_minutes' => $request->duration_minutes ?? 45,
            'category' => $request->category ?? 'General Dentistry',
            'is_active' => true,
            'sort_order' => $maxSort + 1,
        ]);

        return response()->json([
            'message' => 'Service added successfully.',
            'service' => $service
        ]);
    }

    /**
     * Update treatment service details
     */
    public function updateService(Request $request, int $id)
    {
        if (Gate::has('manage-clinic-settings') && !Gate::allows('manage-clinic-settings')) {
            return response()->json(['message' => 'Unauthorized: Only clinic owners and administrators can manage services.'], 403);
        }

        $clinicId = $request->user()->clinic_id;

        $request->validate([
            'service_name' => 'required|string|max:255',
            'price' => 'required|numeric|min:0|max:9999999',
            'category' => 'nullable|string|max:255',
            'duration_minutes' => 'required|integer|min:5|max:480',
            'is_active' => 'nullable|boolean',
        ]);

        $service = DentalService::where('clinic_id', $clinicId)->findOrFail($id);
        $updatePayload = [
            'service_name' => $request->service_name,
            'price' => $request->price,
        ];

        if ($request->has('category')) {
            $updatePayload['category'] = $request->category ?: 'General Dentistry';
        }
        if ($request->has('duration_minutes') && $request->duration_minutes !== null) {
            $updatePayload['duration_minutes'] = $request->duration_minutes;
        }
        if ($request->has('is_active')) {
            $updatePayload['is_active'] = $request->boolean('is_active');
        }

        $service->update($updatePayload);

        return response()->json([
            'message' => 'Service updated successfully.',
            'service' => $service
        ]);
    }

    /**
     * Delete / deactivate treatment service
     */
    public function deleteService(Request $request, int $id)
    {
        if (Gate::has('manage-clinic-settings') && !Gate::allows('manage-clinic-settings')) {
            return response()->json(['message' => 'Unauthorized: Only clinic owners and administrators can manage services.'], 403);
        }

        $clinicId = $request->user()->clinic_id;

        $service = DentalService::where('clinic_id', $clinicId)->findOrFail($id);
        $service->is_active = false;
        $service->save();

        return response()->json([
            'message' => 'Service deleted successfully.'
        ]);
    }
}
