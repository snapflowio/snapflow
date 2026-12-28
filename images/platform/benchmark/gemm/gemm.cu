// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

// Output layout, all integers little-endian:
//   vram: uint64 bytes written and read back, uint64 words that lost their pattern, uint64
//         words that were not zero before the first write.
//   copy: uint64 bytes per second of the slower direction between the host and the device.
//   gemm: uint64 window count, then per window uint64 GEMM count and uint64 elapsed
//         nanoseconds, then the FP32 product of dimension x dimension, row-major.

#include <cublas_v2.h>
#include <cuda_fp16.h>
#include <cuda_runtime.h>

#include <algorithm>
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <memory>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

namespace {

constexpr int kThreadsPerBlock = 256;
constexpr int kPatternBlocks = 4096;
constexpr int kGemmBatch = 8;
constexpr size_t kBytesPerMebibyte = 1 << 20;
constexpr size_t kVramBlockBytes = 256 * kBytesPerMebibyte;
constexpr size_t kCopyBytes = 128 * kBytesPerMebibyte;
constexpr size_t kCorruptWords = 0;
constexpr size_t kLeftoverWords = 1;
constexpr size_t kVramCounters = 2;
constexpr double kNanosecondsPerSecond = 1e9;
constexpr uint64_t kPatternMultiplier = 0x9E3779B97F4A7C15ULL;
constexpr uint64_t kPatternShift = 32;
constexpr double kMillisecondsPerSecond = 1000.0;
constexpr double kNanosecondsPerMillisecond = 1e6;
constexpr int kExitUsage = 2;
constexpr int kExitFailure = 1;
constexpr int kVramArguments = 4;
constexpr int kCopyArguments = 3;
constexpr int kGemmArguments = 5;
constexpr int kDecimalBase = 10;
constexpr int kBitsPerByte = 8;
constexpr const char* kVramCommand = "vram";
constexpr const char* kCopyCommand = "copy";
constexpr const char* kGemmCommand = "gemm";
constexpr const char* kUsage =
    "usage: gpu-gemm vram <reserve-bytes> <seed> | gpu-gemm copy <seconds> | "
    "gpu-gemm gemm <dimension> <seconds> <window-seconds>\n";

struct Window {
  uint64_t iterations;
  uint64_t elapsedNanoseconds;
};

void check(cudaError_t status, const char* operation) {
  if (status != cudaSuccess) {
    throw std::runtime_error(std::string(operation) + ": " + cudaGetErrorString(status));
  }
}

void check(cublasStatus_t status, const char* operation) {
  if (status != CUBLAS_STATUS_SUCCESS) {
    throw std::runtime_error(std::string(operation) + ": " + cublasGetStatusString(status));
  }
}

void readExact(void* destination, size_t bytes) {
  if (std::fread(destination, 1, bytes, stdin) != bytes) {
    throw std::runtime_error("read input");
  }
}

void writeExact(const void* source, size_t bytes) {
  if (std::fwrite(source, 1, bytes, stdout) != bytes) {
    throw std::runtime_error("write output");
  }
}

void writeLittleEndian(uint64_t value) {
  unsigned char encoded[sizeof(value)];
  for (size_t index = 0; index < sizeof(value); ++index) {
    encoded[index] = static_cast<unsigned char>(value >> (index * kBitsPerByte));
  }
  writeExact(encoded, sizeof(encoded));
}

uint64_t parseUnsigned(const char* value) {
  char* end = nullptr;
  const unsigned long long parsed = std::strtoull(value, &end, kDecimalBase);
  if (end == value || *end != '\0') {
    throw std::runtime_error(std::string("invalid number ") + value);
  }
  return parsed;
}

__global__ void widen(const int8_t* source, __half* destination, size_t count) {
  const size_t index = static_cast<size_t>(blockIdx.x) * blockDim.x + threadIdx.x;
  if (index < count) {
    destination[index] = __int2half_rn(source[index]);
  }
}

__device__ uint64_t patternWord(uint64_t seed, uint64_t index) {
  const uint64_t mixed = (seed + index) * kPatternMultiplier;
  return mixed ^ (mixed >> kPatternShift);
}

__global__ void writePattern(uint64_t* words, uint64_t count, uint64_t seed, unsigned long long* leftovers) {
  const uint64_t stride = static_cast<uint64_t>(gridDim.x) * blockDim.x;
  unsigned long long found = 0;
  for (uint64_t index = static_cast<uint64_t>(blockIdx.x) * blockDim.x + threadIdx.x; index < count; index += stride) {
    found += words[index] != 0;
    words[index] = patternWord(seed, index);
  }
  if (found > 0) {
    atomicAdd(leftovers, found);
  }
}

__global__ void countMismatches(const uint64_t* words, uint64_t count, uint64_t seed, unsigned long long* mismatches) {
  const uint64_t stride = static_cast<uint64_t>(gridDim.x) * blockDim.x;
  unsigned long long found = 0;
  for (uint64_t index = static_cast<uint64_t>(blockIdx.x) * blockDim.x + threadIdx.x; index < count; index += stride) {
    found += words[index] != patternWord(seed, index);
  }
  if (found > 0) {
    atomicAdd(mismatches, found);
  }
}

class DeviceBuffer {
 public:
  explicit DeviceBuffer(size_t bytes) { check(cudaMalloc(&data_, bytes), "allocate device memory"); }
  ~DeviceBuffer() { cudaFree(data_); }
  DeviceBuffer(const DeviceBuffer&) = delete;
  DeviceBuffer& operator=(const DeviceBuffer&) = delete;
  template <typename T>
  T* as() const {
    return static_cast<T*>(data_);
  }

