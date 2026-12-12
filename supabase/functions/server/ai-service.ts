import * as kv from './kv_store.tsx';

export interface AIProviderConfig {
  provider: 'openai' | 'grok' | 'claude' | 'gemini' | 'local';
  apiKey?: string;
  model: string;
  baseUrl?: string;
  enabled: boolean;
}

export interface NLtoSQLRequest {
  question: string;
  schema: any;
  context?: string;
}

export interface NLtoSQLResponse {
  sql: string;
  explanation: string;
  confidence: number;
}

export class AIService {
  private config: AIProviderConfig;

  constructor(config: AIProviderConfig) {
    this.config = config;
  }

  async generateSQL(request: NLtoSQLRequest): Promise<NLtoSQLResponse> {
    const prompt = this.buildPrompt(request);

    try {
      switch (this.config.provider) {
        case 'openai':
          return await this.callOpenAI(prompt);
        case 'grok':
          return await this.callGrok(prompt);
        case 'claude':
          return await this.callClaude(prompt);
        case 'gemini':
          return await this.callGemini(prompt);
        case 'local':
          return await this.callLocalLLM(prompt);
        default:
          throw new Error(`Unsupported provider: ${this.config.provider}`);
      }
    } catch (error) {
      console.error('AI Service error:', error);
      throw error;
    }
  }

  private buildPrompt(request: NLtoSQLRequest): string {
    return `You are an expert SQL query generator. Convert the following natural language question into a SQL query.

Database Schema:
${JSON.stringify(request.schema, null, 2)}

${request.context ? `Additional Context:\n${request.context}\n` : ''}

User Question: ${request.question}

Please provide:
1. A valid SQL query
2. An explanation of what the query does
3. A confidence score (0-1)

Format your response as JSON:
{
  "sql": "SELECT ...",
  "explanation": "This query...",
  "confidence": 0.95
}`;
  }

  private async callOpenAI(prompt: string): Promise<NLtoSQLResponse> {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          {
            role: 'system',
            content: 'You are an expert SQL query generator. Always respond with valid JSON.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.3,
        response_format: { type: 'json_object' }
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.statusText}`);
    }

    const data = await response.json();
    const content = data.choices[0].message.content;
    return JSON.parse(content);
  }

  private async callGrok(prompt: string): Promise<NLtoSQLResponse> {
    const response = await fetch('https://api.x.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          {
            role: 'system',
            content: 'You are an expert SQL query generator. Always respond with valid JSON.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      throw new Error(`Grok API error: ${response.statusText}`);
    }

    const data = await response.json();
    const content = data.choices[0].message.content;
    
    // Extract JSON from response
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    
    throw new Error('Failed to parse Grok response');
  }

  private async callClaude(prompt: string): Promise<NLtoSQLResponse> {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': this.config.apiKey!,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model,
        max_tokens: 1024,
        messages: [
          {
            role: 'user',
            content: prompt
          }
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`Claude API error: ${response.statusText}`);
    }

    const data = await response.json();
    const content = data.content[0].text;
    
    // Extract JSON from response
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    
    throw new Error('Failed to parse Claude response');
  }

  private async callGemini(prompt: string): Promise<NLtoSQLResponse> {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${this.config.model}:generateContent?key=${this.config.apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: prompt
                }
              ]
            }
          ],
          generationConfig: {
            temperature: 0.3,
            topK: 40,
            topP: 0.95,
          },
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Gemini API error: ${response.statusText}`);
    }

    const data = await response.json();
    const content = data.candidates[0].content.parts[0].text;
    
    // Extract JSON from response
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    
    throw new Error('Failed to parse Gemini response');
  }

  private async callLocalLLM(prompt: string): Promise<NLtoSQLResponse> {
    const baseUrl = this.config.baseUrl || 'http://localhost:11434';
    
    const response = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model,
        prompt,
        stream: false,
      }),
    });

    if (!response.ok) {
      throw new Error(`Local LLM error: ${response.statusText}`);
    }

    const data = await response.json();
    const content = data.response;
    
    // Extract JSON from response
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    
    throw new Error('Failed to parse Local LLM response');
  }

  async analyzeData(data: any[], analysis: 'anomaly' | 'trend' | 'forecast'): Promise<any> {
    const prompt = `Analyze the following data and provide ${analysis} analysis:
    
Data: ${JSON.stringify(data.slice(0, 100))}

Provide insights in JSON format.`;

    try {
      const response = await this.callOpenAI(prompt);
      return response;
    } catch (error) {
      console.error('Data analysis error:', error);
      throw error;
    }
  }
}

// Get active AI provider config
export async function getActiveAIProvider(): Promise<AIProviderConfig | null> {
  try {
    const providers = await kv.getByPrefix('ai_provider:');
    const activeProvider = providers.find(p => p.enabled);
    return activeProvider || null;
  } catch (error) {
    console.error('Failed to get active AI provider:', error);
    return null;
  }
}

// Save AI provider config
export async function saveAIProvider(config: AIProviderConfig): Promise<void> {
  const key = `ai_provider:${config.provider}`;
  await kv.set(key, config);
}

// Test AI provider
export async function testAIProvider(config: AIProviderConfig): Promise<boolean> {
  try {
    const service = new AIService(config);
    const response = await service.generateSQL({
      question: 'SELECT 1',
      schema: {},
    });
    return response.sql.includes('SELECT');
  } catch (error) {
    console.error('AI provider test failed:', error);
    return false;
  }
}
