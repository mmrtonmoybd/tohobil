<?php

namespace App\Services\Sms;

/** A way to deliver one text message. Real gateways implement this later. */
interface SmsGateway
{
    public function send(string $phone, string $body): bool;
}
