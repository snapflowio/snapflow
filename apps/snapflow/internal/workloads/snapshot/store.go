// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package snapshot

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/snapflow/libs/api-client-go/apivalidation"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	pullBackoffMinimum = 10 * time.Second
	pullBackoffMaximum = 5 * time.Minute
	pullBackoffFactor  = 2
	pullBackoffJitter  = 0.2

	collectionHighThresholdPercent = 85
	collectionLowThresholdPercent  = 80
	collectionGracePeriod          = 5 * time.Minute
	collectionInterval             = time.Minute
)

type Runtime interface {
	Inventory(context.Context) ([]microvm.Observation, error)
	PrepareTemplate(context.Context, string, *apiclient.TemplatePreparation) (string, error)
	RetainTemplates([]string)
	PullImage(context.Context, string, *apiclient.Registry) error
	ImageInfo(context.Context, string) (sandboxruntime.ImageInfo, error)
	RemoveImage(context.Context, string) error
}

type RecordStore interface {
	LoadSnapshotRecords(context.Context) ([]state.SnapshotRecord, error)
	SaveSnapshotRecord(context.Context, state.SnapshotRecord) error
	DeleteSnapshotRecord(context.Context, string) error
}

type DiskUsage func(context.Context) (float64, error)

type Store struct {
	log           *slog.Logger
	runtime       Runtime
	records       RecordStore
	client        *control.Client
	diskUsage     DiskUsage
	reportedLimit int
	started       chan struct{}
	wake          chan struct{}
	report        chan struct{}
	background    chan struct{}
	tasks         sync.WaitGroup

	mu       sync.Mutex
	runCtx   context.Context
	desired  map[string]*apiclient.DesiredSnapshot
	revision int64
	applied  bool
	pressure bool
	entries  map[string]*entry
	demands  map[string]int
	busy     map[string]*task
}

func defaultPullBackoff() reconnect.Backoff {
	return reconnect.Backoff{
		Minimum: pullBackoffMinimum, Maximum: pullBackoffMaximum,
		Factor: pullBackoffFactor, Jitter: pullBackoffJitter,
	}
}

func NewStore(runtime Runtime, records RecordStore, client *control.Client, diskUsage DiskUsage) (*Store, error) {
	reportedLimit, err := apivalidation.MaximumItems(inventorySchema, inventorySnapshotsProperty)
	if err != nil {
		return nil, err
	}
	return &Store{
		log: slog.Default().With(slog.String("component", "snapshot_store")), runtime: runtime,
		records: records, client: client, diskUsage: diskUsage, reportedLimit: reportedLimit,
		started: make(chan struct{}), wake: make(chan struct{}, 1),
		report: make(chan struct{}, 1), background: make(chan struct{}, 1),
		desired: make(map[string]*apiclient.DesiredSnapshot), entries: make(map[string]*entry),
		demands: make(map[string]int), busy: make(map[string]*task),
	}, nil
}

func (store *Store) Run(ctx context.Context) error {
	if err := store.load(ctx); err != nil {
		if ctx.Err() != nil {
			return nil
		}
		return err
	}
	store.mu.Lock()
	store.runCtx = ctx
	store.mu.Unlock()
	close(store.started)
	defer store.tasks.Wait()

	collection := time.NewTicker(collectionInterval)
	defer collection.Stop()
	reporting := time.NewTicker(control.ReportInterval)
	defer reporting.Stop()
	retry := time.NewTimer(collectionInterval)
	defer retry.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-store.wake:
		case <-retry.C:
		case <-collection.C:
			store.collectLogged(ctx)
		case <-reporting.C:
			store.reportLogged(ctx)
			continue
		case <-store.report:
			store.reportLogged(ctx)
			continue
		}
		retry.Reset(store.converge(ctx))
	}
}

func (store *Store) load(ctx context.Context) error {
	records, err := store.records.LoadSnapshotRecords(ctx)
	if err != nil {
		return err
	}
	for _, record := range records {
		if _, err := store.runtime.ImageInfo(ctx, record.Ref); err != nil {
			if ctxErr := ctx.Err(); ctxErr != nil {
				return ctxErr
			}
			if !imageGone(err) {
				store.log.ErrorContext(ctx, "Could not inspect a recorded snapshot; keeping it until the next collection", "ref", record.Ref, "error", err)
				store.entries[record.Ref] = presentEntry(record)
				continue
			}
			if deleteErr := store.records.DeleteSnapshotRecord(ctx, record.Ref); deleteErr != nil {
				return deleteErr
			}
			store.log.InfoContext(ctx, "Forgot a recorded snapshot whose image is gone", "ref", record.Ref, "error", err)
			continue
		}
		store.entries[record.Ref] = presentEntry(record)
	}
	return nil
}

func (store *Store) awaitStart(ctx context.Context) error {
	select {
	case <-store.started:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (store *Store) signal() {
	select {
	case store.wake <- struct{}{}:
	default:
	}
}

func (store *Store) requestReport() {
	select {
	case store.report <- struct{}{}:
	default:
	}
}
