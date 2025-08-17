#!/usr/bin/env node

/**
 * CPU Monitoring Demo
 * Demonstrates the enhanced CPU monitoring capabilities using systeminformation library
 */

import { calculateCpuUsage, getDetailedCpuInfo, getCpuLoadAverages } from '../utils/performance-utils.js';

async function demonstrateCpuMonitoring() {
  console.log('🔍 CPU Monitoring Demo\n');

  try {
    // Get current CPU usage
    console.log('📊 Current CPU Usage:');
    const cpuUsage = await calculateCpuUsage();
    console.log(`  • Usage: ${cpuUsage.usage}%`);
    console.log(`  • Load: ${cpuUsage.load}%`);
    console.log(`  • Cores: ${cpuUsage.cores}`);
    if (cpuUsage.speed) {
      console.log(`  • Speed: ${cpuUsage.speed} MHz`);
    }
    console.log();

    // Get detailed CPU information
    console.log('💻 Detailed CPU Information:');
    const cpuInfo = await getDetailedCpuInfo();
    console.log(`  • Manufacturer: ${cpuInfo.manufacturer}`);
    console.log(`  • Brand: ${cpuInfo.brand}`);
    console.log(`  • Physical Cores: ${cpuInfo.physicalCores}`);
    console.log(`  • Logical Cores: ${cpuInfo.cores}`);
    console.log(`  • Current Speed: ${cpuInfo.speed} MHz`);
    console.log(`  • Max Speed: ${cpuInfo.speedMax} MHz`);
    console.log(`  • Cache L1d: ${cpuInfo.cache.l1d} KB`);
    console.log(`  • Cache L1i: ${cpuInfo.cache.l1i} KB`);
    console.log(`  • Cache L2: ${cpuInfo.cache.l2} KB`);
    console.log(`  • Cache L3: ${cpuInfo.cache.l3} KB`);
    console.log();

    // Get CPU load averages
    console.log('📈 CPU Load Averages:');
    const loadAverages = await getCpuLoadAverages();
    console.log(`  • 1-minute average: ${loadAverages.load1}`);
    console.log(`  • 5-minute average: ${loadAverages.load5}`);
    console.log(`  • 15-minute average: ${loadAverages.load15}`);
    console.log();

    // Monitor CPU usage over time
    console.log('⏱️  Monitoring CPU usage over 10 seconds...');
    for (let i = 0; i < 10; i++) {
      const usage = await calculateCpuUsage();
      const timestamp = new Date().toLocaleTimeString();
      console.log(`  [${timestamp}] CPU Usage: ${usage.usage}%`);
      
      if (i < 9) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    console.log('\n✅ CPU monitoring demo completed successfully!');

  } catch (error) {
    console.error('❌ Error during CPU monitoring demo:', error);
  }
}

// Run the demo if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  demonstrateCpuMonitoring();
}

export { demonstrateCpuMonitoring };

