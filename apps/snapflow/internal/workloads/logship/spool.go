// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
package logship

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/snapflowio/common-go/pkg/atomicfile"
	"github.com/snapflowio/common-go/pkg/trustedpath"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	chunkDirectoryName  = "chunks"
	cursorDirectoryName = "cursors"
	chunkBodySuffix     = ".ndjson.gz"
	chunkMetaSuffix     = ".json"
	cursorFileSuffix    = ".json"
	spoolDirectoryMode  = 0o700
	spoolFileMode       = 0o600
	maximumSpoolBytes   = 512 << 20
	spoolBlockBytes     = 4 << 10
	chunkNameFormat     = "%020d-%s-%d"
)

type chunkMeta struct {
	Source     Source              `json:"source"`
	Container  string              `json:"container"`
	Stream     apiclient.LogStream `json:"stream"`
	SeqFrom    int64               `json:"seqFrom"`
	SeqTo      int64               `json:"seqTo"`
	FirstAt    time.Time           `json:"firstAt"`
	LastAt     time.Time           `json:"lastAt"`
	Bytes      int                 `json:"bytes"`
	DataBytes  int64               `json:"dataBytes"`
	LossNotice bool                `json:"lossNotice,omitempty"`
	Cursor     *Cursor             `json:"cursor,omitempty"`
	name       string
	diskBytes  int64
}

type sourceStream struct {
	source Source
	streamKey
}

func (m chunkMeta) sourceStream() sourceStream {
	return sourceStream{source: m.Source, streamKey: streamKey{container: m.Container, stream: m.Stream}}
}

type spooledChunk struct {
	meta chunkMeta
	body []byte
}

type spool struct {
	log       *slog.Logger
	mu        sync.Mutex
	chunks    string
	cursors   string
	metas     []chunkMeta
	diskBytes int64
	written   uint64
	changed   signal
}

func openSpool(log *slog.Logger, root string) (*spool, error) {
	opened := &spool{
		log:    log,
		chunks: filepath.Join(root, chunkDirectoryName), cursors: filepath.Join(root, cursorDirectoryName),
	}
	for _, directory := range []string{opened.chunks, opened.cursors} {
		if err := trustedpath.Create(directory, spoolDirectoryMode); err != nil {
			return nil, fmt.Errorf("create log spool directory: %w", err)
		}
	}
	if err := opened.load(); err != nil {
		return nil, err
	}
	return opened, nil
}

func (s *spool) load() error {
	entries, err := os.ReadDir(s.chunks)
	if err != nil {
		return fmt.Errorf("list spooled log chunks: %w", err)
	}
	for _, entry := range entries {
		if name, found := strings.CutSuffix(entry.Name(), chunkBodySuffix); found {
			s.loadChunk(name)
		} else if name, found := strings.CutSuffix(entry.Name(), chunkMetaSuffix); found {
			s.removeBodiless(name)
		}
	}
	return nil
}

func (s *spool) loadChunk(name string) {
	meta, err := s.readMeta(name)
	if err == nil {
		s.track(meta)
		return
	}
	if !errors.Is(err, os.ErrNotExist) {
		s.log.Warn("Dropping a damaged spooled log chunk", "chunk", name, "error", err)
	}
	if err := s.removeFiles(name); err != nil {
		s.log.Warn("Could not remove an unusable spooled log chunk", "chunk", name, "error", err)
	}
}

func (s *spool) removeBodiless(name string) {
	if _, err := os.Stat(s.bodyPath(name)); !errors.Is(err, os.ErrNotExist) {
		return
	}
	if err := s.removeFiles(name); err != nil {
		s.log.Warn("Could not remove an unusable spooled log chunk", "chunk", name, "error", err)
	}
}

func (s *spool) readMeta(name string) (chunkMeta, error) {
	encoded, err := os.ReadFile(s.metaPath(name))
	if err != nil {
		return chunkMeta{}, fmt.Errorf("read spooled log chunk index: %w", err)
	}
	var meta chunkMeta
	if err := json.Unmarshal(encoded, &meta); err != nil {
		return chunkMeta{}, fmt.Errorf("decode spooled log chunk index: %w", err)
	}
	meta.name = name
	meta.diskBytes = spooledBytes(meta.Bytes) + spooledBytes(len(encoded))
	return meta, nil
}

