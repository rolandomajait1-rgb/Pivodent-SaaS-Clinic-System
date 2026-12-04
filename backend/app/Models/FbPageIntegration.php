<?php

namespace App\Models;

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Crypt;

use App\Traits\BelongsToClinic;

class FbPageIntegration extends Model
{
    use HasFactory, BelongsToClinic;

    protected $fillable = [
        'clinic_id',
        'fb_page_id',
        'fb_page_name',
        'page_access_token',
        'webhook_verify_token',
        'is_active',
        'connected_at',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'connected_at' => 'datetime',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

    protected $hidden = [
        'page_access_token',
        'webhook_verify_token',
    ];

    /**
     * Encrypt page_access_token at rest while transparently reading legacy plaintext values.
     */
    protected function pageAccessToken(): Attribute
    {
        return Attribute::make(
            get: function (?string $value): ?string {
                if ($value === null || $value === '') {
                    return $value;
                }
                try {
                    return Crypt::decryptString($value);
                } catch (DecryptException) {
                    return $value;
                }
            },
            set: function (?string $value): ?string {
                if ($value === null || $value === '') {
                    return $value;
                }
                return Crypt::encryptString($value);
            }
        );
    }

    /**
     * Get the clinic that owns the integration.
     */
    public function clinic(): BelongsTo
    {
        return $this->belongsTo(Clinic::class);
    }

    /**
     * Check if integration is active
     */
    public function isActive(): bool
    {
        return $this->is_active;
    }
}
