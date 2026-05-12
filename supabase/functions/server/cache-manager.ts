import * as kv from './kv_store.tsx';

export interface CacheEntry {
  key: string;
  value: any;
  ttl: number; // Time to live in seconds
  createdAt: Date;
  expiresAt: Date;
  hits: number;
  size: number; // Approximate size in bytes
}

export interface CacheStats {
  totalKeys: number;
  totalSize: number;
  hitRate: number;
  missRate: number;
  evictions: number;
}

export class CacheManager {
  private stats = {
    hits: 0,
    misses: 0,
    evictions: 0,
  };

  async set(key: string, value: any, ttl: number = 3600): Promise<void> {
    const entry: CacheEntry = {
      key,
      value,
      ttl,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + ttl * 1000),
      hits: 0,
      size: JSON.stringify(value).length,
    };

    await kv.set(`cache:${key}`, entry);
  }

  async get<T = any>(key: string): Promise<T | null> {
    const entry = await kv.get(`cache:${key}`) as CacheEntry;

    if (!entry) {
      this.stats.misses++;
      return null;
    }

    // Check if expired
    if (new Date() > new Date(entry.expiresAt)) {
      await this.delete(key);
      this.stats.misses++;
      return null;
    }

    // Update hit count
    entry.hits++;
    await kv.set(`cache:${key}`, entry);
    this.stats.hits++;

    return entry.value as T;
  }

  async delete(key: string): Promise<void> {
    await kv.del(`cache:${key}`);
  }

  async clear(): Promise<void> {
    const entries = await kv.getByPrefix('cache:');
    for (const entry of entries) {
      await kv.del(`cache:${entry.key}`);
    }
  }

  async getStats(): Promise<CacheStats> {
    const entries = await kv.getByPrefix('cache:');
    const totalSize = entries.reduce((sum: number, entry: CacheEntry) => sum + entry.size, 0);
    const total = this.stats.hits + this.stats.misses;

    return {
      totalKeys: entries.length,
      totalSize,
      hitRate: total > 0 ? this.stats.hits / total : 0,
      missRate: total > 0 ? this.stats.misses / total : 0,
      evictions: this.stats.evictions,
    };
  }

  async cleanup(): Promise<number> {
    const entries = await kv.getByPrefix('cache:');
    let removed = 0;

    for (const entry of entries) {
      if (new Date() > new Date(entry.expiresAt)) {
        await kv.del(`cache:${entry.key}`);
        removed++;
        this.stats.evictions++;
      }
    }

    return removed;
  }

  // LRU eviction when cache is full
  async evictLRU(maxSize: number): Promise<number> {
    const entries = await kv.getByPrefix('cache:');
    
    // Sort by hits (least recently used first)
    entries.sort((a: CacheEntry, b: CacheEntry) => a.hits - b.hits);

    let currentSize = entries.reduce((sum: number, entry: CacheEntry) => sum + entry.size, 0);
    let removed = 0;

    for (const entry of entries) {
      if (currentSize <= maxSize) break;

      await kv.del(`cache:${entry.key}`);
      currentSize -= entry.size;
      removed++;
      this.stats.evictions++;
    }

    return removed;
  }
}

// Query result cache with automatic invalidation
export class QueryCache {
  private cache = new CacheManager();

  async cacheQuery(query: string, result: any, ttl: number = 300): Promise<void> {
    const key = this.hashQuery(query);
    await this.cache.set(key, result, ttl);
  }

  async getCachedQuery<T = any>(query: string): Promise<T | null> {
    const key = this.hashQuery(query);
    return await this.cache.get<T>(key);
  }

  async invalidateTable(tableName: string): Promise<void> {
    // Invalidate all queries that reference this table
    const entries = await kv.getByPrefix('cache:');
    
    for (const entry of entries) {
      if (entry.key.includes(tableName.toLowerCase())) {
        await this.cache.delete(entry.key);
      }
    }
  }

