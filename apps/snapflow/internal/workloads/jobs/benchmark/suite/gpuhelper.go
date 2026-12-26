// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package suite

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"strconv"
	"time"
)

const (
	HelperGEMMCommand       = "gemm"
	HelperVRAMCommand       = "vram"
	HelperCopyCommand       = "copy"
	helperVisibleDevicesEnv = "CUDA_VISIBLE_DEVICES="
	helperVRAMNumbers       = 3
	helperCopyNumbers       = 1
)

type gpuHelper struct {
	path       string
	deviceUUID string
}

type vramCheck struct {
	bytes         uint64
	corruptWords  uint64
	leftoverWords uint64
}

func (helper gpuHelper) verifyVRAM(ctx context.Context, reserveBytes, seed uint64) (vramCheck, error) {
	numbers, err := helper.numbers(ctx, helperVRAMNumbers, HelperVRAMCommand, strconv.FormatUint(reserveBytes, 10), strconv.FormatUint(seed, 10))
	if err != nil {
		return vramCheck{}, err
	}
	return vramCheck{bytes: numbers[0], corruptWords: numbers[1], leftoverWords: numbers[2]}, nil
}

func (helper gpuHelper) measureCopy(ctx context.Context, duration time.Duration) (uint64, error) {
	numbers, err := helper.numbers(ctx, helperCopyNumbers, HelperCopyCommand, helperSeconds(duration))
	if err != nil {
		return 0, err
	}
	return numbers[0], nil
}

func (helper gpuHelper) numbers(ctx context.Context, count int, name string, arguments ...string) ([]uint64, error) {
	output, err := helper.run(ctx, nil, name, arguments...)
	if err != nil {
		return nil, err
	}
	if len(output) != count*uint64Bytes {
		return nil, fmt.Errorf("the %s helper on GPU %s returned %d bytes", name, helper.deviceUUID, len(output))
	}
	numbers := make([]uint64, count)
	for index := range numbers {
		numbers[index] = binary.LittleEndian.Uint64(output[index*uint64Bytes:])
	}
	return numbers, nil
}

func (helper gpuHelper) run(ctx context.Context, input io.Reader, name string, arguments ...string) ([]byte, error) {
	command := exec.CommandContext(ctx, helper.path, append([]string{name}, arguments...)...)
	command.Env = append(os.Environ(), helperVisibleDevicesEnv+helper.deviceUUID)
	command.Stdin = input
	output, err := command.Output()
	if exit, failed := errors.AsType[*exec.ExitError](err); failed {
		return nil, fmt.Errorf("run the %s helper on GPU %s: %w: %s", name, helper.deviceUUID, err, bytes.TrimSpace(exit.Stderr))
	}
	if err != nil {
		return nil, fmt.Errorf("run the %s helper on GPU %s: %w", name, helper.deviceUUID, err)
	}
	return output, nil
}

func vramSeed(nonce []byte, gpu int) uint64 {
	digest := LabelledDigest(IndexedLabel(LabelVRAM, gpu), nonce)
	return binary.LittleEndian.Uint64(digest[:uint64Bytes])
}

func helperSeconds(duration time.Duration) string {
	return strconv.FormatInt(int64(duration/time.Second), 10)
}
