// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package meter

import (
	"context"
	"fmt"
	"log/slog"
	"slices"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	volumeReportInterval          = 5 * time.Minute
	maximumVolumeReadingAge       = 15 * time.Minute
	maximumVolumeReadings         = 500
	volumeSignatureDomain         = "snapflow.machine-volume-usage"
	volumeComponentName           = "volume_usage_reporter"
	submitVolumeReadingsOperation = "submit volume usage readings"
)

type VolumeLister interface {
	ListVolumes(context.Context) ([]microvm.Volume, error)
}

type VolumeReporter struct {
	log      *slog.Logger
	runtime  VolumeLister
	identity *state.Identity
	client   *control.Client
	pending  []apiclient.MachineVolumeReading
}

func NewVolumeReporter(client *control.Client, runtime VolumeLister, identity *state.Identity) (*VolumeReporter, error) {
	if err := identity.Validate(); err != nil {
		return nil, fmt.Errorf("validate volume usage signing identity: %w", err)
	}
	return &VolumeReporter{
		log:      slog.Default().With(slog.String("component", volumeComponentName)),
		runtime:  runtime,
		identity: identity,
		client:   client,
	}, nil
}

func (reporter *VolumeReporter) Run(ctx context.Context) error {
	ticker := time.NewTicker(volumeReportInterval)
	defer ticker.Stop()
	for {
		if err := reporter.sample(ctx); err != nil && ctx.Err() == nil {
			reporter.log.WarnContext(ctx, "Failed to read the volumes kept on this machine", "error", err)
		}
		if err := reporter.deliver(ctx); err != nil && ctx.Err() == nil {
			reporter.log.WarnContext(ctx, "Volume usage delivery failed; it will be resent", "error", err)
		}
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
	}
}

func (reporter *VolumeReporter) sample(ctx context.Context) error {
	volumes, err := reporter.runtime.ListVolumes(ctx)
	if err != nil {
		return fmt.Errorf("list volumes: %w", err)
	}
	sampledAt := time.Now().UTC().Truncate(time.Millisecond)
	for _, volume := range volumes {
		reading, err := reporter.sign(volume, sampledAt)
		if err != nil {
			return fmt.Errorf("sign the reading of volume %s: %w", volume.ID, err)
		}
		reporter.pending = append(reporter.pending, reading)
	}
	return nil
}

func (reporter *VolumeReporter) sign(volume microvm.Volume, sampledAt time.Time) (apiclient.MachineVolumeReading, error) {
	volumeID, err := uuid.Parse(volume.ID)
	if err != nil {
		return apiclient.MachineVolumeReading{}, fmt.Errorf("parse volume ID: %w", err)
	}
	signature, err := reporter.identity.SignPayload([]byte(FrameSignatureFields([]string{
		volumeSignatureDomain,
		reporter.identity.MachineID,
		volumeID.String(),
		strconv.FormatInt(volume.SizeGiB, decimalBase),
		strconv.FormatInt(sampledAt.UnixMilli(), decimalBase),
	})))
	if err != nil {
		return apiclient.MachineVolumeReading{}, err
	}
	return apiclient.MachineVolumeReading{
		VolumeId:  volumeID,
		SizeGiB:   int(volume.SizeGiB),
		SampledAt: sampledAt,
		Signature: signature,
	}, nil
}

func (reporter *VolumeReporter) deliver(ctx context.Context) error {
	oldest := time.Now().Add(-maximumVolumeReadingAge)
	reporter.pending = slices.DeleteFunc(reporter.pending, func(reading apiclient.MachineVolumeReading) bool {
		return reading.SampledAt.Before(oldest)
	})
	for len(reporter.pending) > 0 {
		count := min(len(reporter.pending), maximumVolumeReadings)
		err := reporter.submit(ctx, reporter.pending[:count])
		if err != nil && !control.IsRefusal(err) {
			return err
		}
		if err != nil {
			reporter.log.WarnContext(ctx, "Control plane refused volume usage readings; dropping them", "readings", count, "error", err)
		}
		reporter.pending = slices.Delete(reporter.pending, 0, count)
	}
	return nil
}

func (reporter *VolumeReporter) submit(ctx context.Context, readings []apiclient.MachineVolumeReading) error {
	response, err := reporter.client.SubmitMachineVolumeReadingsWithResponse(ctx, apiclient.MachineVolumeReadings{Readings: readings})
	_, err = apierror.Decode(
		submitVolumeReadingsOperation, response, err, (*apiclient.SubmitMachineVolumeReadingsResult).GetJSON202,
	)
	return err
}
