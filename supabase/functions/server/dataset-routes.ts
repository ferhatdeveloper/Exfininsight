import { Hono } from 'npm:hono';
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as kv from './kv_store.tsx';

const datasetRoutes = new Hono();

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
);

/**
 * Get all datasets for user/tenant
 */
datasetRoutes.get('/list', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const tenantId = user.user_metadata?.tenant_id || 'default';

    // KV'den dataset'leri çek
    const datasetKeys = await kv.getByPrefix(`dataset:${tenantId}:`);
    const datasets = datasetKeys.map((item) => JSON.parse(item.value));

    // Usage count'ları ekle (chart'lardan)
    for (const dataset of datasets) {
      const usageKeys = await kv.getByPrefix(`chart:${tenantId}:`);
      const charts = usageKeys.map((item) => JSON.parse(item.value));
      dataset.usage_count = charts.filter((chart: any) => chart.dataset_id === dataset.id).length;
    }

    return c.json({
      success: true,
      datasets: datasets.sort((a: any, b: any) => 
        new Date(b.modified_date).getTime() - new Date(a.modified_date).getTime()
      ),
      total: datasets.length,
    });
  } catch (error: any) {
    console.error('Dataset list error:', error);
    return c.json({ error: error.message }, 500);
  }
});

/**
 * Get single dataset by ID
 */
datasetRoutes.get('/:id', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const datasetId = c.req.param('id');
    const tenantId = user.user_metadata?.tenant_id || 'default';

    const datasetKey = `dataset:${tenantId}:${datasetId}`;
    const datasetData = await kv.get(datasetKey);

    if (!datasetData) {
      return c.json({ error: 'Dataset not found' }, 404);
    }

    const dataset = JSON.parse(datasetData);

    // Metadata'yı zenginleştir
    const enrichedDataset = await enrichDatasetMetadata(dataset, tenantId);

    return c.json({
      success: true,
      dataset: enrichedDataset,
    });
  } catch (error: any) {
    console.error('Dataset get error:', error);
    return c.json({ error: error.message }, 500);
  }
});

/**
 * Create new dataset
 */