func (s *spool) commit(chunks []spooledChunk, source Source, cursor *Cursor) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	written := make([]chunkMeta, 0, len(chunks))
	for _, chunk := range chunks {
		meta, err := s.writeChunk(chunk)
		written = append(written, meta)
		if err != nil {
			return errors.Join(err, s.discard(written))
		}
	}
	if cursor != nil {
		if _, err := s.writeJSON(s.cursorPath(source), cursor); err != nil {
			return errors.Join(fmt.Errorf("persist log cursor: %w", err), s.discard(written))
		}
	}
	for _, meta := range written {
		s.track(meta)
	}
	s.enforceBound()
	s.changed.notify()
	return nil
}

func (s *spool) writeChunk(chunk spooledChunk) (chunkMeta, error) {
	meta := chunk.meta
	s.written++
	meta.name = fmt.Sprintf(chunkNameFormat, time.Now().UnixNano(), meta.Source.key(), s.written)
	if err := atomicfile.WriteFile(s.bodyPath(meta.name), chunk.body, spoolFileMode); err != nil {
		return meta, fmt.Errorf("spool log chunk: %w", err)
	}
	indexBytes, err := s.writeJSON(s.metaPath(meta.name), meta)
	if err != nil {
		return meta, fmt.Errorf("spool log chunk index: %w", err)
	}
	meta.diskBytes = spooledBytes(len(chunk.body)) + spooledBytes(indexBytes)
	return meta, nil
}

func (s *spool) discard(metas []chunkMeta) error {
	failures := make([]error, 0, len(metas))
	for _, meta := range metas {
		failures = append(failures, s.removeFiles(meta.name))
	}
	return errors.Join(failures...)
}

func (s *spool) writeJSON(path string, value any) (int, error) {
	encoded, err := json.Marshal(value)
	if err != nil {
		return 0, fmt.Errorf("encode %s: %w", filepath.Base(path), err)
	}
	return len(encoded), atomicfile.WriteFile(path, encoded, spoolFileMode)
}

func (s *spool) track(meta chunkMeta) {
	s.metas = append(s.metas, meta)
	s.diskBytes += meta.diskBytes
}

func (s *spool) pending() []chunkMeta {
	s.mu.Lock()
	defer s.mu.Unlock()
	return slices.Clone(s.metas)
}

func (s *spool) body(meta chunkMeta) ([]byte, error) {
	body, err := os.ReadFile(s.bodyPath(meta.name))
	if err != nil {
		return nil, fmt.Errorf("read spooled log chunk: %w", err)
	}
	return body, nil
}

func (s *spool) remove(metas []chunkMeta) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	err := s.removeLocked(metas)
	s.changed.notify()
	return err
}

func (s *spool) removeLocked(metas []chunkMeta) error {
	var failures []error
	removed := make(map[string]struct{}, len(metas))
	for _, meta := range metas {
		if err := s.removeFiles(meta.name); err != nil {
			failures = append(failures, err)
			continue
		}
		removed[meta.name] = struct{}{}
	}
	s.metas = slices.DeleteFunc(s.metas, func(meta chunkMeta) bool {
		_, gone := removed[meta.name]
		if gone {
			s.diskBytes -= meta.diskBytes
		}
		return gone
	})
	return errors.Join(failures...)
}

func (s *spool) removeFiles(name string) error {
	return errors.Join(removeIfExists(s.metaPath(name)), removeIfExists(s.bodyPath(name)))
}

func (s *spool) hasPending(source Source) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return slices.ContainsFunc(s.metas, func(meta chunkMeta) bool { return meta.Source.key() == source.key() })
}

