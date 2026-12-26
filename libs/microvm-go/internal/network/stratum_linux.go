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

//go:build linux

package network

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sync/atomic"

	"github.com/florianl/go-nfqueue/v2"
	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"github.com/vishvananda/netns"
	"golang.org/x/sys/unix"
)

const (
	stratumQueue       = uint16(7)
	stratumMaxQueueLen = 1024
	hookContinue       = 0
)

type stratumInspector struct {
	logger *slog.Logger
	queue  *nfqueue.Nfqueue
	cancel context.CancelFunc
	hits   atomic.Uint64
}

func startStratumInspector(parent context.Context, namespace string, logger *slog.Logger) (*stratumInspector, error) {
	ns, err := netns.GetFromName(namespace)
	if err != nil {
		return nil, fmt.Errorf("open network namespace %s: %w", namespace, err)
	}
	defer ns.Close()
	queue, err := nfqueue.Open(&nfqueue.Config{
		NetNS:        int(ns),
		NfQueue:      stratumQueue,
		MaxQueueLen:  stratumMaxQueueLen,
		MaxPacketLen: netpolicy.InspectionCaptureBytes,
		Copymode:     nfqueue.NfQnlCopyPacket,
		AfFamily:     unix.AF_INET,
		Flags:        nfqueue.NfQaCfgFlagFailOpen,
	})
	if err != nil {
		return nil, fmt.Errorf("open stratum inspection queue in %s: %w", namespace, err)
	}
	ctx, cancel := context.WithCancel(context.WithoutCancel(parent))
	inspector := &stratumInspector{logger: logger, queue: queue, cancel: cancel}
	if err := queue.RegisterWithErrorFunc(ctx, inspector.inspect, inspector.failed(namespace)); err != nil {
		cancel()
		return nil, errors.Join(fmt.Errorf("register stratum inspection in %s: %w", namespace, err), queue.Close())
	}
	return inspector, nil
}

func (inspector *stratumInspector) inspect(attribute nfqueue.Attribute) int {
	if attribute.PacketID == nil {
		return hookContinue
	}
	verdict, mark := nfqueue.NfAccept, nftrules.StratumMarkInspected
	if attribute.Payload != nil && netpolicy.CarriesStratum(*attribute.Payload) {
		verdict, mark = nfqueue.NfDrop, nftrules.StratumMarkInspected|nftrules.StratumMarkMatched
		inspector.hits.Add(1)
	}
	if err := inspector.queue.SetVerdictWithOption(*attribute.PacketID, verdict, nfqueue.WithConnMark(mark)); err != nil {
		inspector.logger.Debug("could not return a stratum inspection verdict", "error", err)
	}
	return hookContinue
}

func (inspector *stratumInspector) failed(namespace string) nfqueue.ErrorFunc {
	return func(err error) int {
		inspector.logger.Debug("stratum inspection queue reported an error", "namespace", namespace, "error", err)
		return hookContinue
	}
}

func (inspector *stratumInspector) stop() error {
	inspector.cancel()
	if err := inspector.queue.Close(); err != nil {
		return fmt.Errorf("close stratum inspection queue: %w", err)
	}
	return nil
}
