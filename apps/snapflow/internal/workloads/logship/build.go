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
	"sync"
	"time"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	buildContainer     = "build"
	buildFlushInterval = 10 * time.Second
)

type buildLog struct {
	shipper *Shipper
	pipe    *pipeline
	stop    context.CancelFunc
	mu      sync.Mutex
	nextSeq int64
	closed  bool
}

func (s *Shipper) Record(ctx context.Context, jobID string, release func(), work func(io.Writer) error) error {
	logs := s.openBuild(ctx, jobID)
	workErr := work(logs)
	closeErr := logs.close()
	release()
	if err := errors.Join(closeErr, s.awaitShipped(ctx, logs.pipe.source)); err != nil && ctx.Err() == nil {
		s.log.WarnContext(ctx, "Could not ship the job log before the job ended", "job_id", jobID, "error", err)
	}
	return workErr
}

func (s *Shipper) openBuild(ctx context.Context, jobID string) *buildLog {
	source := Source{Kind: apiclient.MachineLogSourceKindBuild, ID: jobID}
	pipe := newPipeline(s.log, source, s.spool, s.live.open(jobID), buildFlushInterval)
	flushCtx, stop := context.WithCancel(context.WithoutCancel(ctx))
	go pipe.flushPeriodically(flushCtx)
	return &buildLog{shipper: s, pipe: pipe, stop: stop, nextSeq: clockSequenceBase(time.Now())}
}

func (b *buildLog) Write(data []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.closed || len(data) == 0 {
		return len(data), nil
	}
	record := Record{
		Seq: b.nextSeq, Container: buildContainer, Stream: apiclient.LogStreamStdout, Time: time.Now().UTC(), Data: data,
	}
	b.nextSeq++
	if err := b.pipe.add(record, nil); err != nil {
		b.shipper.log.Warn("Could not spool the job log", "source", b.pipe.source.key(), "error", err)
	}
	return len(data), nil
}

func (b *buildLog) close() error {
	b.mu.Lock()
	b.closed = true
	b.mu.Unlock()
	b.stop()
	defer b.shipper.live.release(b.pipe.source.ID, b.pipe.live)
	if err := b.pipe.flush(); err != nil {
		return fmt.Errorf("spool the job log: %w", err)
	}
	return nil
}

func (s *Shipper) awaitShipped(ctx context.Context, source Source) error {
	failed, done := s.waiters.open(source)
	defer done()
	for {
		changed := s.spool.changed.wait()
		if !s.spool.hasPending(source) {
			return nil
		}
		select {
		case <-ctx.Done():
			return fmt.Errorf("wait for the job log to ship: %w", ctx.Err())
		case err := <-failed:
			return err
		case <-changed:
		}
	}
}
