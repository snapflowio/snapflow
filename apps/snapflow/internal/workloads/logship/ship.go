// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
package logship

import (
	"context"
	"errors"
	"fmt"
	"sync"

	"github.com/google/uuid"
	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	uploadBatchChunks    = 64
	chunkNotUploadedCode = "log_chunk_not_uploaded"
	operationTargets     = "create log chunk targets"
	operationIndex       = "index log chunks"
)

func (s *Shipper) ship(ctx context.Context) error {
	for {
		changed := s.spool.changed.wait()
		if err := s.shipPending(ctx); err != nil && ctx.Err() == nil {
			s.log.WarnContext(ctx, "Could not ship spooled logs", "error", err)
			if !reconnect.Wait(ctx, uploadRetryDelay) {
				return nil
			}
			continue
		}
		select {
		case <-ctx.Done():
			return nil
		case <-changed:
		}
	}
}

func (s *Shipper) shipPending(ctx context.Context) error {
	var failures []error
	failed := make(map[string]struct{})
	for _, batch := range batchesBySource(s.spool.pending()) {
		source := batch[0].Source
		if _, skip := failed[source.key()]; skip {
			continue
		}
		err := s.shipBatch(ctx, batch)
		if err == nil {
			continue
		}
		failed[source.key()] = struct{}{}
		failures = append(failures, fmt.Errorf("ship logs of %s: %w", source.key(), err))
		s.waiters.fail(source, err)
		if ctx.Err() != nil || unanswered(err) {
			break
		}
	}
	return errors.Join(failures...)
}

func unanswered(err error) bool {
	failure, found := errors.AsType[*apierror.Error](err)
	return found && failure.StatusCode == 0
}

func batchesBySource(metas []chunkMeta) [][]chunkMeta {
	var batches [][]chunkMeta
	open := make(map[string]int)
	for _, meta := range metas {
		key := meta.Source.key()
		index, found := open[key]
		if !found || len(batches[index]) >= uploadBatchChunks {
			index = len(batches)
			open[key] = index
			batches = append(batches, nil)
		}
		batches[index] = append(batches[index], meta)
	}
	return batches
}

func (s *Shipper) shipBatch(ctx context.Context, metas []chunkMeta) error {
	ranges, err := chunkRanges(metas)
	if err != nil {
		return err
	}
	response, err := s.client.CreateMachineLogChunkTargetsWithResponse(ctx, apiclient.LogChunkTargetsRequest{Chunks: chunkUploads(metas, ranges)})
	targets, err := apierror.Decode(operationTargets, response, err, (*apiclient.CreateMachineLogChunkTargetsResult).GetJSON200)
	if err != nil {
		return s.rejectBatch(ctx, metas, err)
	}
	if len(targets.Targets) != len(metas) {
		return fmt.Errorf("%s returned %d targets for %d chunks", operationTargets, len(targets.Targets), len(metas))
	}
	for index, target := range targets.Targets {
		body, err := s.spool.body(metas[index])
		if err != nil {
			return err
		}
		if err := s.uploads.Put(ctx, target.UploadUrl, target.ContentType, body); err != nil {
			return err
		}
	}
	indexed, err := s.client.IndexMachineLogChunksWithResponse(ctx, apiclient.LogChunkIndexRequest{Chunks: chunkIndexes(metas, ranges)})
	if err := apierror.CheckResponse(operationIndex, indexed, err); err != nil {
		return s.rejectBatch(ctx, metas, err)
	}
	return s.spool.remove(metas)
}

func (s *Shipper) rejectBatch(ctx context.Context, metas []chunkMeta, err error) error {
	if !control.IsRefusal(err) || apierror.HasCode(err, chunkNotUploadedCode) {
		return err
	}
	s.log.WarnContext(ctx, "Dropping spooled logs the control plane refused", "source", metas[0].Source.key(), "error", err)
	return s.spool.remove(metas)
}

func chunkRanges(metas []chunkMeta) ([]apiclient.LogChunkRange, error) {
	ranges := make([]apiclient.LogChunkRange, len(metas))
	for index, meta := range metas {
		sourceID, err := uuid.Parse(meta.Source.ID)
		if err != nil {
			return nil, fmt.Errorf("spooled log source %q is not a UUID: %w", meta.Source.ID, err)
		}
		ranges[index] = apiclient.LogChunkRange{
			SourceKind: meta.Source.Kind, SourceId: sourceID, Container: meta.Container, Stream: meta.Stream,
			SeqFrom: meta.SeqFrom, SeqTo: meta.SeqTo, AssignmentGeneration: assignmentGeneration(meta.Source),
		}
	}
	return ranges, nil
}

func assignmentGeneration(source Source) *int {
	if source.AssignmentGeneration == 0 {
		return nil
	}
	return &source.AssignmentGeneration
}

func chunkUploads(metas []chunkMeta, ranges []apiclient.LogChunkRange) []apiclient.LogChunkUpload {
	uploads := make([]apiclient.LogChunkUpload, len(metas))
	for index, meta := range metas {
		uploads[index] = apiclient.LogChunkUpload{Range: ranges[index], Bytes: meta.Bytes}
	}
	return uploads
}

func chunkIndexes(metas []chunkMeta, ranges []apiclient.LogChunkRange) []apiclient.LogChunkIndex {
	indexes := make([]apiclient.LogChunkIndex, len(metas))
	for index, meta := range metas {
		indexes[index] = apiclient.LogChunkIndex{Range: ranges[index], FirstAt: meta.FirstAt, LastAt: meta.LastAt, Bytes: meta.Bytes}
	}
	return indexes
}

type shipWaiters struct {
	mu       sync.Mutex
	bySource map[string]chan error
}

func newShipWaiters() *shipWaiters {
	return &shipWaiters{bySource: make(map[string]chan error)}
}

func (w *shipWaiters) open(source Source) (failed <-chan error, done func()) {
	waiter := make(chan error, 1)
	w.mu.Lock()
	defer w.mu.Unlock()
	w.bySource[source.key()] = waiter
	return waiter, func() {
		w.mu.Lock()
		defer w.mu.Unlock()
		delete(w.bySource, source.key())
	}
}

func (w *shipWaiters) fail(source Source, err error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	select {
	case w.bySource[source.key()] <- err:
	default:
	}
}
