// File utility functions for the enhanced MCP Postman server

import { promises as fs } from 'fs';
import { join, dirname, basename, extname, resolve, relative } from 'path';

/**
 * Ensure directory exists, create if it doesn't
 */
export async function ensureDirectoryExists(dirPath: string): Promise<void> {
  try {
    await fs.access(dirPath);
  } catch {
    await fs.mkdir(dirPath, { recursive: true });
  }
}

/**
 * Check if file exists
 */
export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Check if directory exists
 */
export async function directoryExists(dirPath: string): Promise<boolean> {
  try {
    const stat = await fs.stat(dirPath);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

/**
 * Create file with content
 */
export async function createFile(filePath: string, content: string): Promise<void> {
  await ensureDirectoryExists(dirname(filePath));
  await fs.writeFile(filePath, content, 'utf8');
}

/**
 * Read file content
 */
export async function readFile(filePath: string): Promise<string> {
  return await fs.readFile(filePath, 'utf8');
}

/**
 * Read file content as JSON
 */
export async function readJsonFile<T = unknown>(filePath: string): Promise<T> {
  const content = await readFile(filePath);
  return JSON.parse(content) as T;
}

/**
 * Write JSON content to file
 */
export async function writeJsonFile(filePath: string, data: unknown): Promise<void> {
  const content = JSON.stringify(data, null, 2);
  await createFile(filePath, content);
}

/**
 * Append content to file
 */
export async function appendToFile(filePath: string, content: string): Promise<void> {
  await ensureDirectoryExists(dirname(filePath));
  await fs.appendFile(filePath, content, 'utf8');
}

/**
 * Delete file
 */
export async function deleteFile(filePath: string): Promise<void> {
  try {
    await fs.unlink(filePath);
  } catch (error) {
    // File might not exist, ignore error
  }
}

/**
 * Copy file
 */
export async function copyFile(sourcePath: string, destPath: string): Promise<void> {
  await ensureDirectoryExists(dirname(destPath));
  await fs.copyFile(sourcePath, destPath);
}

/**
 * Move file
 */
export async function moveFile(sourcePath: string, destPath: string): Promise<void> {
  await ensureDirectoryExists(dirname(destPath));
  await fs.rename(sourcePath, destPath);
}

/**
 * List files in directory
 */
export async function listFiles(dirPath: string, pattern?: RegExp): Promise<string[]> {
  const files = await fs.readdir(dirPath);
  
  if (!pattern) {
    return files;
  }
  
  return files.filter(file => pattern.test(file));
}

/**
 * List files recursively
 */
export async function listFilesRecursive(dirPath: string, pattern?: RegExp): Promise<string[]> {
  const files: string[] = [];
  
  async function scanDirectory(currentPath: string): Promise<void> {
    const items = await fs.readdir(currentPath);
    
    for (const item of items) {
      const fullPath = join(currentPath, item);
      const stat = await fs.stat(fullPath);
      
      if (stat.isDirectory()) {
        await scanDirectory(fullPath);
      } else if (stat.isFile()) {
        if (!pattern || pattern.test(item)) {
          files.push(fullPath);
        }
      }
    }
  }
  
  await scanDirectory(dirPath);
  return files;
}

/**
 * Get file size in bytes
 */
export async function getFileSize(filePath: string): Promise<number> {
  const stat = await fs.stat(filePath);
  return stat.size;
}

/**
 * Get file modification time
 */
export async function getFileModifiedTime(filePath: string): Promise<Date> {
  const stat = await fs.stat(filePath);
  return stat.mtime;
}

/**
 * Get file creation time
 */
export async function getFileCreatedTime(filePath: string): Promise<Date> {
  const stat = await fs.stat(filePath);
  return stat.birthtime;
}

/**
 * Create backup of file
 */
export async function createBackup(filePath: string, backupDir?: string): Promise<string> {
  const backupDirectory = backupDir || join(dirname(filePath), 'backups');
  await ensureDirectoryExists(backupDirectory);
  
  const fileName = basename(filePath);
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = join(backupDirectory, `${fileName}.${timestamp}.backup`);
  
  await copyFile(filePath, backupPath);
  return backupPath;
}

/**
 * Restore file from backup
 */
export async function restoreFromBackup(backupPath: string, originalPath: string): Promise<void> {
  if (!(await fileExists(backupPath))) {
    throw new Error(`Backup file not found: ${backupPath}`);
  }
  
  await copyFile(backupPath, originalPath);
}

/**
 * Get file extension
 */
export function getFileExtension(filePath: string): string {
  return extname(filePath).toLowerCase();
}

/**
 * Check if file has specific extension
 */
export function hasFileExtension(filePath: string, extensions: string[]): boolean {
  const ext = getFileExtension(filePath);
  return extensions.includes(ext);
}

/**
 * Generate unique filename
 */
export function generateUniqueFilename(
  basePath: string,
  filename: string,
  extension?: string
): string {
  const dir = dirname(basePath);
  const name = basename(filename, extension || getFileExtension(filename));
  const ext = extension || getFileExtension(filename);
  
  let counter = 1;
  let uniquePath = join(dir, `${name}${ext}`);
  
  while (fileExists(uniquePath)) {
    uniquePath = join(dir, `${name}_${counter}${ext}`);
    counter++;
  }
  
  return uniquePath;
}

/**
 * Clean up old files
 */
export async function cleanupOldFiles(
  dirPath: string,
  maxAgeMs: number,
  pattern?: RegExp
): Promise<number> {
  const now = Date.now();
  const files = await listFiles(dirPath, pattern);
  let deletedCount = 0;
  
  for (const file of files) {
    const filePath = join(dirPath, file);
    const stat = await fs.stat(filePath);
    
    if (now - stat.mtime.getTime() > maxAgeMs) {
      await deleteFile(filePath);
      deletedCount++;
    }
  }
  
  return deletedCount;
}

/**
 * Create directory structure
 */
export async function createDirectoryStructure(paths: string[]): Promise<void> {
  for (const path of paths) {
    await ensureDirectoryExists(path);
  }
}

/**
 * Get relative path from base directory
 */
export function getRelativePath(basePath: string, targetPath: string): string {
  return relative(basePath, targetPath);
}

/**
 * Resolve path relative to base directory
 */
export function resolvePath(basePath: string, relativePath: string): string {
  return resolve(basePath, relativePath);
}

/**
 * Normalize file path (resolve . and ..)
 */
export function normalizePath(filePath: string): string {
  return resolve(filePath);
}

/**
 * Check if path is absolute
 */
export function isAbsolutePath(filePath: string): boolean {
  return resolve(filePath) === filePath;
}

/**
 * Get file info object
 */
export async function getFileInfo(filePath: string): Promise<{
  exists: boolean;
  size: number;
  modified: Date;
  created: Date;
  isDirectory: boolean;
  isFile: boolean;
}> {
  try {
    const stat = await fs.stat(filePath);
    return {
      exists: true,
      size: stat.size,
      modified: stat.mtime,
      created: stat.birthtime,
      isDirectory: stat.isDirectory(),
      isFile: stat.isFile()
    };
  } catch {
    return {
      exists: false,
      size: 0,
      modified: new Date(0),
      created: new Date(0),
      isDirectory: false,
      isFile: false
    };
  }
}