func (s *spool) cursor(source Source) (Cursor, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var stored Cursor
	encoded, err := os.ReadFile(s.cursorPath(source))
	switch {
	case errors.Is(err, os.ErrNotExist):
	case err != nil:
		return Cursor{}, fmt.Errorf("read log cursor: %w", err)
	default:
		if err := json.Unmarshal(encoded, &stored); err != nil {
			return Cursor{}, fmt.Errorf("decode log cursor: %w", err)
		}
	}
	for _, meta := range s.metas {
		if meta.Source.key() == source.key() && meta.Cursor != nil && meta.Cursor.NextSeq > stored.NextSeq {
			stored = *meta.Cursor
		}
	}
	return stored, nil
}

func (s *spool) forgetCursor(source Source) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return removeIfExists(s.cursorPath(source))
}

func (s *spool) enforceBound() {
	excess := s.diskBytes - maximumSpoolBytes
	if excess <= 0 {
		return
	}
	var dropped []chunkMeta
	for _, meta := range s.metas {
		if excess <= 0 {
			break
		}
		if meta.LossNotice {
			continue
		}
		dropped = append(dropped, meta)
		excess -= meta.diskBytes
	}
	if len(dropped) == 0 {
		return
	}
	replaced := s.noticeLosses(dropped)
	if err := s.removeLocked(slices.Concat(dropped, replaced)); err != nil {
		s.log.Warn("Could not shrink the log spool", "error", err)
	}
}

func (s *spool) noticeLosses(dropped []chunkMeta) (replaced []chunkMeta) {
	byStream := make(map[sourceStream][]chunkMeta)
	for _, meta := range dropped {
		byStream[meta.sourceStream()] = append(byStream[meta.sourceStream()], meta)
	}
	for _, chunks := range byStream {
		lost := chunks[0]
		earlier := slices.DeleteFunc(slices.Clone(s.metas), func(meta chunkMeta) bool {
			return !meta.LossNotice || meta.sourceStream() != lost.sourceStream()
		})
		lost.DataBytes = 0
		for _, meta := range slices.Concat(chunks, earlier) {
			lost.DataBytes += meta.DataBytes
			if meta.SeqTo > lost.SeqTo {
				lost.SeqTo, lost.LastAt = meta.SeqTo, meta.LastAt
			}
		}
		if err := s.writeLossNotice(lost); err != nil {
			s.log.Warn("Could not note dropped logs in their log", "source", lost.Source.key(), "error", err)
			continue
		}
		replaced = append(replaced, earlier...)
	}
	return replaced
}

func (s *spool) writeLossNotice(lost chunkMeta) error {
	body, err := compressRecords([]chunkRecord{lossNotice(chunkRecord{Seq: lost.SeqTo, Time: lost.LastAt}, lost.DataBytes, bufferFull)})
	if err != nil {
		return err
	}
	lost.SeqFrom, lost.FirstAt = lost.SeqTo, lost.LastAt
	lost.Bytes, lost.LossNotice, lost.Cursor = len(body), true, nil
	written, err := s.writeChunk(spooledChunk{meta: lost, body: body})
	if err != nil {
		return errors.Join(err, s.removeFiles(written.name))
	}
	s.track(written)
	return nil
}

func spooledBytes(size int) int64 {
	return int64((size + spoolBlockBytes - 1) / spoolBlockBytes * spoolBlockBytes)
}

func (s *spool) bodyPath(name string) string {
	return filepath.Join(s.chunks, name+chunkBodySuffix)
}

func (s *spool) metaPath(name string) string {
	return filepath.Join(s.chunks, name+chunkMetaSuffix)
}

func (s *spool) cursorPath(source Source) string {
	return filepath.Join(s.cursors, source.key()+cursorFileSuffix)
}

func removeIfExists(path string) error {
	if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("remove %s: %w", filepath.Base(path), err)
	}
	return nil
}

type signal struct {
	mu sync.Mutex
	ch chan struct{}
}

func (s *signal) wait() <-chan struct{} {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.ch == nil {
		s.ch = make(chan struct{})
	}
	return s.ch
}

func (s *signal) notify() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.ch != nil {
		close(s.ch)
		s.ch = nil
	}
}
