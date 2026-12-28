// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package logship

import (
	"fmt"
	"slices"

	"github.com/dustin/go-humanize"
)

type lossCause int

const (
	tooFast lossCause = iota
	bufferFull
)

func (cause lossCause) String() string {
	if cause == bufferFull {
		return "the log buffer of this machine was full"
	}
	return fmt.Sprintf("they arrived faster than %s per second", humanize.IBytes(sustainedBytesPerSecond))
}

type lossKey struct {
	streamKey
	cause lossCause
}

type loss struct {
	last  chunkRecord
	bytes int64
}

type losses map[lossKey]loss

func (l losses) add(key streamKey, cause lossCause, record chunkRecord) {
	lost := lossKey{streamKey: key, cause: cause}
	bytes := l[lost].bytes + int64(len(record.Data))
	record.Data = ""
	l[lost] = loss{last: record, bytes: bytes}
}

func (l losses) insertNotices(pending map[streamKey][]chunkRecord) map[streamKey][]chunkRecord {
	noticed := make(map[streamKey][]chunkRecord, len(pending)+len(l))
	for key, records := range pending {
		noticed[key] = records
	}
	for key, lost := range l {
		notice := lossNotice(lost.last, lost.bytes, key.cause)
		records := noticed[key.streamKey]
		position, _ := slices.BinarySearchFunc(records, notice, compareRecordSequences)
		noticed[key.streamKey] = slices.Concat(records[:position], []chunkRecord{notice}, records[position:])
	}
	return noticed
}

func lossNotice(last chunkRecord, bytes int64, cause lossCause) chunkRecord {
	last.Data = fmt.Sprintf("[snapflow] %s of logs were not stored because %s\n", humanize.IBytes(uint64(max(bytes, 0))), cause)
	return last
}
