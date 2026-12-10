// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package protocol

import (
	"bytes"
	"errors"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
)

const (
	defaultReassemblyMessages        = 1_024
	defaultReassemblyMessagesPerFlow = 8
	defaultReassemblyBytes           = 32 << 20
	defaultReassemblyTTL             = 5 * time.Second
	reassemblyPruneDivisor           = 4
	reassemblyFragmentOverheadBytes  = 128
	maxReassemblyChargeBytes         = MaxUDPMessageBytes + maxDatagramFragments*reassemblyFragmentOverheadBytes
)

var (
	errReassemblyCapacity    = errors.New("reassembly capacity reached")
	errReassemblyBudget      = errors.New("reassembly budget must hold at least one datagram")
	errReassemblyLength      = errors.New("datagram length changed during reassembly")
	errConflictingDuplicate  = errors.New("conflicting duplicate fragment")
	errOverlappingFragments  = errors.New("overlapping datagram fragments")
	errTooManyFragments      = errors.New("datagram has too many fragments")
	errInconsistentFragments = errors.New("datagram fragment accounting is inconsistent")
)

type ReassemblerConfig struct {
	MaxMessages        int
	MaxMessagesPerFlow int
	MaxBytes           int
	TTL                time.Duration
	Budget             *ReassemblyBudget
}

type ReassemblyBudget struct {
	used  atomic.Int64
	limit int64
}

func NewReassemblyBudget(limit int64) (*ReassemblyBudget, error) {
	if limit < maxReassemblyChargeBytes {
		return nil, errReassemblyBudget
	}
	return &ReassemblyBudget{limit: limit}, nil
}

func (budget *ReassemblyBudget) reserve(bytes int) bool {
	if budget == nil {
		return true
	}
	size := int64(bytes)
	for {
		used := budget.used.Load()
		if used+size > budget.limit {
			return false
		}
		if budget.used.CompareAndSwap(used, used+size) {
			return true
		}
	}
}

func (budget *ReassemblyBudget) release(bytes int) {
	if budget != nil {
		budget.used.Add(-int64(bytes))
	}
}

func DefaultReassemblerConfig() ReassemblerConfig {
	return ReassemblerConfig{
		MaxMessages:        defaultReassemblyMessages,
		MaxMessagesPerFlow: defaultReassemblyMessagesPerFlow,
		MaxBytes:           defaultReassemblyBytes,
		TTL:                defaultReassemblyTTL,
	}
}

type reassemblyFlowKey struct {
	direction            DatagramDirection
	backendID            uuid.UUID
	assignmentGeneration uint32
	flowID               uint64
}

type reassemblyKey struct {
	reassemblyFlowKey
	datagramID uint32
}

func newReassemblyKey(fragment Datagram) reassemblyKey {
	return reassemblyKey{
		reassemblyFlowKey: reassemblyFlowKey{
			direction:            fragment.Direction,
			backendID:            fragment.BackendID,
			assignmentGeneration: fragment.AssignmentGeneration,
			flowID:               fragment.FlowID,
		},
		datagramID: fragment.DatagramID,
	}
}

type partialMessage struct {
	createdAt   time.Time
	totalLength int
	fragments   map[uint32][]byte
	received    int
	charged     int
}

type Reassembler struct {
	mu         sync.Mutex
	config     ReassemblerConfig
	messages   map[reassemblyKey]*partialMessage
	flowCounts map[reassemblyFlowKey]int
	bytes      int
	nextPrune  time.Time
}

func NewReassembler(config ReassemblerConfig) (*Reassembler, error) {
	if config.MaxMessages < 1 ||
		config.MaxMessagesPerFlow < 1 ||
		config.MaxMessagesPerFlow > config.MaxMessages ||
		config.MaxBytes < maxReassemblyChargeBytes ||
		config.TTL <= 0 {
		return nil, errors.New("invalid reassembler limits")
	}
	return &Reassembler{
		config:     config,
		messages:   make(map[reassemblyKey]*partialMessage),
		flowCounts: make(map[reassemblyFlowKey]int),
	}, nil
}