datasetRoutes.post('/create', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const body = await c.req.json();
    const { name, type, database, schema, table_name, sql_query, description } = body;

    if (!name || !type || !database) {
      return c.json({ error: 'Missing required fields' }, 400);
    }

    if (type === 'physical' && !table_name) {
      return c.json({ error: 'table_name required for physical datasets' }, 400);
    }

    if (type === 'virtual' && !sql_query) {
      return c.json({ error: 'sql_query required for virtual datasets' }, 400);
    }

    const tenantId = user.user_metadata?.tenant_id || 'default';
    const datasetId = `ds_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Dataset nesnesini oluştur
    const dataset = {
      id: datasetId,
      name,
      type,
      database,
      schema,
      table_name: type === 'physical' ? table_name : undefined,
      sql_query: type === 'virtual' ? sql_query : undefined,
      description,
      columns: [],
      metrics: [],
      certified: false,
      owner: user.email,
      owner_id: user.id,
      tenant_id: tenantId,
      created_date: new Date().toISOString(),
      modified_date: new Date().toISOString(),
      usage_count: 0,
    };

    // Kolon bilgilerini al (introspection)
    try {
      dataset.columns = await introspectDatasetColumns(dataset);
    } catch (error) {
      console.error('Column introspection error:', error);
      // Hata olsa bile dataset'i oluştur, kolonlar sonra eklenebilir
    }

    // KV'ye kaydet
    const datasetKey = `dataset:${tenantId}:${datasetId}`;
    await kv.set(datasetKey, JSON.stringify(dataset));

    console.log(`Dataset created: ${name} by ${user.email}`);

    return c.json({
      success: true,
      dataset,
      message: 'Dataset created successfully',
    });
  } catch (error: any) {
    console.error('Dataset creation error:', error);
    return c.json({ error: error.message }, 500);
  }
});

/**
 * Update dataset
 */
datasetRoutes.put('/:id', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const datasetId = c.req.param('id');
    const tenantId = user.user_metadata?.tenant_id || 'default';
    const body = await c.req.json();

    const datasetKey = `dataset:${tenantId}:${datasetId}`;
    const existingData = await kv.get(datasetKey);

    if (!existingData) {
      return c.json({ error: 'Dataset not found' }, 404);
    }

    const existingDataset = JSON.parse(existingData);

    // Update edilebilir alanlar
    const updatedDataset = {
      ...existingDataset,
      name: body.name || existingDataset.name,
      description: body.description !== undefined ? body.description : existingDataset.description,
      sql_query: body.sql_query || existingDataset.sql_query,
      metrics: body.metrics || existingDataset.metrics,
      columns: body.columns || existingDataset.columns,
      certified: body.certified !== undefined ? body.certified : existingDataset.certified,
      modified_date: new Date().toISOString(),
    };

    await kv.set(datasetKey, JSON.stringify(updatedDataset));

    return c.json({
      success: true,
      dataset: updatedDataset,
      message: 'Dataset updated successfully',
    });
  } catch (error: any) {
    console.error('Dataset update error:', error);
    return c.json({ error: error.message }, 500);
  }
});

/**
 * Delete dataset
 */
datasetRoutes.delete('/:id', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const datasetId = c.req.param('id');
    const tenantId = user.user_metadata?.tenant_id || 'default';

    // Dataset'in kullanımda olup olmadığını kontrol et
    const usageKeys = await kv.getByPrefix(`chart:${tenantId}:`);
    const charts = usageKeys.map((item) => JSON.parse(item.value));
    const usedInCharts = charts.filter((chart: any) => chart.dataset_id === datasetId);

    if (usedInCharts.length > 0) {
      return c.json(
        {
          error: 'Dataset is being used',
          message: `Bu dataset ${usedInCharts.length} chart'ta kullanılıyor. Önce chart'ları silmelisiniz.`,
          charts: usedInCharts.map((c: any) => ({ id: c.id, name: c.name })),
        },
        400
      );
    }

    const datasetKey = `dataset:${tenantId}:${datasetId}`;
    await kv.del(datasetKey);

    console.log(`Dataset deleted: ${datasetId} by ${user.email}`);

    return c.json({
      success: true,
      message: 'Dataset deleted successfully',
    });
  } catch (error: any) {
    console.error('Dataset delete error:', error);
    return c.json({ error: error.message }, 500);
  }
});

/**
 * Duplicate dataset
 */
datasetRoutes.post('/:id/duplicate', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const datasetId = c.req.param('id');
    const tenantId = user.user_metadata?.tenant_id || 'default';

    const datasetKey = `dataset:${tenantId}:${datasetId}`;
    const existingData = await kv.get(datasetKey);

    if (!existingData) {
      return c.json({ error: 'Dataset not found' }, 404);
    }

    const existingDataset = JSON.parse(existingData);
    const newDatasetId = `ds_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const newDataset = {
      ...existingDataset,
      id: newDatasetId,
      name: `${existingDataset.name}_copy`,
      owner: user.email,
      owner_id: user.id,
      certified: false,
      created_date: new Date().toISOString(),
      modified_date: new Date().toISOString(),
      usage_count: 0,
    };

    const newDatasetKey = `dataset:${tenantId}:${newDatasetId}`;
    await kv.set(newDatasetKey, JSON.stringify(newDataset));

    return c.json({
      success: true,
      dataset: newDataset,
      message: 'Dataset duplicated successfully',
    });
  } catch (error: any) {
    console.error('Dataset duplication error:', error);
    return c.json({ error: error.message }, 500);
  }
});

/**
 * Add/update metric
 */
datasetRoutes.post('/:id/metrics', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const datasetId = c.req.param('id');
    const tenantId = user.user_metadata?.tenant_id || 'default';
    const body = await c.req.json();
    const { name, expression, description, format } = body;

    if (!name || !expression) {
      return c.json({ error: 'name and expression required' }, 400);
    }

    const datasetKey = `dataset:${tenantId}:${datasetId}`;
    const existingData = await kv.get(datasetKey);

    if (!existingData) {
      return c.json({ error: 'Dataset not found' }, 404);
    }

    const dataset = JSON.parse(existingData);

    // Metrik ekle veya güncelle
    const metricIndex = dataset.metrics.findIndex((m: any) => m.name === name);
    const newMetric = { name, expression, description, format };

    if (metricIndex >= 0) {
      dataset.metrics[metricIndex] = newMetric;
    } else {
      dataset.metrics.push(newMetric);
    }

    dataset.modified_date = new Date().toISOString();

    await kv.set(datasetKey, JSON.stringify(dataset));

    return c.json({
      success: true,
      metric: newMetric,
      message: 'Metric saved successfully',
    });
  } catch (error: any) {
    console.error('Metric save error:', error);
    return c.json({ error: error.message }, 500);
  }
});

