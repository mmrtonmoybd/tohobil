<?php

namespace App\Controllers\Web;

use App\Controllers\BaseController;

/**
 * Privacy policy and terms as public web pages. An admin can replace either
 * page from Content; otherwise the bundled copy from docs/ is served.
 */
class Legal extends BaseController
{
    public function privacy()
    {
        return $this->page('legal_privacy_html', 'privacy.html');
    }

    public function terms()
    {
        return $this->page('legal_terms_html', 'terms.html');
    }

    private function page(string $configKey, string $file)
    {
        $row = db_connect()->table('app_config')->select('config_value')->where('config_key', $configKey)->get()->getRowArray();
        $html = trim((string)($row['config_value'] ?? ''));
        if ($html === '') {
            $html = (string)file_get_contents(APPPATH . 'Views/web/legal/' . $file);
        }

        return $this->response
            ->setHeader('Content-Type', 'text/html; charset=UTF-8')
            ->setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:")
            ->setBody($html);
    }
}
