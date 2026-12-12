import * as kv from './kv_store.tsx';

export type UserRole = 'admin' | 'analyst' | 'viewer' | 'editor';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  team?: string;
  permissions: Permission[];
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
  lastLogin?: Date;
  isActive: boolean;
}

export interface Permission {
  resource: 'dashboard' | 'query' | 'dataset' | 'connection' | 'alert' | 'user';
  action: 'create' | 'read' | 'update' | 'delete' | 'share' | 'execute';
  scope?: 'own' | 'team' | 'all';
}

export interface Team {
  id: string;
  name: string;
  description?: string;
  members: string[]; // user IDs
  permissions: Permission[];
  createdAt: Date;
  updatedAt: Date;
}

// Role-based permission templates
export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  admin: [
    { resource: 'dashboard', action: 'create', scope: 'all' },
    { resource: 'dashboard', action: 'read', scope: 'all' },
    { resource: 'dashboard', action: 'update', scope: 'all' },
    { resource: 'dashboard', action: 'delete', scope: 'all' },
    { resource: 'dashboard', action: 'share', scope: 'all' },
    { resource: 'query', action: 'create', scope: 'all' },
    { resource: 'query', action: 'read', scope: 'all' },
    { resource: 'query', action: 'update', scope: 'all' },
    { resource: 'query', action: 'delete', scope: 'all' },
    { resource: 'query', action: 'execute', scope: 'all' },
    { resource: 'dataset', action: 'create', scope: 'all' },
    { resource: 'dataset', action: 'read', scope: 'all' },
    { resource: 'dataset', action: 'update', scope: 'all' },
    { resource: 'dataset', action: 'delete', scope: 'all' },
    { resource: 'connection', action: 'create', scope: 'all' },
    { resource: 'connection', action: 'read', scope: 'all' },
    { resource: 'connection', action: 'update', scope: 'all' },
    { resource: 'connection', action: 'delete', scope: 'all' },
    { resource: 'alert', action: 'create', scope: 'all' },
    { resource: 'alert', action: 'read', scope: 'all' },
    { resource: 'alert', action: 'update', scope: 'all' },
    { resource: 'alert', action: 'delete', scope: 'all' },
    { resource: 'user', action: 'create', scope: 'all' },
    { resource: 'user', action: 'read', scope: 'all' },
    { resource: 'user', action: 'update', scope: 'all' },
    { resource: 'user', action: 'delete', scope: 'all' },
  ],
  editor: [
    { resource: 'dashboard', action: 'create', scope: 'team' },
    { resource: 'dashboard', action: 'read', scope: 'team' },
    { resource: 'dashboard', action: 'update', scope: 'own' },
    { resource: 'dashboard', action: 'delete', scope: 'own' },
    { resource: 'dashboard', action: 'share', scope: 'team' },
    { resource: 'query', action: 'create', scope: 'team' },
    { resource: 'query', action: 'read', scope: 'team' },
    { resource: 'query', action: 'update', scope: 'own' },
    { resource: 'query', action: 'delete', scope: 'own' },
    { resource: 'query', action: 'execute', scope: 'team' },
    { resource: 'dataset', action: 'read', scope: 'team' },
    { resource: 'connection', action: 'read', scope: 'team' },
    { resource: 'alert', action: 'create', scope: 'team' },
    { resource: 'alert', action: 'read', scope: 'team' },
  ],
  analyst: [
    { resource: 'dashboard', action: 'read', scope: 'team' },
    { resource: 'query', action: 'create', scope: 'own' },
    { resource: 'query', action: 'read', scope: 'team' },
    { resource: 'query', action: 'update', scope: 'own' },
    { resource: 'query', action: 'delete', scope: 'own' },
    { resource: 'query', action: 'execute', scope: 'team' },
    { resource: 'dataset', action: 'read', scope: 'team' },
    { resource: 'connection', action: 'read', scope: 'team' },
    { resource: 'alert', action: 'read', scope: 'team' },
  ],
  viewer: [
    { resource: 'dashboard', action: 'read', scope: 'team' },
    { resource: 'query', action: 'read', scope: 'team' },
    { resource: 'dataset', action: 'read', scope: 'team' },
  ],
};

export class UserManagementService {
  async createUser(userData: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): Promise<User> {
    const user: User = {
      id: Date.now().toString(),
      ...userData,
      permissions: userData.permissions.length > 0 
        ? userData.permissions 
        : ROLE_PERMISSIONS[userData.role],
      createdAt: new Date(),
      updatedAt: new Date(),
      isActive: true,
    };

    await kv.set(`user:${user.id}`, user);
    return user;
  }

  async getUser(userId: string): Promise<User | null> {
    return await kv.get(`user:${userId}`);
  }

  async updateUser(userId: string, updates: Partial<User>): Promise<User | null> {
    const user = await this.getUser(userId);
    if (!user) return null;

    const updated = {
      ...user,
      ...updates,
      updatedAt: new Date(),
    };

    await kv.set(`user:${userId}`, updated);
    return updated;
  }

  async deleteUser(userId: string): Promise<boolean> {
    await kv.del(`user:${userId}`);
    return true;
  }

  async listUsers(): Promise<User[]> {
    return await kv.getByPrefix('user:');
  }

  async hasPermission(
    userId: string,
    resource: Permission['resource'],
    action: Permission['action'],
    scope?: Permission['scope']
  ): Promise<boolean> {
    const user = await this.getUser(userId);
    if (!user || !user.isActive) return false;

    return user.permissions.some(
      (p) =>
        p.resource === resource &&
        p.action === action &&
        (!scope || p.scope === scope || p.scope === 'all')
    );
  }

  async createTeam(teamData: Omit<Team, 'id' | 'createdAt' | 'updatedAt'>): Promise<Team> {
    const team: Team = {
      id: Date.now().toString(),
      ...teamData,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await kv.set(`team:${team.id}`, team);
    return team;
  }

  async getTeam(teamId: string): Promise<Team | null> {
    return await kv.get(`team:${teamId}`);
  }

  async addUserToTeam(userId: string, teamId: string): Promise<boolean> {
    const team = await this.getTeam(teamId);
    if (!team) return false;

    if (!team.members.includes(userId)) {
      team.members.push(userId);
      await kv.set(`team:${teamId}`, team);
    }

    return true;
  }

  async removeUserFromTeam(userId: string, teamId: string): Promise<boolean> {
    const team = await this.getTeam(teamId);
    if (!team) return false;

    team.members = team.members.filter((id) => id !== userId);
    await kv.set(`team:${teamId}`, team);

    return true;
  }

  async getUserTeams(userId: string): Promise<Team[]> {
    const teams = await kv.getByPrefix('team:');
    return teams.filter((team: Team) => team.members.includes(userId));
  }

  async logActivity(userId: string, action: string, resource: string, metadata?: any): Promise<void> {
    const activity = {
      userId,
      action,
      resource,
      metadata,
      timestamp: new Date(),
    };

    const key = `activity:${userId}:${Date.now()}`;
    await kv.set(key, activity);
  }

  async getUserActivity(userId: string, limit: number = 100): Promise<any[]> {
    const activities = await kv.getByPrefix(`activity:${userId}:`);
    return activities
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
  }
}
