// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
package logship

import (
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	liveTailBytes       = 1 << 20
	closedTailRetention = 5 * time.Minute
	liveTailContentType = "application/x-ndjson"
	followParameter     = "follow"
	followDisabled      = "false"
	contentTypeHeader   = "Content-Type"
	cacheControlHeader  = "Cache-Control"
	cacheControlNoStore = "no-store"
	contentTypeOptions  = "X-Content-Type-Options"
	contentTypeNoSniff  = "nosniff"
)

type liveRecord struct {
	Source    string              `json:"source"`
	Seq       int64               `json:"seq"`
	Container string              `json:"container"`
	Stream    apiclient.LogStream `json:"stream"`
	Time      time.Time           `json:"time"`
	Data      string              `json:"data"`
}

type liveTails struct {
	mu    sync.Mutex
	tails map[string]*tailBuffer
}

func newLiveTails() *liveTails {
	return &liveTails{tails: make(map[string]*tailBuffer)}
}

func (l *liveTails) open(id string) *tailBuffer {
	l.mu.Lock()
	defer l.mu.Unlock()
	tail := &tailBuffer{source: id}
	l.tails[id] = tail
	return tail
}

func (l *liveTails) release(id string, tail *tailBuffer) {
	tail.close()
	time.AfterFunc(closedTailRetention, func() {
		l.mu.Lock()
		defer l.mu.Unlock()
		if l.tails[id] == tail {
			delete(l.tails, id)
		}
	})
}

func (l *liveTails) handler(id string) (http.Handler, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	tail, found := l.tails[id]
	if !found {
		return nil, fmt.Errorf("no live log tail for %q on this machine", id)
	}
	return tail, nil
}

type tailBuffer struct {
	source  string
	mu      sync.Mutex
	records []Record
	bytes   int
	closed  bool
	changed signal
}

func (t *tailBuffer) append(record Record) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.records = append(t.records, record)
	t.bytes += recordBytes(len(record.Data))
	drop := 0
	for t.bytes > liveTailBytes && drop < len(t.records)-1 {
		t.bytes -= recordBytes(len(t.records[drop].Data))
		drop++
	}
	clear(t.records[:drop])
	t.records = t.records[drop:]
	t.changed.notify()
}

func (t *tailBuffer) close() {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.closed = true
	t.changed.notify()
}

func (t *tailBuffer) after(seq int64) ([]Record, <-chan struct{}, bool) {
	t.mu.Lock()
	defer t.mu.Unlock()
	start := len(t.records)
	for index, record := range t.records {
		if record.Seq > seq {
			start = index
			break
		}
	}
	return append([]Record(nil), t.records[start:]...), t.changed.wait(), t.closed
}

func (t *tailBuffer) ServeHTTP(writer http.ResponseWriter, request *http.Request) {
	header := writer.Header()
	header.Set(contentTypeHeader, liveTailContentType)
	header.Set(cacheControlHeader, cacheControlNoStore)
	header.Set(contentTypeOptions, contentTypeNoSniff)
	if request.Method != http.MethodGet {
		http.Error(writer, http.StatusText(http.StatusMethodNotAllowed), http.StatusMethodNotAllowed)
		return
	}
	follow := request.URL.Query().Get(followParameter) != followDisabled
	controller := http.NewResponseController(writer)
	encoder := json.NewEncoder(writer)
	last := int64(0)
	for {
		records, changed, closed := t.after(last)
		if err := writeLiveRecords(encoder, t.source, records); err != nil || controller.Flush() != nil {
			return
		}
		if len(records) > 0 {
			last = records[len(records)-1].Seq
			continue
		}
		if !follow || closed {
			return
		}
		select {
		case <-changed:
		case <-request.Context().Done():
			return
		}
	}
}

func writeLiveRecords(encoder *json.Encoder, source string, records []Record) error {
	for _, record := range records {
		if err := encoder.Encode(liveRecord{
			Source: source, Seq: record.Seq, Container: record.Container, Stream: record.Stream, Time: record.Time, Data: string(record.Data),
		}); err != nil {
			return fmt.Errorf("write live log record: %w", err)
		}
	}
	return nil
}
