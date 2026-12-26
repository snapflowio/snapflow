// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package suite

import (
	"context"
	"math"
	"time"

	"golang.org/x/sync/errgroup"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const mebibytesPerGibibyte = 1024

type GPUConfig struct {
	Helper           string
	VRAMReserveBytes uint64
	CopyDuration     time.Duration
	GEMMDimension    int
	GEMM             WindowedPhase
}

func MeasureGPUs(ctx context.Context, nonce []byte, cfg GPUConfig) ([]apiclient.GpuMeasurement, error) {
	devices, err := queryNVIDIA(ctx)
	if err != nil {
		return nil, err
	}
	measurements := make([]apiclient.GpuMeasurement, len(devices))
	for index, device := range devices {
		measurement, err := measureMemory(ctx, nonce, cfg, index, device)
		if err != nil {
			return nil, err
		}
		measurements[index] = measurement
	}
	group, groupContext := errgroup.WithContext(ctx)
	for index, device := range devices {
		group.Go(func() error {
			gemm, err := measureGEMM(groupContext, nonce, cfg, index, gpuHelper{path: cfg.Helper, deviceUUID: device.uuid})
			if err != nil {
				return err
			}
			measurement := &measurements[index]
			measurement.GemmRoot, measurement.GemmSamples, measurement.Tflops = gemm.Root, gemm.Samples, int(gemm.TFLOPS)
			return nil
		})
	}
	return measurements, group.Wait()
}

func measureMemory(ctx context.Context, nonce []byte, cfg GPUConfig, index int, device nvidiaGPU) (apiclient.GpuMeasurement, error) {
	helper := gpuHelper{path: cfg.Helper, deviceUUID: device.uuid}
	vram, err := helper.verifyVRAM(ctx, cfg.VRAMReserveBytes, vramSeed(nonce, index))
	if err != nil {
		return apiclient.GpuMeasurement{}, err
	}
	copyRate, err := helper.measureCopy(ctx, cfg.CopyDuration)
	if err != nil {
		return apiclient.GpuMeasurement{}, err
	}
	return apiclient.GpuMeasurement{
		PciDeviceId:         device.deviceID,
		Uuid:                device.uuid,
		MemoryGib:           int(math.Round(float64(device.totalMiB) / mebibytesPerGibibyte)),
		VramBytes:           int64(vram.bytes),
		CopyMibps:           int(copyRate / mebibyte),
		MemoryErrors:        int64(device.uncorrectedECCErrors + vram.corruptWords),
		MemoryLeftovers:     int64(vram.leftoverWords),
		RetiredPagesPending: device.retiredPagesPending,
	}, nil
}
