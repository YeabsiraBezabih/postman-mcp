# CPU Monitoring with systeminformation Library

This project now includes enhanced CPU monitoring capabilities using the `systeminformation` library, providing real-time and detailed CPU performance metrics.

## Features

### 🔍 Real-time CPU Usage Monitoring
- **Current CPU Usage**: Real-time percentage of CPU utilization
- **CPU Load**: Current system load average
- **Core Information**: Number of logical and physical CPU cores
- **CPU Speed**: Current and maximum CPU frequency
- **Temperature Monitoring**: CPU temperature (when available)

### 💻 Detailed CPU Information
- **Manufacturer Details**: CPU brand and manufacturer information
- **Cache Information**: L1, L2, and L3 cache sizes
- **Architecture Details**: Physical vs logical core counts
- **Performance Specs**: Current and maximum operating speeds

### 📈 Load Average Monitoring
- **1-minute average**: Short-term load average
- **5-minute average**: Medium-term load average  
- **15-minute average**: Long-term load average

## Installation

The `systeminformation` library is already installed:

```bash
npm install systeminformation
```

## Usage

### Basic CPU Usage Monitoring

```typescript
import { calculateCpuUsage } from './src/utils/performance-utils.js';

// Get current CPU usage
const cpuInfo = await calculateCpuUsage();
console.log(`CPU Usage: ${cpuInfo.usage}%`);
console.log(`CPU Cores: ${cpuInfo.cores}`);
```

### Detailed CPU Information

```typescript
import { getDetailedCpuInfo } from './src/utils/performance-utils.js';

// Get comprehensive CPU details
const cpuDetails = await getDetailedCpuInfo();
console.log(`CPU: ${cpuDetails.manufacturer} ${cpuDetails.brand}`);
console.log(`Cores: ${cpuDetails.cores} (${cpuDetails.physicalCores} physical)`);
console.log(`Speed: ${cpuDetails.speed} MHz / ${cpuDetails.speedMax} MHz`);
```

### Load Average Monitoring

```typescript
import { getCpuLoadAverages } from './src/utils/performance-utils.js';

// Get system load averages
const loadAverages = await getCpuLoadAverages();
console.log(`Load 1m: ${loadAverages.load1}`);
console.log(`Load 5m: ${loadAverages.load5}`);
console.log(`Load 15m: ${loadAverages.load15}`);
```

## API Reference

### `calculateCpuUsage()`

Returns current CPU usage information.

**Returns:** `Promise<{ usage: number; load: number; cores: number; temperature?: number; speed?: number; }>`

- `usage`: Current CPU usage percentage (0-100)
- `load`: Current system load
- `cores`: Number of CPU cores
- `temperature`: CPU temperature in Celsius (if available)
- `speed`: Current CPU speed in MHz (if available)

### `getDetailedCpuInfo()`

Returns comprehensive CPU hardware information.

**Returns:** `Promise<{ manufacturer: string; brand: string; physicalCores: number; cores: number; speed: number; speedMax: number; cache: { l1d: number; l1i: number; l2: number; l3: number; }; }>`

### `getCpuLoadAverages()`

Returns system load averages over different time periods.

**Returns:** `Promise<{ load1: number; load5: number; load15: number; }>`

## Fallback Behavior

The implementation includes fallback mechanisms:

1. **Primary**: Uses `systeminformation` library for accurate metrics
2. **Fallback**: Falls back to Node.js `process.cpuUsage()` if systeminformation fails
3. **Error Handling**: Graceful error handling with meaningful error messages

## Demo Script

Run the included demo script to see all features in action:

```bash
# Compile TypeScript first
npx tsc src/examples/cpu-monitoring-demo.ts

# Run the demo
node src/examples/cpu-monitoring-demo.js
```

## Testing

The CPU monitoring functions are thoroughly tested:

```bash
npm test
```

Tests cover:
- ✅ Basic CPU usage calculation
- ✅ Detailed CPU information retrieval
- ✅ Load average monitoring
- ✅ Error handling and fallback scenarios
- ✅ Async operation handling

## Performance Considerations

- **Async Operations**: All CPU monitoring functions are asynchronous
- **Efficient**: Uses native system calls through systeminformation library
- **Non-blocking**: CPU monitoring doesn't block the main thread
- **Caching**: systeminformation library includes internal caching for efficiency

## Platform Support

The `systeminformation` library supports:
- ✅ Windows (Windows 10/11, Server)
- ✅ macOS (10.12+)
- ✅ Linux (various distributions)
- ✅ FreeBSD
- ✅ OpenBSD

## Error Handling

All functions include comprehensive error handling:

```typescript
try {
  const cpuInfo = await calculateCpuUsage();
  // Use cpuInfo
} catch (error) {
  console.error('CPU monitoring failed:', error.message);
  // Handle error gracefully
}
```

## Future Enhancements

Potential improvements for future versions:
- **Historical Data**: Store and analyze CPU usage over time
- **Alerts**: Configure thresholds and alerts for high CPU usage
- **Graphing**: Visual representation of CPU metrics
- **Process-level Monitoring**: Monitor specific process CPU usage
- **Power Management**: CPU power state and frequency scaling information

## Contributing

When contributing to CPU monitoring features:
1. Ensure cross-platform compatibility
2. Include comprehensive error handling
3. Add appropriate tests for new functionality
4. Update documentation for new features
5. Consider performance impact of new monitoring features

