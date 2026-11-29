<?php

namespace App\Services\Sms;

/**
 * Development driver. Writes the message to the CodeIgniter log instead of
 * sending it. Every code it issues is 123456, so it never runs in production.
 */
final class LogSmsGateway implements SmsGateway
{
    public const FIXED_CODE = '123456';

    public function send(string $phone, string $body): bool
    {
        log_message('info', 'SMS to {phone}: {body}', ['phone' => $phone, 'body' => $body]);

        return true;
    }
}