 private:
  void* data_ = nullptr;
};

class PinnedBuffer {
 public:
  explicit PinnedBuffer(size_t bytes) { check(cudaMallocHost(&data_, bytes), "allocate pinned memory"); }
  ~PinnedBuffer() { cudaFreeHost(data_); }
  PinnedBuffer(const PinnedBuffer&) = delete;
  PinnedBuffer& operator=(const PinnedBuffer&) = delete;
  void* get() const { return data_; }

 private:
  void* data_ = nullptr;
};

class Event {
 public:
  Event() { check(cudaEventCreate(&event_), "create event"); }
  ~Event() { cudaEventDestroy(event_); }
  Event(const Event&) = delete;
  Event& operator=(const Event&) = delete;
  cudaEvent_t get() const { return event_; }

 private:
  cudaEvent_t event_ = nullptr;
};

class BlasHandle {
 public:
  BlasHandle() { check(cublasCreate(&handle_), "create cuBLAS handle"); }
  ~BlasHandle() { cublasDestroy(handle_); }
  BlasHandle(const BlasHandle&) = delete;
  BlasHandle& operator=(const BlasHandle&) = delete;
  cublasHandle_t get() const { return handle_; }

 private:
  cublasHandle_t handle_ = nullptr;
};

void verifyVram(uint64_t reserveBytes, uint64_t seed) {
  size_t freeBytes = 0;
  size_t totalBytes = 0;
  check(cudaMemGetInfo(&freeBytes, &totalBytes), "query device memory");
  if (freeBytes < reserveBytes + kVramBlockBytes) {
    throw std::runtime_error("the device has no free memory beyond the reserve");
  }
  const size_t blockCount = (freeBytes - static_cast<size_t>(reserveBytes)) / kVramBlockBytes;
  const uint64_t words = kVramBlockBytes / sizeof(uint64_t);
  unsigned long long found[kVramCounters] = {};
  const DeviceBuffer counters(sizeof(found));
  check(cudaMemset(counters.as<void>(), 0, sizeof(found)), "clear the memory counters");
  std::vector<std::unique_ptr<DeviceBuffer>> blocks;
  for (size_t block = 0; block < blockCount; ++block) {
    blocks.push_back(std::make_unique<DeviceBuffer>(kVramBlockBytes));
    writePattern<<<kPatternBlocks, kThreadsPerBlock>>>(blocks.back()->as<uint64_t>(), words, seed + block * words,
                                                      counters.as<unsigned long long>() + kLeftoverWords);
    check(cudaGetLastError(), "write the memory pattern");
  }
  for (size_t block = 0; block < blockCount; ++block) {
    countMismatches<<<kPatternBlocks, kThreadsPerBlock>>>(blocks[block]->as<uint64_t>(), words, seed + block * words,
                                                         counters.as<unsigned long long>() + kCorruptWords);
    check(cudaGetLastError(), "read the memory pattern");
  }
  check(cudaMemcpy(found, counters.as<void>(), sizeof(found), cudaMemcpyDeviceToHost), "copy the memory counters");
  writeLittleEndian(blockCount * kVramBlockBytes);
  writeLittleEndian(found[kCorruptWords]);
  writeLittleEndian(found[kLeftoverWords]);
}

double copyRate(void* destination, const void* source, cudaMemcpyKind direction, uint64_t seconds) {
  const auto start = std::chrono::steady_clock::now();
  const auto deadline = start + std::chrono::seconds(seconds);
  double bytes = 0;
  auto now = start;
  while (now < deadline) {
    check(cudaMemcpy(destination, source, kCopyBytes, direction), "copy between host and device");
    bytes += kCopyBytes;
    now = std::chrono::steady_clock::now();
  }
  return bytes * kNanosecondsPerSecond / std::chrono::duration_cast<std::chrono::nanoseconds>(now - start).count();
}

void measureCopy(uint64_t seconds) {
  if (seconds == 0) {
    throw std::runtime_error("the copy needs a positive duration");
  }
  const PinnedBuffer host(kCopyBytes);
  const DeviceBuffer device(kCopyBytes);
  std::memset(host.get(), 0, kCopyBytes);
  const double toDevice = copyRate(device.as<void>(), host.get(), cudaMemcpyHostToDevice, seconds);
  const double toHost = copyRate(host.get(), device.as<void>(), cudaMemcpyDeviceToHost, seconds);
  writeLittleEndian(static_cast<uint64_t>(std::min(toDevice, toHost)));
}

void uploadMatrix(const std::vector<int8_t>& matrix, const DeviceBuffer& staging, const DeviceBuffer& widened) {
  const size_t count = matrix.size();
  check(cudaMemcpy(staging.as<int8_t>(), matrix.data(), count, cudaMemcpyHostToDevice), "copy matrix");
  const unsigned int blocks = static_cast<unsigned int>((count + kThreadsPerBlock - 1) / kThreadsPerBlock);
  widen<<<blocks, kThreadsPerBlock>>>(staging.as<int8_t>(), widened.as<__half>(), count);
  check(cudaGetLastError(), "widen matrix");
}

template <typename Gemm>
std::vector<Window> timeWindows(const Gemm& gemm, uint64_t windowCount, uint64_t windowSeconds) {
  const float windowMilliseconds = static_cast<float>(windowSeconds * kMillisecondsPerSecond);
  Event first;
  Event second;
  cudaEvent_t windowStart = first.get();
  cudaEvent_t batchEnd = second.get();
  std::vector<Window> windows;
  windows.reserve(windowCount);
  check(cudaEventRecord(windowStart), "record window start");
  while (windows.size() < windowCount) {
    uint64_t iterations = 0;
    float elapsedMilliseconds = 0.0F;
    while (elapsedMilliseconds < windowMilliseconds) {
      for (int batch = 0; batch < kGemmBatch; ++batch) {
        gemm();
      }
      iterations += kGemmBatch;
      check(cudaEventRecord(batchEnd), "record batch end");
      check(cudaEventSynchronize(batchEnd), "synchronize batch end");
      check(cudaEventElapsedTime(&elapsedMilliseconds, windowStart, batchEnd), "measure window");
    }
    windows.push_back({iterations, static_cast<uint64_t>(elapsedMilliseconds * kNanosecondsPerMillisecond)});
    std::swap(windowStart, batchEnd);
  }
  return windows;
}

void multiply(uint64_t dimension, uint64_t seconds, uint64_t windowSeconds) {
  if (windowSeconds == 0 || seconds < windowSeconds) {
    throw std::runtime_error("the GEMM run needs a positive window no longer than the run");
  }
  const size_t count = static_cast<size_t>(dimension * dimension);
  std::vector<int8_t> left(count);
  std::vector<int8_t> right(count);
  readExact(left.data(), count);
  readExact(right.data(), count);
  DeviceBuffer staging(count);
  DeviceBuffer leftHalf(count * sizeof(__half));
  DeviceBuffer rightHalf(count * sizeof(__half));
  DeviceBuffer product(count * sizeof(float));
  uploadMatrix(left, staging, leftHalf);
  uploadMatrix(right, staging, rightHalf);
  BlasHandle handle;
  const int size = static_cast<int>(dimension);
  const float alpha = 1.0F;
  const float beta = 0.0F;
  auto gemm = [&]() {
    check(cublasGemmEx(handle.get(), CUBLAS_OP_N, CUBLAS_OP_N, size, size, size, &alpha, rightHalf.as<__half>(),
                       CUDA_R_16F, size, leftHalf.as<__half>(), CUDA_R_16F, size, &beta, product.as<float>(),
                       CUDA_R_32F, size, CUBLAS_COMPUTE_32F, CUBLAS_GEMM_DEFAULT),
          "multiply");
  };
  gemm();
  check(cudaDeviceSynchronize(), "warm up");
  const std::vector<Window> windows = timeWindows(gemm, seconds / windowSeconds, windowSeconds);
  std::vector<float> rows(count);
  check(cudaMemcpy(rows.data(), product.as<float>(), count * sizeof(float), cudaMemcpyDeviceToHost), "copy product");
  writeLittleEndian(windows.size());
  for (const Window& window : windows) {
    writeLittleEndian(window.iterations);
    writeLittleEndian(window.elapsedNanoseconds);
  }
  writeExact(rows.data(), count * sizeof(float));
}

}

int main(int argc, char** argv) {
  try {
    if (argc == kVramArguments && std::strcmp(argv[1], kVramCommand) == 0) {
      verifyVram(parseUnsigned(argv[2]), parseUnsigned(argv[3]));
    } else if (argc == kCopyArguments && std::strcmp(argv[1], kCopyCommand) == 0) {
      measureCopy(parseUnsigned(argv[2]));
    } else if (argc == kGemmArguments && std::strcmp(argv[1], kGemmCommand) == 0) {
      multiply(parseUnsigned(argv[2]), parseUnsigned(argv[3]), parseUnsigned(argv[4]));
    } else {
      std::fputs(kUsage, stderr);
      return kExitUsage;
    }
    if (std::fflush(stdout) != 0) {
      throw std::runtime_error("flush output");
    }
  } catch (const std::exception& failure) {
    std::fprintf(stderr, "gpu-gemm: %s\n", failure.what());
    return kExitFailure;
  }
  return 0;
}
