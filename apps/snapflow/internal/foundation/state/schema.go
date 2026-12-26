// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package state

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

const baselineSchemaVersion = 1

type schemaMigration struct {
	statements         []string
	breaksOlderReaders bool
}

func schemaMigrations() []schemaMigration {
	return []schemaMigration{
		{statements: []string{
			`CREATE TABLE machine_self_settlement (
				singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
				transaction_binary BLOB NOT NULL CHECK (length(transaction_binary) > 0),
				updated_at INTEGER NOT NULL
			) STRICT`,
		}},
		{statements: []string{
			`CREATE TABLE machine_settlement_channel_next (
				payment_channel_id TEXT PRIMARY KEY CHECK (length(payment_channel_id) = 36),
				escrow_chain_id INTEGER NOT NULL CHECK (escrow_chain_id > 0),
				escrow_contract TEXT NOT NULL CHECK (length(escrow_contract) = 42),
				channel TEXT NOT NULL,
				accepted_at INTEGER,
				unlisted_at INTEGER,
				updated_at INTEGER NOT NULL
			) STRICT`,
			`INSERT INTO machine_settlement_channel_next (
				payment_channel_id, escrow_chain_id, escrow_contract, channel, accepted_at, updated_at
			)
			SELECT channel.payment_channel_id, json_extract(escrow.domain, '$.chainId'),
				json_extract(escrow.domain, '$.verifyingContract'), channel.channel, channel.accepted_at, channel.updated_at
			FROM machine_settlement_channel AS channel
			JOIN machine_settlement_escrow AS escrow ON escrow.singleton_id = 1`,
			`DROP TABLE machine_settlement_channel`,
			`ALTER TABLE machine_settlement_channel_next RENAME TO machine_settlement_channel`,
		}, breaksOlderReaders: true},
		{statements: []string{
			`ALTER TABLE machine_usage_reading
				ADD COLUMN periodic INTEGER NOT NULL DEFAULT 0 CHECK (periodic IN (0, 1))`,
		}},
		{statements: []string{
			`ALTER TABLE machine_sandbox_convergence RENAME TO machine_workload_convergence`,
			`ALTER TABLE machine_workload_convergence RENAME COLUMN sandbox_id TO workload_id`,
			`ALTER TABLE machine_usage_reading RENAME COLUMN sandbox_id TO workload_id`,
			`ALTER TABLE machine_payment_hold RENAME COLUMN sandbox_id TO workload_id`,
			`ALTER TABLE machine_traffic_counter RENAME COLUMN sandbox_id TO workload_id`,
		}, breaksOlderReaders: true},
		{statements: []string{
			`ALTER TABLE machine_snapshot DROP COLUMN unwanted_since`,
		}, breaksOlderReaders: true},
		{statements: []string{
			`DROP TABLE machine_self_settlement`,
			`DROP TABLE machine_settlement_channel`,
			`DROP TABLE machine_settlement_escrow`,
			`DROP TABLE machine_escrow_domain`,
			`DELETE FROM machine_payment_hold`,
			`CREATE TABLE machine_settlement_document (
				singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
				document TEXT NOT NULL,
				received_at INTEGER NOT NULL
			) STRICT`,
			`CREATE TABLE machine_payouts_domain (
				singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
				pinned_chain_id INTEGER NOT NULL CHECK (pinned_chain_id > 0),
				pinned_contract TEXT NOT NULL CHECK (length(pinned_contract) = 42),
				offered_chain_id INTEGER CHECK (offered_chain_id > 0),
				offered_contract TEXT CHECK (length(offered_contract) = 42),
				updated_at INTEGER NOT NULL,
				CHECK ((offered_chain_id IS NULL) = (offered_contract IS NULL))
			) STRICT`,
		}, breaksOlderReaders: true},
		{statements: []string{
			`DROP TABLE machine_usage_chain_head`,
		}, breaksOlderReaders: true},
	}
}

func minimumReaderVersion() int {
	minimum := baselineSchemaVersion
	for index, migration := range schemaMigrations() {
		if migration.breaksOlderReaders {
			minimum = baselineSchemaVersion + index + 1
		}
	}
	return minimum
}

func latestSchemaVersion() int {
	return baselineSchemaVersion + len(schemaMigrations())
}

func schemaStatements() []string {
	return append(workloadSchemaStatements(), billingSchemaStatements()...)
}

