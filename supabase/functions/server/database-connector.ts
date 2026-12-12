import { Client as PgClient } from 'https://deno.land/x/postgres@v0.17.0/mod.ts';
import { Connection as MysqlConnection } from 'https://deno.land/x/mysql@v2.12.1/mod.ts';

export interface DatabaseConfig {
  type: 'mssql' | 'postgresql' | 'mysql' | 'oracle';
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  ssl?: boolean;
}

export interface QueryResult {
  columns: string[];
  rows: any[];
  rowCount: number;
  executionTime: number;
}

export class DatabaseConnector {
  private config: DatabaseConfig;

  constructor(config: DatabaseConfig) {
    this.config = config;
  }

  async executeQuery(sql: string): Promise<QueryResult> {
    const startTime = performance.now();
    
    try {
      switch (this.config.type) {
        case 'postgresql':
          return await this.executePostgreSQL(sql, startTime);
        case 'mysql':
          return await this.executeMySQL(sql, startTime);
        case 'mssql':
          return await this.executeMSSQL(sql, startTime);
        default:
          throw new Error(`Unsupported database type: ${this.config.type}`);
      }
    } catch (error) {
      console.error('Query execution error:', error);
      throw error;
    }
  }

  private async executePostgreSQL(sql: string, startTime: number): Promise<QueryResult> {
    const client = new PgClient({
      hostname: this.config.host,
      port: this.config.port,
      database: this.config.database,
      user: this.config.username,
      password: this.config.password,
      tls: this.config.ssl ? { enabled: true, enforce: false } : undefined,
    });

    try {
      await client.connect();
      const result = await client.queryObject(sql);
      const executionTime = performance.now() - startTime;

      return {
        columns: result.columns.map(col => col.name),
        rows: result.rows as any[],
        rowCount: result.rowCount || 0,
        executionTime: Math.round(executionTime),
      };
    } finally {
      await client.end();
    }
  }

  private async executeMySQL(sql: string, startTime: number): Promise<QueryResult> {
    const client = await new MysqlConnection().connect({
      hostname: this.config.host,
      port: this.config.port,
      db: this.config.database,
      username: this.config.username,
      password: this.config.password,
    });

    try {
      const result = await client.query(sql);
      const executionTime = performance.now() - startTime;

      if (Array.isArray(result) && result.length > 0) {
        const columns = Object.keys(result[0]);
        return {
          columns,
          rows: result,
          rowCount: result.length,
          executionTime: Math.round(executionTime),
        };
      }

      return {
        columns: [],
        rows: [],
        rowCount: 0,
        executionTime: Math.round(executionTime),
      };
    } finally {
      await client.close();
    }
  }

  private async executeMSSQL(sql: string, startTime: number): Promise<QueryResult> {
    // MSSQL support via tedious or mssql package
    // For now, returning mock implementation
    const executionTime = performance.now() - startTime;
    
    return {
      columns: ['message'],
      rows: [{ message: 'MSSQL support coming soon' }],
      rowCount: 1,
      executionTime: Math.round(executionTime),
    };
  }

  async testConnection(): Promise<boolean> {
    try {
      await this.executeQuery('SELECT 1 as test');
      return true;
    } catch {
      return false;
    }
  }

  async getSchema(): Promise<{ tables: string[]; views: string[] }> {
    try {
      switch (this.config.type) {
        case 'postgresql':
          return await this.getPostgreSQLSchema();
        case 'mysql':
          return await this.getMySQLSchema();
        default:
          return { tables: [], views: [] };
      }
    } catch (error) {
      console.error('Schema retrieval error:', error);
      return { tables: [], views: [] };
    }
  }

  private async getPostgreSQLSchema(): Promise<{ tables: string[]; views: string[] }> {
    const tablesResult = await this.executeQuery(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);

    const viewsResult = await this.executeQuery(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_type = 'VIEW'
      ORDER BY table_name
    `);

    return {
      tables: tablesResult.rows.map(r => r.table_name),
      views: viewsResult.rows.map(r => r.table_name),
    };
  }

  private async getMySQLSchema(): Promise<{ tables: string[]; views: string[] }> {
    const tablesResult = await this.executeQuery(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = DATABASE() 
      AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);

    const viewsResult = await this.executeQuery(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = DATABASE() 
      AND table_type = 'VIEW'
      ORDER BY table_name
    `);

    return {
      tables: tablesResult.rows.map(r => r.table_name),
      views: viewsResult.rows.map(r => r.table_name),
    };
  }

  async getTableColumns(tableName: string): Promise<Array<{ name: string; type: string; nullable: boolean }>> {
    try {
      switch (this.config.type) {
        case 'postgresql':
          return await this.getPostgreSQLColumns(tableName);
        case 'mysql':
          return await this.getMySQLColumns(tableName);
        default:
          return [];
      }
    } catch (error) {
      console.error('Column retrieval error:', error);
      return [];
    }
  }

  private async getPostgreSQLColumns(tableName: string): Promise<Array<{ name: string; type: string; nullable: boolean }>> {
    const result = await this.executeQuery(`
      SELECT 
        column_name as name,
        data_type as type,
        is_nullable = 'YES' as nullable
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = '${tableName}'
      ORDER BY ordinal_position
    `);

    return result.rows;
  }

  private async getMySQLColumns(tableName: string): Promise<Array<{ name: string; type: string; nullable: boolean }>> {
    const result = await this.executeQuery(`
      SELECT 
        column_name as name,
        data_type as type,
        is_nullable = 'YES' as nullable
      FROM information_schema.columns
      WHERE table_schema = DATABASE() AND table_name = '${tableName}'
      ORDER BY ordinal_position
    `);

    return result.rows;
  }

  async getSampleData(tableName: string, limit: number = 10): Promise<QueryResult> {
    const sql = `SELECT * FROM ${tableName} LIMIT ${limit}`;
    return await this.executeQuery(sql);
  }
}
