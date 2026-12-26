// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
package logship

import (
	"bytes"
	"cmp"
	"compress/gzip"
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"slices"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"golang.org/x/time/rate"
)

const (
	maximumChunkBytes   = 1 << 20
	recordOverheadBytes = 128
)

type streamKey struct {
	container string
	stream    apiclient.LogStream
}

type pipeline struct {
	mu      sync.Mutex
	log     *slog.Logger
	source  Source
	spool   *spool
	live    *tailBuffer
	pending map[streamKey][]chunkRecord
	partial map[streamKey][]byte
	bytes   int
	cursor  *Cursor
	failing bool
	limit   *rate.Limiter
	lost    losses
	every   time.Duration
}

func newPipeline(log *slog.Logger, source Source, spooled *spool, live *tailBuffer, every time.Duration) *pipeline {
	return &pipeline{
		log: log, source: source, spool: spooled, live: live,
		pending: make(map[streamKey][]chunkRecord), partial: make(map[streamKey][]byte),
		limit: newVolumeLimit(), lost: make(losses), every: every,
	}
}

func (p *pipeline) add(record Record, cursor *Cursor) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.cursor = cursor
	key := streamKey{container: record.Container, stream: record.Stream}
	record.Data, p.partial[key] = splitPartialCharacter(slices.Concat(p.partial[key], record.Data))
	if len(record.Data) == 0 {
		return nil
	}
	p.live.append(record)
	admitted := chunkRecord{Seq: record.Seq, Time: record.Time, Data: string(record.Data)}
	if !admits(p.limit, record) {
		p.lost.add(key, tooFast, admitted)
		return nil
	}
	p.pending[key] = append(p.pending[key], admitted)
	p.bytes += recordBytes(len(record.Data))
	if p.bytes < maximumChunkBytes {
		return nil
	}
	if p.failing {
		p.dropOldestLocked()
		return nil
	}
	return p.flushLocked()
}

func (p *pipeline) flush() error {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.flushLocked()
}

func (p *pipeline) flushLocked() error {
	if len(p.pending) == 0 && len(p.lost) == 0 {
		return nil
	}
	if err := p.spoolLocked(); err != nil {
		p.failing = true
		p.dropOldestLocked()
		return err
	}
	p.failing = false
	clear(p.pending)
	clear(p.lost)
	p.bytes = 0
	return nil
}

func (p *pipeline) spoolLocked() error {
	noticed := p.lost.insertNotices(p.pending)
	chunks := make([]spooledChunk, 0, len(noticed))
	for key, records := range noticed {
		body, err := compressRecords(records)
		if err != nil {
			return err
		}
		chunks = append(chunks, spooledChunk{body: body, meta: chunkMeta{
			Source: p.source, Container: key.container, Stream: key.stream,
			SeqFrom: records[0].Seq, SeqTo: records[len(records)-1].Seq,
			FirstAt: slices.MinFunc(records, compareRecordTimes).Time, LastAt: slices.MaxFunc(records, compareRecordTimes).Time,
			Bytes: len(body), DataBytes: dataBytes(records), Cursor: p.cursor,
		}})
	}
	return p.spool.commit(chunks, p.source, p.cursor)
}

func (p *pipeline) dropOldestLocked() {
	for p.bytes > maximumChunkBytes {
		var oldest streamKey
		var dropped *chunkRecord
		for key, records := range p.pending {
			if dropped == nil || records[0].Seq < dropped.Seq {
				oldest, dropped = key, &records[0]
			}
		}
		if dropped == nil {
			return
		}
		p.bytes -= recordBytes(len(dropped.Data))
		p.lost.add(oldest, bufferFull, *dropped)
		*dropped = chunkRecord{}
		if p.pending[oldest] = p.pending[oldest][1:]; len(p.pending[oldest]) == 0 {
			delete(p.pending, oldest)
		}
	}
}

func (p *pipeline) flushPeriodically(ctx context.Context) {
	ticker := time.NewTicker(p.every)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if err := p.flush(); err != nil {
				p.log.WarnContext(ctx, "Could not spool log chunk", "source", p.source.key(), "error", err)
			}
		}
	}
}

func compressRecords(records []chunkRecord) ([]byte, error) {
	var buffer bytes.Buffer
	writer := gzip.NewWriter(&buffer)
	encoder := json.NewEncoder(writer)
	for _, record := range records {
		if err := encoder.Encode(record); err != nil {
			return nil, fmt.Errorf("encode log record: %w", err)
		}
	}
	if err := writer.Close(); err != nil {
		return nil, fmt.Errorf("compress log chunk: %w", err)
	}
	return buffer.Bytes(), nil
}

func dataBytes(records []chunkRecord) int64 {
	var total int64
	for _, record := range records {
		total += int64(len(record.Data))
	}
	return total
}

func recordBytes(dataBytes int) int {
	return dataBytes + recordOverheadBytes
}

func compareRecordTimes(left, right chunkRecord) int {
	return left.Time.Compare(right.Time)
}

func compareRecordSequences(left, right chunkRecord) int {
	return cmp.Compare(left.Seq, right.Seq)
}

func splitPartialCharacter(data []byte) (complete, partial []byte) {
	for index := len(data) - 1; index > len(data)-utf8.UTFMax && index >= 0; index-- {
		if utf8.RuneStart(data[index]) {
			if utf8.FullRune(data[index:]) {
				return data, nil
			}
			return data[:index], data[index:]
		}
	}
	return data, nil
}
