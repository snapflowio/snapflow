// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package speedtest

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	receiptDomain         = "snapflow.speedtest-receipt.v1"
	receiptFieldSeparator = "\n"
	decimalBase           = 10
)

type transfer struct {
	token      string
	direction  apiclient.SpeedtestDirection
	startedAt  time.Time
	finishedAt time.Time
	meter      meter
	stats      tcpStats
}

func (handler *Handler) startTransfer(token string, direction apiclient.SpeedtestDirection) *transfer {
	started := handler.millisecondNow()
	return &transfer{
		token: token, direction: direction, startedAt: started,
		meter: meter{rampEnd: started.Add(rampDuration)},
	}
}

func (completed *transfer) measuredStartedAt() time.Time {
	if completed.finishedAt.Before(completed.meter.rampEnd) {
		return completed.finishedAt
	}
	return completed.meter.rampEnd
}

func receiptMessage(completed *transfer) []byte {
	return []byte(strings.Join([]string{
		receiptDomain,
		completed.token,
		string(completed.direction),
		strconv.FormatUint(completed.meter.total, decimalBase),
		strconv.FormatInt(completed.startedAt.UnixMilli(), decimalBase),
		strconv.FormatInt(completed.finishedAt.UnixMilli(), decimalBase),
		strconv.FormatUint(completed.meter.measured, decimalBase),
		strconv.FormatInt(completed.measuredStartedAt().UnixMilli(), decimalBase),
		strconv.FormatUint(uint64(completed.stats.minRTTMicros), decimalBase),
		strconv.FormatUint(uint64(completed.stats.smoothedRTTMicros), decimalBase),
		strconv.FormatUint(uint64(completed.stats.rttVarianceMicros), decimalBase),
		strconv.FormatUint(completed.stats.retransmittedSegments, decimalBase),
		strconv.FormatUint(completed.stats.sentSegments, decimalBase),
	}, receiptFieldSeparator))
}

func (handler *Handler) signedReceipt(ctx context.Context, completed *transfer) ([]byte, error) {
	completed.finishedAt = handler.millisecondNow()
	stats, err := connectionStats(ctx)
	if err != nil {
		return nil, err
	}
	completed.stats = stats
	receipt, err := handler.receipt(completed)
	if err != nil {
		return nil, err
	}
	return json.Marshal(receipt)
}

func (handler *Handler) receipt(completed *transfer) (*apiclient.SpeedtestReceipt, error) {
	encoded, err := handler.signer.Sign(receiptMessage(completed))
	if err != nil {
		return nil, fmt.Errorf("sign the speedtest receipt: %w", err)
	}
	signature, err := base64.RawURLEncoding.DecodeString(encoded)
	if err != nil {
		return nil, fmt.Errorf("decode the speedtest receipt signature: %w", err)
	}
	return &apiclient.SpeedtestReceipt{
		Direction:             completed.direction,
		Bytes:                 int64(completed.meter.total),
		StartedAt:             completed.startedAt,
		FinishedAt:            completed.finishedAt,
		MeasuredBytes:         int64(completed.meter.measured),
		MeasuredStartedAt:     completed.measuredStartedAt(),
		MinRttMicros:          int(completed.stats.minRTTMicros),
		SmoothedRttMicros:     int(completed.stats.smoothedRTTMicros),
		RttVarianceMicros:     int(completed.stats.rttVarianceMicros),
		RetransmittedSegments: int64(completed.stats.retransmittedSegments),
		SentSegments:          int64(completed.stats.sentSegments),
		EdgeKeyId:             handler.signer.KeyID(),
		Signature:             signature,
	}, nil
}

func (handler *Handler) millisecondNow() time.Time {
	return time.UnixMilli(time.Now().UnixMilli()).UTC()
}