func workloadSchemaStatements() []string {
	return []string{
		`CREATE TABLE machine_identity (
			singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
			api_url TEXT NOT NULL CHECK (length(trim(api_url)) > 0),
			machine_id TEXT NOT NULL CHECK (length(trim(machine_id)) > 0),
			organization_id TEXT NOT NULL CHECK (length(trim(organization_id)) > 0),
			identity_key_id TEXT NOT NULL CHECK (length(trim(identity_key_id)) > 0),
			host_address TEXT NOT NULL CHECK (length(host_address) = 42),
			key_backend TEXT NOT NULL CHECK (length(trim(key_backend)) > 0),
			key_reference TEXT NOT NULL CHECK (length(trim(key_reference)) > 0),
			updated_at TEXT NOT NULL
		) STRICT`,
		`CREATE TABLE machine_sandbox_convergence (
			sandbox_id TEXT PRIMARY KEY CHECK (length(sandbox_id) = 36),
			assignment_generation INTEGER NOT NULL CHECK (assignment_generation > 0),
			materialized INTEGER NOT NULL CHECK (materialized IN (0, 1)),
			observed_spec_generation INTEGER NOT NULL CHECK (observed_spec_generation >= 0),
			spec_digest TEXT NOT NULL,
			failure_reason TEXT NOT NULL,
			daemon_version TEXT NOT NULL,
			result TEXT,
			payment_held INTEGER NOT NULL CHECK (payment_held IN (0, 1)),
			updated_at TEXT NOT NULL
		) STRICT`,
		`CREATE TABLE machine_job_result (
			result_id INTEGER PRIMARY KEY AUTOINCREMENT,
			job_id TEXT NOT NULL UNIQUE CHECK (length(trim(job_id)) > 0),
			attempt INTEGER NOT NULL CHECK (attempt > 0),
			lease_token TEXT NOT NULL CHECK (length(lease_token) > 0),
			status_update TEXT NOT NULL
		) STRICT`,
		`CREATE TABLE machine_usage_reading (
			reading_id INTEGER PRIMARY KEY AUTOINCREMENT,
			sandbox_id TEXT NOT NULL CHECK (length(trim(sandbox_id)) > 0),
			assignment_generation INTEGER NOT NULL CHECK (assignment_generation > 0),
			sample TEXT NOT NULL
		) STRICT`,
		`CREATE TABLE machine_dead_letter (
			dead_letter_id INTEGER PRIMARY KEY AUTOINCREMENT,
			queue TEXT NOT NULL CHECK (queue IN ('job_result', 'usage_reading')),
			item_id TEXT NOT NULL CHECK (length(trim(item_id)) > 0),
			payload TEXT NOT NULL,
			reason TEXT NOT NULL,
			quarantined_at TEXT NOT NULL
		) STRICT`,
		`CREATE TABLE machine_snapshot (
			ref TEXT PRIMARY KEY CHECK (length(trim(ref)) > 0),
			digest TEXT NOT NULL,
			size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
			template TEXT,
			unwanted_since TEXT,
			updated_at TEXT NOT NULL
		) STRICT`,
		`CREATE TABLE machine_usage_chain_head (
			placement_id TEXT NOT NULL CHECK (length(trim(placement_id)) > 0),
			generation_id TEXT NOT NULL CHECK (length(trim(generation_id)) > 0),
			payload_digest TEXT NOT NULL CHECK (length(payload_digest) = 64),
			updated_at INTEGER NOT NULL,
			PRIMARY KEY (placement_id, generation_id)
		) STRICT`,
	}
}