/**
 * Preview dataset data
 */
datasetRoutes.post('/:id/preview', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const datasetId = c.req.param('id');
    const tenantId = user.user_metadata?.tenant_id || 'default';
    const body = await c.req.json();
    const limit = body.limit || 100;

    const datasetKey = `dataset:${tenantId}:${datasetId}`;
    const datasetData = await kv.get(datasetKey);

    if (!datasetData) {
      return c.json({ error: 'Dataset not found' }, 404);
    }

    const dataset = JSON.parse(datasetData);

    // TODO: Gerçek veri çekme implementasyonu
    // Bu fonksiyon database-routes.ts'deki executeQuery ile entegre edilecek

    // Mock preview data
    const previewData = {
      columns: dataset.columns.map((col: any) => col.name),
      rows: Array.from({ length: Math.min(limit, 10) }, (_, i) => {
        const row: any = {};
        dataset.columns.forEach((col: any) => {
          row[col.name] = `Sample ${i + 1}`;
        });
        return row;
      }),
      rowCount: Math.min(limit, 10),
    };

    return c.json({
      success: true,
      preview: previewData,
    });
  } catch (error: any) {
    console.error('Dataset preview error:', error);
    return c.json({ error: error.message }, 500);
  }
});

/**
 * Get dataset usage (which charts use this dataset)
 */
datasetRoutes.get('/:id/usage', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const datasetId = c.req.param('id');
    const tenantId = user.user_metadata?.tenant_id || 'default';

    // Chart'ları bul
    const chartKeys = await kv.getByPrefix(`chart:${tenantId}:`);
    const charts = chartKeys
      .map((item) => JSON.parse(item.value))
      .filter((chart: any) => chart.dataset_id === datasetId);

    // Dashboard'ları bul
    const dashboardKeys = await kv.getByPrefix(`dashboard:${tenantId}:`);
    const dashboards = dashboardKeys
      .map((item) => JSON.parse(item.value))
      .filter((dashboard: any) =>
        dashboard.charts?.some((c: any) => charts.find((ch: any) => ch.id === c.id))
      );

    return c.json({
      success: true,
      usage: {
        charts: charts.map((c: any) => ({ id: c.id, name: c.name, type: c.type })),
        dashboards: dashboards.map((d: any) => ({ id: d.id, name: d.name })),
        totalUsage: charts.length,
      },
    });
  } catch (error: any) {
    console.error('Dataset usage error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// ============== Helper Functions ==============

/**
 * Kolon bilgilerini otomatik tespit et (introspection)
 */
async function introspectDatasetColumns(dataset: any) {
  try {
    // TODO: Gerçek veritabanı introspection
    // PostgreSQL için: information_schema.columns
    // MSSQL için: INFORMATION_SCHEMA.COLUMNS

    // Şimdilik mock data
    return [
      { name: 'id', type: 'int', is_dimension: false, is_filterable: true },
      { name: 'name', type: 'varchar', is_dimension: true, is_filterable: true },
      { name: 'value', type: 'decimal', is_dimension: false, is_filterable: true },
      { name: 'date', type: 'datetime', is_dimension: true, is_filterable: true },
    ];
  } catch (error) {
    console.error('Introspection error:', error);
    return [];
  }
}

/**
 * Dataset metadata'sını zenginleştir
 */
async function enrichDatasetMetadata(dataset: any, tenantId: string) {
  // Usage count
  const chartKeys = await kv.getByPrefix(`chart:${tenantId}:`);
  const charts = chartKeys.map((item) => JSON.parse(item.value));
  dataset.usage_count = charts.filter((chart: any) => chart.dataset_id === dataset.id).length;

  // Ek bilgiler eklenebilir
  return dataset;
}

export default datasetRoutes;
