import * as kv from './kv_store.tsx';

export interface RLSRule {
  id: string;
  name: string;
  description?: string;
  table: string;
  type: 'user' | 'role' | 'team' | 'custom';
  condition: string; // SQL WHERE condition
  users?: string[]; // User IDs
  roles?: string[]; // Role names
  teams?: string[]; // Team IDs
  priority: number; // Higher priority rules override lower ones
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ColumnSecurity {
  id: string;
  table: string;
  column: string;
  maskType: 'hide' | 'hash' | 'partial' | 'encrypt';
  maskPattern?: string; // e.g., "XXX-XX-####" for SSN
  users?: string[];
  roles?: string[];
  teams?: string[];
  enabled: boolean;
}

export class RLSEngine {
  async createRule(ruleData: Omit<RLSRule, 'id' | 'createdAt' | 'updatedAt'>): Promise<RLSRule> {
    const rule: RLSRule = {
      id: Date.now().toString(),
      ...ruleData,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await kv.set(`rls_rule:${rule.id}`, rule);
    return rule;
  }

  async getRules(table?: string): Promise<RLSRule[]> {
    const allRules = await kv.getByPrefix('rls_rule:');
    
    if (table) {
      return allRules.filter((rule: RLSRule) => rule.table === table && rule.enabled);
    }
    
    return allRules.filter((rule: RLSRule) => rule.enabled);
  }

  async applyRLS(
    sql: string,
    userId: string,
    userRole: string,
    userTeams: string[]
  ): Promise<string> {
    // Extract table name from SQL
    const tableMatch = sql.match(/FROM\s+(\w+)/i);
    if (!tableMatch) {
      return sql; // No table found, return original SQL
    }

    const table = tableMatch[1];
    const rules = await this.getRules(table);

    if (rules.length === 0) {
      return sql; // No RLS rules for this table
    }

    // Filter rules that apply to this user
    const applicableRules = rules.filter((rule) => {
      if (rule.type === 'user' && rule.users?.includes(userId)) return true;
      if (rule.type === 'role' && rule.roles?.includes(userRole)) return true;
      if (rule.type === 'team' && rule.teams?.some(t => userTeams.includes(t))) return true;
      if (rule.type === 'custom') return true;
      return false;
    });

    if (applicableRules.length === 0) {
      return sql; // No applicable rules
    }

    // Sort by priority (highest first)
    applicableRules.sort((a, b) => b.priority - a.priority);

    // Take the highest priority rule
    const topRule = applicableRules[0];

    // Inject WHERE condition
    if (sql.toUpperCase().includes('WHERE')) {
      // Already has WHERE clause, add AND condition
      sql = sql.replace(/WHERE/i, `WHERE (${topRule.condition}) AND`);
    } else {
      // No WHERE clause, add one
      const insertPos = sql.search(/ORDER BY|GROUP BY|LIMIT|$/i);
      sql = sql.slice(0, insertPos) + ` WHERE ${topRule.condition} ` + sql.slice(insertPos);
    }

    return sql;
  }

  async createColumnSecurity(
    securityData: Omit<ColumnSecurity, 'id'>
  ): Promise<ColumnSecurity> {
    const security: ColumnSecurity = {
      id: Date.now().toString(),
      ...securityData,
    };

    await kv.set(`column_security:${security.id}`, security);
    return security;
  }

  async getColumnSecurity(table: string): Promise<ColumnSecurity[]> {
    const allSecurity = await kv.getByPrefix('column_security:');
    return allSecurity.filter(
      (sec: ColumnSecurity) => sec.table === table && sec.enabled
    );
  }

  async maskData(
    data: any[],
    table: string,
    userId: string,
    userRole: string,
    userTeams: string[]
  ): Promise<any[]> {
    const columnSecurity = await this.getColumnSecurity(table);

    if (columnSecurity.length === 0) {
      return data;
    }

    return data.map((row) => {
      const maskedRow = { ...row };

      for (const security of columnSecurity) {
        // Check if security applies to this user
        const applies =
          security.users?.includes(userId) ||
          security.roles?.includes(userRole) ||
          security.teams?.some(t => userTeams.includes(t));

        if (!applies) {
          continue; // Security rule doesn't apply to this user
        }

        const column = security.column;
        if (column in maskedRow) {
          maskedRow[column] = this.applyMask(
            maskedRow[column],
            security.maskType,
            security.maskPattern
          );
        }
      }

      return maskedRow;
    });
  }

  private applyMask(
    value: any,
    maskType: ColumnSecurity['maskType'],
    pattern?: string
  ): any {
    if (value === null || value === undefined) {
      return value;
    }

    const strValue = String(value);

    switch (maskType) {
      case 'hide':
        return '***HIDDEN***';

      case 'hash':
        // Simple hash for demo (use proper hashing in production)
        return `***${strValue.length}chars***`;

      case 'partial':
        if (pattern) {
          // Apply pattern (e.g., "XXX-XX-####" for SSN)
          let result = '';
          let valueIndex = 0;
          for (const char of pattern) {
            if (char === '#' && valueIndex < strValue.length) {
              result += strValue[valueIndex++];
            } else if (char === 'X') {
              result += 'X';
              valueIndex++;
            } else {
              result += char;
            }
          }
          return result;
        } else {
          // Default: show first 2 and last 2 characters
          if (strValue.length <= 4) return '****';
          return strValue.slice(0, 2) + '****' + strValue.slice(-2);
        }

      case 'encrypt':
        // Base64 encode for demo (use proper encryption in production)
        return btoa(strValue);

      default:
        return value;
    }
  }

  async deleteRule(ruleId: string): Promise<void> {
    await kv.del(`rls_rule:${ruleId}`);
  }

  async deleteColumnSecurity(securityId: string): Promise<void> {
    await kv.del(`column_security:${securityId}`);
  }

  async updateRule(ruleId: string, updates: Partial<RLSRule>): Promise<RLSRule | null> {
    const rule = await kv.get(`rls_rule:${ruleId}`) as RLSRule;
    if (!rule) return null;

    const updated = {
      ...rule,
      ...updates,
      updatedAt: new Date(),
    };

    await kv.set(`rls_rule:${ruleId}`, updated);
    return updated;
  }

  // Audit logging for RLS violations
  async logAccess(
    userId: string,
    table: string,
    action: 'read' | 'write',
    allowed: boolean,
    reason?: string
  ): Promise<void> {
    const log = {
      userId,
      table,
      action,
      allowed,
      reason,
      timestamp: new Date(),
    };

    await kv.set(`rls_log:${Date.now()}`, log);
  }

  async getAccessLogs(userId?: string, limit: number = 100): Promise<any[]> {
    const logs = await kv.getByPrefix('rls_log:');
    
    let filtered = logs;
    if (userId) {
      filtered = logs.filter((log: any) => log.userId === userId);
    }

    return filtered
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
  }
}

// Example RLS rules
export const EXAMPLE_RLS_RULES = {
  // User can only see their own data
  ownDataOnly: {
    name: 'Own Data Only',
    type: 'user' as const,
    condition: 'user_id = CURRENT_USER_ID',
    priority: 100,
  },
  
  // Manager can see team data
  teamData: {
    name: 'Team Data Access',
    type: 'role' as const,
    condition: 'team_id IN (SELECT team_id FROM user_teams WHERE user_id = CURRENT_USER_ID)',
    priority: 90,
  },
  
  // Admin can see all data
  allData: {
    name: 'Admin Full Access',
    type: 'role' as const,
    condition: '1=1', // Always true
    priority: 80,
  },
  
  // Regional restriction
  regionalData: {
    name: 'Regional Data',
    type: 'custom' as const,
    condition: 'region = CURRENT_USER_REGION',
    priority: 70,
  },
};
