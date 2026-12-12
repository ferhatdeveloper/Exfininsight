import { Hono } from 'npm:hono';
import { AIService, getActiveAIProvider, saveAIProvider, testAIProvider } from './ai-service.ts';
import type { AIProviderConfig } from './ai-service.ts';

const app = new Hono();

// Generate SQL from natural language
app.post('/api/ai/nl-to-sql', async (c) => {
  try {
    const { question, schema, context } = await c.req.json();

    if (!question) {
      return c.json({ error: 'Question is required' }, 400);
    }

    const providerConfig = await getActiveAIProvider();
    if (!providerConfig) {
      return c.json({ error: 'No active AI provider configured' }, 400);
    }

    const aiService = new AIService(providerConfig);
    const result = await aiService.generateSQL({ question, schema, context });

    return c.json(result);
  } catch (error) {
    console.error('NL to SQL error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Analyze data
app.post('/api/ai/analyze', async (c) => {
  try {
    const { data, analysisType } = await c.req.json();

    if (!data || !analysisType) {
      return c.json({ error: 'Data and analysis type are required' }, 400);
    }

    const providerConfig = await getActiveAIProvider();
    if (!providerConfig) {
      return c.json({ error: 'No active AI provider configured' }, 400);
    }

    const aiService = new AIService(providerConfig);
    const result = await aiService.analyzeData(data, analysisType);

    return c.json(result);
  } catch (error) {
    console.error('Data analysis error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Save AI provider configuration
app.post('/api/ai/provider', async (c) => {
  try {
    const config = await c.req.json() as AIProviderConfig;

    if (!config.provider || !config.model) {
      return c.json({ error: 'Provider and model are required' }, 400);
    }

    await saveAIProvider(config);

    return c.json({ success: true, message: 'AI provider saved' });
  } catch (error) {
    console.error('Save AI provider error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Test AI provider
app.post('/api/ai/provider/test', async (c) => {
  try {
    const config = await c.req.json() as AIProviderConfig;

    if (!config.provider || !config.model) {
      return c.json({ error: 'Provider and model are required' }, 400);
    }

    const isValid = await testAIProvider(config);

    return c.json({ 
      success: isValid,
      message: isValid ? 'Connection successful' : 'Connection failed'
    });
  } catch (error) {
    console.error('Test AI provider error:', error);
    return c.json({ 
      success: false,
      error: error.message 
    }, 500);
  }
});

// Get active AI provider
app.get('/api/ai/provider', async (c) => {
  try {
    const provider = await getActiveAIProvider();
    
    if (!provider) {
      return c.json({ provider: null });
    }

    // Don't send API key to client
    const { apiKey, ...safeConfig } = provider;

    return c.json({ provider: safeConfig });
  } catch (error) {
    console.error('Get AI provider error:', error);
    return c.json({ error: error.message }, 500);
  }
});

export default app;