func billingSchemaStatements() []string {
	return []string{
		`CREATE TABLE machine_settlement_escrow (
			singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
			domain TEXT NOT NULL,
			windows TEXT NOT NULL,
			hold_window_ms INTEGER NOT NULL CHECK (hold_window_ms > 0),
			payout_minimum TEXT NOT NULL CHECK (length(trim(payout_minimum)) > 0),
			updated_at INTEGER NOT NULL
		) STRICT`,
		`CREATE TABLE machine_settlement_channel (
			payment_channel_id TEXT PRIMARY KEY CHECK (length(payment_channel_id) = 36),
			channel TEXT NOT NULL,
			accepted_at INTEGER, updated_at INTEGER NOT NULL
		) STRICT`,
		`CREATE TABLE machine_payment_hold (
			sandbox_id TEXT PRIMARY KEY CHECK (length(trim(sandbox_id)) > 0),
			held_at INTEGER NOT NULL,
			reason TEXT NOT NULL CHECK (length(trim(reason)) > 0), detail TEXT NOT NULL
		) STRICT`,
		`CREATE TABLE machine_traffic_counter (
			sandbox_id TEXT PRIMARY KEY CHECK (length(trim(sandbox_id)) > 0),
			generation_id TEXT NOT NULL,
			bytes INTEGER NOT NULL CHECK (bytes >= 0),
			updated_at INTEGER NOT NULL
		) STRICT`,
		`CREATE TABLE machine_traffic_month (
			singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
			month TEXT NOT NULL CHECK (length(month) = 7),
			bytes INTEGER NOT NULL CHECK (bytes >= 0),
			observed_at INTEGER NOT NULL
		) STRICT`,
		`CREATE TABLE machine_payout_address (
			singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
			pinned TEXT NOT NULL CHECK (length(pinned) = 42),
			offered TEXT CHECK (length(offered) = 42),
			proposed TEXT CHECK (length(proposed) = 42),
			updated_at INTEGER NOT NULL
		) STRICT`,
		`CREATE TABLE machine_escrow_domain (
			singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
			pinned_chain_id INTEGER NOT NULL CHECK (pinned_chain_id > 0),
			pinned_contract TEXT NOT NULL CHECK (length(pinned_contract) = 42),
			offered_chain_id INTEGER CHECK (offered_chain_id > 0),
			offered_contract TEXT CHECK (length(offered_contract) = 42),
			updated_at INTEGER NOT NULL,
			CHECK ((offered_chain_id IS NULL) = (offered_contract IS NULL))
		) STRICT`,
	}
}

type schemaVersions struct {
	version       int
	minimumReader int
}

func inspectSchema(ctx context.Context, connection *sql.DB) (schemaVersions, error) {
	var versions schemaVersions
	if err := connection.QueryRowContext(ctx, "PRAGMA user_version").Scan(&versions.version); err != nil {
		return schemaVersions{}, fmt.Errorf("inspect Snapflow database schema version: %w", err)
	}
	if err := connection.QueryRowContext(ctx, "PRAGMA application_id").Scan(&versions.minimumReader); err != nil {
		return schemaVersions{}, fmt.Errorf("inspect Snapflow database minimum reader version: %w", err)
	}
	return versions, nil
}

func (versions schemaVersions) newerButReadable(latest int) bool {
	return versions.version > latest && versions.minimumReader > 0 && versions.minimumReader <= latest
}

func (versions schemaVersions) unsupported(latest int) error {
	if versions.version > latest {
		return fmt.Errorf("the Snapflow database schema version %d was written by a newer Snapflow release that this release "+
			"(schema %d) cannot read; install that newer release again instead of resetting the machine state, "+
			"which holds the machine keys", versions.version, latest)
	}
	return fmt.Errorf("the Snapflow database schema version %d is not supported (want %d through %d); reset the machine state",
		versions.version, baselineSchemaVersion, latest)
}

func RequireReadableSchema(ctx context.Context, stateDirectory string) error {
	err := inspectState(ctx, stateDirectory, func(database *Database) error {
		versions, err := inspectSchema(ctx, database.sql)
		if err != nil {
			return err
		}
		latest := latestSchemaVersion()
		if versions.version <= latest || versions.newerButReadable(latest) {
			return nil
		}
		return versions.unsupported(latest)
	})
	if errors.Is(err, ErrNotRegistered) {
		return nil
	}
	return err
}

func initializeSchema(ctx context.Context, connection *sql.DB) error {
	versions, err := inspectSchema(ctx, connection)
	if err != nil {
		return err
	}
	latest := latestSchemaVersion()
	version := versions.version
	var statements []string
	switch {
	case version == latest, versions.newerButReadable(latest):
		return nil
	case version == 0:
		statements = schemaStatements()
		version = baselineSchemaVersion
	case version < baselineSchemaVersion || version > latest:
		return versions.unsupported(latest)
	}
	for _, migration := range schemaMigrations()[version-baselineSchemaVersion:] {
		statements = append(statements, migration.statements...)
	}
	return inTransaction(ctx, connection, "Snapflow database schema", func(transaction *sql.Tx) error {
		for _, statement := range statements {
			if _, err := transaction.ExecContext(ctx, statement); err != nil {
				return fmt.Errorf("apply Snapflow database schema: %w", err)
			}
		}
		if _, err := transaction.ExecContext(ctx, fmt.Sprintf("PRAGMA user_version = %d", latest)); err != nil {
			return fmt.Errorf("record Snapflow database schema version: %w", err)
		}
		if _, err := transaction.ExecContext(ctx, fmt.Sprintf("PRAGMA application_id = %d", minimumReaderVersion())); err != nil {
			return fmt.Errorf("record Snapflow database minimum reader version: %w", err)
		}
		return nil
	})
}