func (r *Reassembler) Add(fragment Datagram, now time.Time) ([]byte, bool, error) {
	if err := fragment.Validate(); err != nil {
		return nil, false, err
	}
	if int(fragment.TotalLength) == len(fragment.Payload) && fragment.FragmentOffset == 0 {
		return fragment.Payload, true, nil
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if !now.Before(r.nextPrune) {
		r.pruneLocked(now)
		r.nextPrune = now.Add(r.config.TTL / reassemblyPruneDivisor)
	}

	key := newReassemblyKey(fragment)
	message, err := r.messageLocked(key, int(fragment.TotalLength), now)
	if err != nil {
		return nil, false, err
	}
	accepted, err := r.placeLocked(message, fragment)
	if err != nil {
		r.removeLocked(key, message)
		return nil, false, err
	}
	if !accepted || message.received != message.totalLength {
		return nil, false, nil
	}
	r.removeLocked(key, message)
	payload, contiguous := message.assemble()
	if !contiguous {
		return nil, false, errInconsistentFragments
	}
	return payload, true, nil
}

func (r *Reassembler) messageLocked(key reassemblyKey, totalLength int, now time.Time) (*partialMessage, error) {
	if message := r.messages[key]; message != nil {
		if message.totalLength == totalLength {
			return message, nil
		}
		r.removeLocked(key, message)
		return nil, errReassemblyLength
	}
	if len(r.messages) >= r.config.MaxMessages ||
		r.flowCounts[key.reassemblyFlowKey] >= r.config.MaxMessagesPerFlow {
		return nil, errReassemblyCapacity
	}
	message := &partialMessage{
		createdAt:   now,
		totalLength: totalLength,
		fragments:   make(map[uint32][]byte),
	}
	r.messages[key] = message
	r.flowCounts[key.reassemblyFlowKey]++
	return message, nil
}

func (r *Reassembler) placeLocked(message *partialMessage, fragment Datagram) (bool, error) {
	start := int(fragment.FragmentOffset)
	end := start + len(fragment.Payload)
	if previous, exists := message.fragments[fragment.FragmentOffset]; exists {
		if bytes.Equal(previous, fragment.Payload) {
			return false, nil
		}
		return false, errConflictingDuplicate
	}
	if len(message.fragments) >= maxDatagramFragments {
		return false, errTooManyFragments
	}
	for offset, stored := range message.fragments {
		if start < int(offset)+len(stored) && int(offset) < end {
			return false, errOverlappingFragments
		}
	}
	charge := cap(fragment.Payload) + reassemblyFragmentOverheadBytes
	if r.bytes+charge > r.config.MaxBytes || !r.config.Budget.reserve(charge) {
		return false, errReassemblyCapacity
	}
	r.bytes += charge
	message.charged += charge
	message.fragments[fragment.FragmentOffset] = fragment.Payload
	message.received += len(fragment.Payload)
	return true, nil
}

func (message *partialMessage) assemble() ([]byte, bool) {
	payload := make([]byte, message.totalLength)
	offset := 0
	for offset < message.totalLength {
		fragment, exists := message.fragments[uint32(offset)]
		if !exists {
			return nil, false
		}
		offset += copy(payload[offset:], fragment)
	}
	return payload, offset == message.totalLength
}

func (r *Reassembler) Prune(now time.Time) int {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.pruneLocked(now)
}

func (r *Reassembler) Close() {
	r.mu.Lock()
	defer r.mu.Unlock()
	for key, message := range r.messages {
		r.removeLocked(key, message)
	}
}

func (r *Reassembler) pruneLocked(now time.Time) int {
	removed := 0
	for key, message := range r.messages {
		if now.Sub(message.createdAt) >= r.config.TTL {
			r.removeLocked(key, message)
			removed++
		}
	}
	return removed
}

func (r *Reassembler) removeLocked(key reassemblyKey, message *partialMessage) {
	delete(r.messages, key)
	r.bytes -= message.charged
	r.config.Budget.release(message.charged)
	if remaining := r.flowCounts[key.reassemblyFlowKey] - 1; remaining > 0 {
		r.flowCounts[key.reassemblyFlowKey] = remaining
	} else {
		delete(r.flowCounts, key.reassemblyFlowKey)
	}
}
