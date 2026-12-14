// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package suite

import (
	"context"
	"fmt"
	"io/fs"
	"math"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const mebibytesPerGibibyte = 1024

type GPUConfig struct {
	System           fs.FS
	Helper           string
	VRAMReserveBytes uint64
	GEMMDimension    int
	GEMM             WindowedPhase
}

func MeasureGPUs(ctx context.Context, nonce []byte, cfg GPUConfig) ([]apiclient.GpuMeasurement, error) {
	devices, err := enumerateGPUs(cfg.System)
	if err != nil {
		return nil, err
	}
	if len(devices) == 0 {
		return []apiclient.GpuMeasurement{}, nil
	}
	reported, err := queryNVIDIA(ctx)
	if err != nil {
		return nil, err
	}
	measurements := make([]apiclient.GpuMeasurement, 0, len(devices))
	for index, device := range devices {
		details, found := reported[device.address]
		if !found {
			return nil, fmt.Errorf("nvidia-smi does not report the GPU at %s", device.address)
		}
		measurement, err := measureGPU(ctx, nonce, cfg, index, device, details)
		if err != nil {
			return nil, err
		}
		measurements = append(measurements, *measurement)
	}
	return measurements, nil
}

func measureGPU(ctx context.Context, nonce []byte, cfg GPUConfig, index int, device pciGPU, details nvidiaGPU) (*apiclient.GpuMeasurement, error) {
	vram, err := measureVRAM(ctx, cfg.Helper, index, cfg.VRAMReserveBytes)
	if err != nil {
		return nil, err
	}
	gemm, err := measureGEMM(ctx, nonce, cfg, index)
	if err != nil {
		return nil, err
	}
	return &apiclient.GpuMeasurement{
		PciDeviceId:          device.deviceID,
		Uuid:                 details.uuid,
		MemoryGib:            int(math.Round(float64(details.totalMiB) / mebibytesPerGibibyte)),
		VramBytes:            int64(vram),
		GemmRoot:             gemm.Root,
		GemmSamples:          gemm.Samples,
		Tflops:               int(gemm.TFLOPS),
		PcieCurrentSpeedMts:  int(device.link.currentSpeedMTs),
		PcieMaxSpeedMts:      int(device.link.maxSpeedMTs),
		PcieCurrentWidth:     int(device.link.currentWidth),
		PcieMaxWidth:         int(device.link.maxWidth),
		UncorrectedEccErrors: int64(details.uncorrectedECCErrors),
		RetiredPagesPending:  details.retiredPagesPending,
	}, nil
}
