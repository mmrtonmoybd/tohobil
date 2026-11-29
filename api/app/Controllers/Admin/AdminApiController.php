<?php

namespace App\Controllers\Admin;

use App\Controllers\BaseController;
use App\Services\AdminService;

class AdminApiController extends BaseController
{
    protected ?AdminService $adminService = null;

    protected function service(): AdminService
    {
        if ($this->adminService === null) {
            $this->adminService = new AdminService();
        }
        return $this->adminService;
    }

    protected function admin(): ?array
    {
        return $this->request->admin ?? null;
    }

    protected function ok($data = [], int $status = 200)
    {
        return $this->response->setStatusCode($status)->setJSON($data);
    }

    protected function fail(string $code, string $message, int $status = 400)
    {
        return $this->response->setStatusCode($status)->setJSON([
            'error' => [
                'code'    => $code,
                'message' => $message,
            ],
        ]);
    }

    protected function input(): array
    {
        return $this->request->getJSON(true) ?: ($this->request->getPost() ?: []);
    }

    protected function audit(string $event, string $target, ?array $details = null): void
    {
        $admin = $this->admin();
        $this->service()->audit(
            $admin ? (int)$admin['id'] : null,
            $event,
            $target,
            $details,
            $this->request->getIPAddress()
        );
    }

    /** Column and direction from ?sort=&dir=, limited to the given columns. */
    protected function sortFrom(array $allowed, string $default, string $defaultDir = 'DESC'): array
    {
        $column = (string)$this->request->getGet('sort');
        $dir = strtoupper((string)$this->request->getGet('dir')) === 'ASC' ? 'ASC' : 'DESC';
        if (!in_array($column, $allowed, true)) {
            return [$default, $defaultDir];
        }

        return [$column, $dir];
    }

    /** True when the request asks for ?export=csv. */
    protected function wantsCsv(): bool
    {
        return $this->request->getGet('export') === 'csv';
    }

    /**
     * Streams rows as CSV. Needs the export.data permission. Cells starting
     * with = + - @ are prefixed so spreadsheets do not run them as formulas.
     */
    protected function csv(string $name, array $rows, array $columns)
    {
        if (!$this->service()->hasPermission($this->admin(), 'export.data')) {
            return $this->fail('FORBIDDEN', 'Export permission is required', 403);
        }
        $out = fopen('php://temp', 'r+');
        fwrite($out, "\xEF\xBB\xBF");
        fputcsv($out, $columns, ',', '"', '');
        foreach ($rows as $row) {
            fputcsv($out, array_map(static function ($column) use ($row) {
                $value = (string)($row[$column] ?? '');
                return preg_match('/^[=+\-@\t\r]/', $value) ? "'" . $value : $value;
            }, $columns), ',', '"', '');
        }
        rewind($out);
        $body = stream_get_contents($out);
        fclose($out);
        $this->audit('data_exported', $name, ['rows' => count($rows)]);

        return $this->response
            ->setHeader('Content-Type', 'text/csv; charset=UTF-8')
            ->setHeader('Content-Disposition', 'attachment; filename="' . $name . '_' . date('Ymd_His') . '.csv"')
            ->setBody($body);
    }
}
