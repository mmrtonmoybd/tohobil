<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

/**
 * Production recorded the Planning and Wealth migrations as run while
 * `transactions` never got their columns, so every transaction push failed
 * with "Unknown column 'exchange_rate'". Adds whatever is still missing.
 */
class RepairTransactionColumns extends Migration
{
    private const COLUMNS = [
        'exchange_rate'     => 'DECIMAL(16,6) NULL AFTER fee',
        'recurring_rule_id' => 'CHAR(36) NULL AFTER parent_id',
        'goal_id'           => 'CHAR(36) NULL AFTER recurring_rule_id',
        'asset_id'          => 'CHAR(36) NULL AFTER goal_id',
    ];

    public function up()
    {
        foreach (self::COLUMNS as $column => $definition) {
            $exists = $this->db->query('SHOW COLUMNS FROM transactions LIKE ?', [$column])->getRowArray();
            if (!$exists) {
                $this->db->query("ALTER TABLE transactions ADD COLUMN {$column} {$definition}");
            }
        }
    }

    public function down()
    {
        // The earlier migrations own these columns.
    }
}
