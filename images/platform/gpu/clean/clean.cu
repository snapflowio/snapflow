// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

#include <cuda_runtime.h>

#include <cinttypes>
#include <cstdint>
#include <cstdio>
#include <stdexcept>
#include <string>
#include <vector>

namespace {

constexpr int kExitFailure = 1;
constexpr int kThreadsPerBlock = 256;
constexpr int kReadBlocks = 4096;
constexpr int kSharedRoundsPerProcessor = 4;
constexpr long long kSharedHoldCycles = 4'000'000;
constexpr size_t kLargestChunkBytes = size_t{1} << 30;
constexpr size_t kSmallestChunkBytes = size_t{2} << 20;

struct Chunk {
  void* data;
  size_t bytes;
};

struct Report {
  uint64_t totalBytes = 0;
  uint64_t freeBytes = 0;
  uint64_t cleanedBytes = 0;
  uint64_t dirtyWords = 0;
};

void check(cudaError_t status, const char* operation) {
  if (status != cudaSuccess) {
    throw std::runtime_error(std::string(operation) + ": " + cudaGetErrorString(status));
  }
}

__global__ void clearSharedMemory(size_t count) {
  extern __shared__ uint64_t shared[];
  volatile uint64_t* words = shared;
  for (size_t index = threadIdx.x; index < count; index += blockDim.x) {
    words[index] = 0;
  }
  __syncthreads();
  const long long started = clock64();
  while (clock64() - started < kSharedHoldCycles) {
  }
}

__global__ void countDirtyWords(const uint64_t* words, size_t count, unsigned long long* dirty) {
  const size_t stride = static_cast<size_t>(gridDim.x) * blockDim.x;
  unsigned long long found = 0;
  for (size_t index = static_cast<size_t>(blockIdx.x) * blockDim.x + threadIdx.x; index < count; index += stride) {
    found += words[index] != 0;
  }
  if (found > 0) {
    atomicAdd(dirty, found);
  }
}

void cleanSharedMemory() {
  int processors = 0;
  int bytes = 0;
  check(cudaDeviceGetAttribute(&processors, cudaDevAttrMultiProcessorCount, 0), "count the GPU processors");
  check(cudaDeviceGetAttribute(&bytes, cudaDevAttrMaxSharedMemoryPerBlockOptin, 0), "read the shared memory size");
  check(cudaFuncSetAttribute(clearSharedMemory, cudaFuncAttributeMaxDynamicSharedMemorySize, bytes),
        "reserve the shared memory");
  clearSharedMemory<<<processors * kSharedRoundsPerProcessor, kThreadsPerBlock, bytes>>>(bytes / sizeof(uint64_t));
  check(cudaGetLastError(), "clear the shared memory");
  check(cudaDeviceSynchronize(), "clear the shared memory");
}

std::vector<Chunk> allocateEverything(size_t remaining) {
  std::vector<Chunk> chunks;
  for (size_t bytes = kLargestChunkBytes; bytes >= kSmallestChunkBytes;) {
    void* data = nullptr;
    const cudaError_t status = bytes > remaining ? cudaErrorMemoryAllocation : cudaMalloc(&data, bytes);
    if (status == cudaErrorMemoryAllocation) {
      bytes /= 2;
      continue;
    }
    check(status, "allocate the GPU memory");
    chunks.push_back({data, bytes});
    remaining -= bytes;
  }
  return chunks;
}

Report cleanMemory() {
  unsigned long long* dirty = nullptr;
  check(cudaMalloc(&dirty, sizeof(*dirty)), "allocate the counter");
  check(cudaMemset(dirty, 0, sizeof(*dirty)), "clear the counter");
  countDirtyWords<<<kReadBlocks, kThreadsPerBlock>>>(reinterpret_cast<const uint64_t*>(dirty), 1, dirty);
  check(cudaGetLastError(), "load the read-back program before the memory is full");
  check(cudaDeviceSynchronize(), "load the read-back program before the memory is full");
  size_t free = 0;
  size_t total = 0;
  check(cudaMemGetInfo(&free, &total), "read the GPU memory size");
  Report report;
  report.totalBytes = total;
  report.freeBytes = free;
  const std::vector<Chunk> chunks = allocateEverything(free);
  for (const Chunk& chunk : chunks) {
    check(cudaMemset(chunk.data, 0, chunk.bytes), "clear the GPU memory");
    report.cleanedBytes += chunk.bytes;
  }
  check(cudaDeviceSynchronize(), "clear the GPU memory");
  for (const Chunk& chunk : chunks) {
    countDirtyWords<<<kReadBlocks, kThreadsPerBlock>>>(static_cast<const uint64_t*>(chunk.data),
                                                      chunk.bytes / sizeof(uint64_t), dirty);
    check(cudaGetLastError(), "read the GPU memory back");
  }
  unsigned long long found = 0;
  check(cudaMemcpy(&found, dirty, sizeof(found), cudaMemcpyDeviceToHost), "read the counter");
  report.dirtyWords = found;
  return report;
}

}

int main() {
  try {
    cleanSharedMemory();
    const Report report = cleanMemory();
    std::printf("{\"totalBytes\":%" PRIu64 ",\"freeBytes\":%" PRIu64 ",\"cleanedBytes\":%" PRIu64 ",\"dirtyWords\":%" PRIu64 "}\n",
                report.totalBytes, report.freeBytes, report.cleanedBytes, report.dirtyWords);
    if (std::fflush(stdout) != 0) {
      throw std::runtime_error("flush output");
    }
  } catch (const std::exception& failure) {
    std::fprintf(stderr, "gpu-clean: %s\n", failure.what());
    return kExitFailure;
  }
  return 0;
}
