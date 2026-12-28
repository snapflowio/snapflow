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
	"io"
	"sync/atomic"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const workloadFlushInterval = time.Minute

type tailer struct {
	source Source
	cancel context.CancelFunc
	ending atomic.Bool
	done   chan struct{}
}

func (t *tailer) finished() bool {
	select {
	case <-t.done:
		return true
	default:
		return false
	}
}

func (s *Shipper) superviseWorkloads(ctx context.Context) error {
	ticker := time.NewTicker(inventoryInterval)
	defer ticker.Stop()
	defer s.stopTailers()
	for {
		changed := s.runtime.StatusChanged()
		if err := s.reconcileTailers(ctx); err != nil && ctx.Err() == nil {
			s.log.WarnContext(ctx, "Could not reconcile workload log tails", "error", err)
		}
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		case <-changed:
		}
	}
}

func (s *Shipper) reconcileTailers(ctx context.Context) error {
	observations, err := s.runtime.Inventory(ctx)
	if err != nil {
		return fmt.Errorf("list workloads to tail: %w", err)
	}
	running := make(map[string]Source, len(observations))
	for _, observation := range observations {
		if s.shipsLogsOf(observation) {
			running[observation.ID] = Source{
				Kind: apiclient.MachineLogSourceKindWorkload, ID: observation.ID,
				AssignmentGeneration: observation.Identity.AssignmentGeneration,
			}
		}
	}
	s.tailerMu.Lock()
	defer s.tailerMu.Unlock()
	replacing := make(map[string]*tailer)
	for id, current := range s.tailers {
		source, found := running[id]
		replaced := found && source != current.source
		current.ending.Store(!found)
		if replaced || current.finished() {
			current.cancel()
			delete(s.tailers, id)
			replacing[id] = current
			go s.retire(ctx, current)
		}
	}
	for id, source := range running {
		if _, found := s.tailers[id]; !found {
			s.tailers[id] = s.startTailer(ctx, source, replacing[id])
		}
	}
	return nil
}

func (s *Shipper) shipsLogsOf(observation microvm.Observation) bool {
	return observation.ControlPlaneManaged && tailable(observation.Info.State) && !s.local.Local(observation.ID)
}

func tailable(state microvm.State) bool {
	return state == microvm.StateStarted || state == microvm.StatePaused
}

func (s *Shipper) startTailer(ctx context.Context, source Source, previous *tailer) *tailer {
	tailCtx, cancel := context.WithCancel(ctx)
	started := &tailer{source: source, cancel: cancel, done: make(chan struct{})}
	go func() {
		defer close(started.done)
		if previous != nil {
			<-previous.done
		}
		s.tail(tailCtx, started)
	}()
	return started
}

func (s *Shipper) retire(ctx context.Context, retired *tailer) {
	<-retired.done
	s.tailerMu.Lock()
	defer s.tailerMu.Unlock()
	if _, replaced := s.tailers[retired.source.ID]; replaced || ctx.Err() != nil {
		return
	}
	if err := s.spool.forgetCursor(retired.source); err != nil {
		s.log.WarnContext(ctx, "Could not forget the log cursor of a stopped workload", "source", retired.source.key(), "error", err)
	}
}

func (s *Shipper) stopTailers() {
	s.tailerMu.Lock()
	stopping := make([]*tailer, 0, len(s.tailers))
	for id, current := range s.tailers {
		current.cancel()
		stopping = append(stopping, current)
		delete(s.tailers, id)
	}
	s.tailerMu.Unlock()
	for _, current := range stopping {
		<-current.done
	}
}

func (s *Shipper) tail(ctx context.Context, current *tailer) {
	source := current.source
	live := s.live.open(source.ID)
	defer s.live.release(source.ID, live)
	cursor, err := s.spool.cursor(source)
	if err != nil {
		s.log.WarnContext(ctx, "Could not restore the log cursor; resuming from the clock", "source", source.key(), "error", err)
	}
	if cursor.NextSeq == 0 {
		cursor.NextSeq = clockSequenceBase(time.Now())
	}
	pipe := newPipeline(s.log, source, s.spool, live, workloadFlushInterval)
	flushCtx, stopFlushing := context.WithCancel(ctx)
	go pipe.flushPeriodically(flushCtx)
	defer func() {
		stopFlushing()
		if err := pipe.flush(); err != nil {
			s.log.WarnContext(ctx, "Could not spool the last workload logs", "source", source.key(), "error", err)
		}
	}()
	for {
		if err := s.follow(ctx, pipe, &cursor); err != nil && ctx.Err() == nil {
			s.log.DebugContext(ctx, "Workload log stream ended", "source", source.key(), "error", err)
		}
		if current.ending.Load() || !reconnect.Wait(ctx, tailRestartDelay) {
			return
		}
	}
}

func (s *Shipper) follow(ctx context.Context, pipe *pipeline, cursor *Cursor) error {
	stream, err := s.runtime.Logs(ctx, pipe.source.ID, cursor.Guest)
	if err != nil {
		return fmt.Errorf("open workload log stream: %w", err)
	}
	defer s.closeStream(ctx, stream)
	for {
		record, err := stream.Next()
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("read workload log stream: %w", err)
		}
		next := Cursor{Guest: stream.Cursor(), NextSeq: cursor.NextSeq + 1}
		if err := pipe.add(Record{
			Seq: cursor.NextSeq, Container: record.Container, Stream: apiclient.LogStream(record.Stream),
			Time: plausibleTime(record.Time), Data: record.Data,
		}, &next); err != nil {
			s.log.WarnContext(ctx, "Could not spool workload logs", "source", pipe.source.key(), "error", err)
		}
		*cursor = next
	}
}

func plausibleTime(reported time.Time) time.Time {
	now := time.Now()
	if reported.After(now) || reported.Before(time.Unix(0, 0)) {
		return now.UTC()
	}
	return reported.UTC()
}

func (s *Shipper) closeStream(ctx context.Context, stream microvm.LogStream) {
	if err := stream.Close(); err != nil && ctx.Err() == nil {
		s.log.DebugContext(ctx, "Could not close a workload log stream", "error", err)
	}
}
