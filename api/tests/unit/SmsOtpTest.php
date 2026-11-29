<?php

namespace Tests\Unit;

use App\Controllers\Api\V1\Auth;
use App\Controllers\Api\V1\Profile;
use App\Services\SmsOtp;
use CodeIgniter\Config\Services;
use CodeIgniter\HTTP\IncomingRequest;
use CodeIgniter\HTTP\Response;
use CodeIgniter\HTTP\URI;
use CodeIgniter\HTTP\UserAgent;
use CodeIgniter\Test\CIUnitTestCase;
use Config\App;

final class SmsOtpTest extends CIUnitTestCase
{
    private function cleanDb(): void
    {
        $db = db_connect();
        $db->query('SET FOREIGN_KEY_CHECKS = 0');
        foreach (['audit_log', 'otp_codes', 'sms_log', 'auth_tokens', 'devices', 'users'] as $tbl) {
            $db->table($tbl)->truncate();
        }
        $db->query('SET FOREIGN_KEY_CHECKS = 1');
        $db->table('app_config')->whereIn('config_key', ['sms_enabled', 'sms_driver'])->delete();
        Services::throttler()->remove('otp_phone_' . hash('sha256', '+8801711111111'));
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDb();
    }

    protected function tearDown(): void
    {
        $this->cleanDb();
        parent::tearDown();
    }

    private function call(string $class, string $method, array $body = [], ?array $user = null): Response
    {
        $config = new App();
        $request = new IncomingRequest($config, new URI('http://localhost:8000/api/v1/test'), null, new UserAgent());
        $request->setMethod('POST');
        $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
        $request->setBody(json_encode($body));
        $request->setHeader('Content-Type', 'application/json');
        if ($user) {
            $request->authUser = $user;
        }
        $response = new Response($config);
        $controller = new $class();
        $controller->initController($request, $response, Services::logger());

        return $controller->{$method}();
    }

    private function createUser(string $phone): array
    {
        $db = db_connect();
        $db->table('users')->insert([
            'phone' => $phone,
            'name' => 'Rahim',
            'password_hash' => password_hash('oldpassword123', PASSWORD_DEFAULT),
            'created_at' => date('Y-m-d H:i:s'),
            'updated_at' => date('Y-m-d H:i:s'),
        ]);
        $user = $db->table('users')->where('id', $db->insertID())->get()->getRowArray();
        $user['token_id'] = 0;

        return $user;
    }

    private function enableSms(): void
    {
        db_connect()->table('app_config')->replace(['config_key' => 'sms_enabled', 'config_value' => 'true']);
    }

    public function testEverythingIsOffByDefault(): void
    {
        $this->createUser('+8801711111111');
        $this->assertFalse(SmsOtp::enabled());
        $response = $this->call(Auth::class, 'otpSend', ['phone' => '+8801711111111', 'purpose' => 'reset']);
        $this->assertSame(503, $response->getStatusCode());
        $this->assertSame('SMS_NOT_CONFIGURED', json_decode($response->getBody(), true)['error']['code']);
    }

    public function testPasswordResetWithLogDriver(): void
    {
        $this->enableSms();
        $user = $this->createUser('+8801711111111');

        $sent = $this->call(Auth::class, 'otpSend', ['phone' => '01711111111', 'purpose' => 'reset']);
        $this->assertSame(200, $sent->getStatusCode());
        $this->assertSame(1, db_connect()->table('sms_log')->countAllResults());

        $wrong = $this->call(Auth::class, 'passwordReset', ['phone' => '+8801711111111', 'code' => '000000', 'password' => 'newpassword123']);
        $this->assertSame(422, $wrong->getStatusCode());

        $ok = $this->call(Auth::class, 'passwordReset', ['phone' => '+8801711111111', 'code' => '123456', 'password' => 'newpassword123']);
        $this->assertSame(200, $ok->getStatusCode());
        $row = db_connect()->table('users')->where('id', $user['id'])->get()->getRowArray();
        $this->assertTrue(password_verify('newpassword123', $row['password_hash']));

        $reused = $this->call(Auth::class, 'passwordReset', ['phone' => '+8801711111111', 'code' => '123456', 'password' => 'another12345']);
        $this->assertSame(422, $reused->getStatusCode());
    }

    public function testUnknownPhoneGetsTheSameAnswer(): void
    {
        $this->enableSms();
        $response = $this->call(Auth::class, 'otpSend', ['phone' => '+8801799999999', 'purpose' => 'reset']);
        $this->assertSame(200, $response->getStatusCode());
        $this->assertSame(0, db_connect()->table('sms_log')->countAllResults());
    }

    public function testFiveWrongGuessesLockTheCode(): void
    {
        $this->enableSms();
        $otp = new SmsOtp(db_connect());
        $this->assertTrue($otp->send('+8801711111111', 'reset'));
        for ($i = 0; $i < 5; $i++) {
            $this->assertFalse($otp->verify('+8801711111111', 'reset', '999999'));
        }
        $this->assertFalse($otp->verify('+8801711111111', 'reset', '123456'));
    }

    public function testPhoneChangeMovesTheAccount(): void
    {
        $this->enableSms();
        $user = $this->createUser('+8801711111111');

        $step1 = $this->call(Profile::class, 'phoneChange', ['new_phone' => '01722222222', 'password' => 'oldpassword123'], $user);
        $this->assertSame(200, $step1->getStatusCode());
        $step2 = $this->call(Profile::class, 'phoneChange', ['new_phone' => '01722222222', 'code' => '123456'], $user);
        $this->assertSame(200, $step2->getStatusCode());
        $row = db_connect()->table('users')->where('id', $user['id'])->get()->getRowArray();
        $this->assertSame('+8801722222222', $row['phone']);
        $this->assertNotNull($row['phone_verified_at']);
    }
}