  private hashQuery(query: string): string {
    // Simple hash function (use a proper hash in production)
    const normalized = query.toLowerCase().replace(/\s+/g, ' ').trim();
    let hash = 0;
    for (let i = 0; i < normalized.length; i++) {
      const char = normalized.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return `query_${Math.abs(hash)}`;
  }

  async getStats(): Promise<CacheStats> {
    return await this.cache.getStats();
  }
}

// Materialized view manager
export interface MaterializedView {
  id: string;
  name: string;
  query: string;
  refreshInterval: number; // seconds
  lastRefresh?: Date;
  nextRefresh?: Date;
  enabled: boolean;
  createdAt: Date;
}

export class MaterializedViewManager {
  async createView(
    name: string,
    query: string,
    refreshInterval: number = 3600
  ): Promise<MaterializedView> {
    const view: MaterializedView = {
      id: Date.now().toString(),
      name,
      query,
      refreshInterval,
      enabled: true,
      createdAt: new Date(),
      nextRefresh: new Date(Date.now() + refreshInterval * 1000),
    };

    await kv.set(`matview:${view.id}`, view);
    
    // Initial refresh
    await this.refreshView(view.id);

    return view;
  }

  async refreshView(viewId: string): Promise<void> {
    const view = await kv.get(`matview:${viewId}`) as MaterializedView;
    if (!view) return;

    try {
      // Execute query and cache result
      // In production, this would execute against the actual database
      const result = { /* query result */ };
      
      await kv.set(`matview_data:${viewId}`, result);
      
      view.lastRefresh = new Date();
      view.nextRefresh = new Date(Date.now() + view.refreshInterval * 1000);
      await kv.set(`matview:${viewId}`, view);
    } catch (error) {
      console.error(`Failed to refresh materialized view ${viewId}:`, error);
    }
  }

  async getViewData(viewId: string): Promise<any> {
    return await kv.get(`matview_data:${viewId}`);
  }

  async listViews(): Promise<MaterializedView[]> {
    return await kv.getByPrefix('matview:');
  }

  async deleteView(viewId: string): Promise<void> {
    await kv.del(`matview:${viewId}`);
    await kv.del(`matview_data:${viewId}`);
  }

  // Background job to refresh views
  async refreshAllDue(): Promise<void> {
    const views = await this.listViews();
    const now = new Date();

    for (const view of views) {
      if (view.enabled && view.nextRefresh && new Date(view.nextRefresh) <= now) {
        await this.refreshView(view.id);
      }
    }
  }
}

// Performance monitoring
export interface PerformanceMetric {
  queryId: string;
  duration: number;
  rowCount: number;
  cacheHit: boolean;
  timestamp: Date;
}

export class PerformanceMonitor {
  async recordQuery(
    queryId: string,
    duration: number,
    rowCount: number,
    cacheHit: boolean
  ): Promise<void> {
    const metric: PerformanceMetric = {
      queryId,
      duration,
      rowCount,
      cacheHit,
      timestamp: new Date(),
    };

    await kv.set(`perf:${Date.now()}`, metric);
  }

  async getSlowQueries(threshold: number = 1000, limit: number = 100): Promise<PerformanceMetric[]> {
    const metrics = await kv.getByPrefix('perf:');
    
    return metrics
      .filter((m: PerformanceMetric) => m.duration > threshold)
      .sort((a: PerformanceMetric, b: PerformanceMetric) => b.duration - a.duration)
      .slice(0, limit);
  }

  async getAverageQueryTime(hours: number = 24): Promise<number> {
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
    const metrics = await kv.getByPrefix('perf:');
    
    const recent = metrics.filter((m: PerformanceMetric) => 
      new Date(m.timestamp) > cutoff
    );

    if (recent.length === 0) return 0;

    const totalDuration = recent.reduce((sum: number, m: PerformanceMetric) => sum + m.duration, 0);
    return totalDuration / recent.length;
  }

  async getCacheHitRate(hours: number = 24): Promise<number> {
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
    const metrics = await kv.getByPrefix('perf:');
    
    const recent = metrics.filter((m: PerformanceMetric) => 
      new Date(m.timestamp) > cutoff
    );

    if (recent.length === 0) return 0;

    const hits = recent.filter((m: PerformanceMetric) => m.cacheHit).length;
    return hits / recent.length;
  }
}

// Schedule background jobs
export async function runCacheCleanup() {
  const cache = new CacheManager();
  const removed = await cache.cleanup();
  console.log(`Cache cleanup: removed ${removed} expired entries`);
}

export async function runMaterializedViewRefresh() {
  const manager = new MaterializedViewManager();
  await manager.refreshAllDue();
  console.log('Materialized views refreshed');
}
