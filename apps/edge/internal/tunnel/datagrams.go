// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package tunnel

import (
	"context"
	"fmt"
	"time"

	"github.com/snapflowio/tunnel-go/dispatch"
	"github.com/snapflowio/tunnel-go/protocol"
)

func (registry *Registry) readDatagrams(ctx context.Context, session *machineSession) error {
	reassemblerConfig := protocol.DefaultReassemblerConfig()
	reassemblerConfig.MaxBytes = reassemblySessionByteLimit
	reassemblerConfig.Budget = registry.reassemblyBudget
	reassembler, err := protocol.NewReassembler(reassemblerConfig)
	if err != nil {
		return fmt.Errorf("initialize edge UDP reassembler: %w", err)
	}
	defer reassembler.Close()
	var dispatcher *dispatch.DatagramDispatcher
	defer func() {
		if dispatcher != nil {
			dispatcher.Close()
		}
	}()
	for {
		fragment, err := session.transport.ReceiveUDP(ctx)
		if err != nil {
			return err
		}
		payload, complete := registry.reassembleDatagram(session, reassembler, fragment)
		if !complete {
			continue
		}
		if dispatcher == nil {
			dispatcher, err = registry.newDatagramDispatcher(ctx, session)
			if err != nil {
				return fmt.Errorf("initialize edge UDP dispatcher: %w", err)
			}
		}
		if !dispatcher.Dispatch(dispatch.Datagram{
			BackendID:            fragment.BackendID,
			AssignmentGeneration: fragment.AssignmentGeneration,
			FlowID:               fragment.FlowID,
			Payload:              payload,
		}) {
			registry.datagrams.Dropped.Add(1)
		}
	}
}

func (registry *Registry) reassembleDatagram(
	session *machineSession,
	reassembler *protocol.Reassembler,
	fragment protocol.Datagram,
) ([]byte, bool) {
	if fragment.Direction != protocol.DatagramToEdge {
		return nil, false
	}
	if !session.acknowledged.Load() ||
		!registry.routes.Load().AcceptsMachineDatagram(
			session.machineID,
			session.machineSessionGeneration,
			session.binding,
			fragment.BackendID,
			fragment.AssignmentGeneration,
			time.Now(),
		) {
		registry.bindingFenceRejections.Add(1)
		return nil, false
	}
	payload, complete, err := reassembler.Add(fragment, time.Now())
	if err != nil {
		registry.logger.Debug(
			"discarded invalid Machine UDP fragment",
			"machine_id", session.machineID,
			"backend_id", fragment.BackendID,
			"error", err,
		)
		return nil, false
	}
	return payload, complete
}

func (registry *Registry) newDatagramDispatcher(
	ctx context.Context,
	session *machineSession,
) (*dispatch.DatagramDispatcher, error) {
	return dispatch.NewDatagramDispatcher(
		ctx,
		dispatch.DatagramDispatcherConfig{
			Stripes:        datagramDispatchStripes,
			QueueDepth:     datagramDispatchDepth,
			MaxQueuedBytes: datagramDispatchByteLimit,
		},
		func(handlerContext context.Context, datagram dispatch.Datagram) error {
			receiver := registry.receiver.Load()
			if receiver == nil {
				return errDatagramReceiverDetached
			}
			err := receiver.HandleMachineDatagram(
				handlerContext,
				session.machineID,
				datagram.BackendID,
				datagram.FlowID,
				datagram.Payload,
			)
			if err == nil {
				registry.datagrams.Delivered.Add(1)
			}
			return err
		},
		func(datagram dispatch.Datagram, err error) {
			registry.datagrams.Failed.Add(1)
			registry.logger.Debug(
				"could not deliver Machine UDP datagram",
				"machine_id", session.machineID,
				"backend_id", datagram.BackendID,
				"error", err,
			)
		},
	)
}
