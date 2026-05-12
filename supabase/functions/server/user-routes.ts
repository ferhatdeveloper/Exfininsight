import { Hono } from 'npm:hono';
import { UserManagementService } from './user-management.ts';

const app = new Hono();
const userService = new UserManagementService();

// Create user
app.post('/api/users', async (c) => {
  try {
    const userData = await c.req.json();
    const user = await userService.createUser(userData);
    
    // Don't return sensitive data
    const { ...safeUser } = user;
    return c.json({ success: true, user: safeUser });
  } catch (error) {
    console.error('Create user error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get all users
app.get('/api/users', async (c) => {
  try {
    const users = await userService.listUsers();
    return c.json({ users });
  } catch (error) {
    console.error('List users error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get user by ID
app.get('/api/users/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const user = await userService.getUser(id);
    
    if (!user) {
      return c.json({ error: 'User not found' }, 404);
    }
    
    return c.json({ user });
  } catch (error) {
    console.error('Get user error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Update user
app.put('/api/users/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const updates = await c.req.json();
    
    const user = await userService.updateUser(id, updates);
    
    if (!user) {
      return c.json({ error: 'User not found' }, 404);
    }
    
    return c.json({ success: true, user });
  } catch (error) {
    console.error('Update user error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Delete user
app.delete('/api/users/:id', async (c) => {
  try {
    const id = c.req.param('id');
    await userService.deleteUser(id);
    
    return c.json({ success: true });
  } catch (error) {
    console.error('Delete user error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Check permission
app.post('/api/users/:id/check-permission', async (c) => {
  try {
    const id = c.req.param('id');
    const { resource, action, scope } = await c.req.json();
    
    const hasPermission = await userService.hasPermission(id, resource, action, scope);
    
    return c.json({ hasPermission });
  } catch (error) {
    console.error('Check permission error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Create team
app.post('/api/teams', async (c) => {
  try {
    const teamData = await c.req.json();
    const team = await userService.createTeam(teamData);
    
    return c.json({ success: true, team });
  } catch (error) {
    console.error('Create team error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get user teams
app.get('/api/users/:id/teams', async (c) => {
  try {
    const id = c.req.param('id');
    const teams = await userService.getUserTeams(id);
    
    return c.json({ teams });
  } catch (error) {
    console.error('Get user teams error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Add user to team
app.post('/api/teams/:teamId/members/:userId', async (c) => {
  try {
    const teamId = c.req.param('teamId');
    const userId = c.req.param('userId');
    
    const success = await userService.addUserToTeam(userId, teamId);
    
    return c.json({ success });
  } catch (error) {
    console.error('Add user to team error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Remove user from team
app.delete('/api/teams/:teamId/members/:userId', async (c) => {
  try {
    const teamId = c.req.param('teamId');
    const userId = c.req.param('userId');
    
    const success = await userService.removeUserFromTeam(userId, teamId);
    
    return c.json({ success });
  } catch (error) {
    console.error('Remove user from team error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get user activity log
app.get('/api/users/:id/activity', async (c) => {
  try {
    const id = c.req.param('id');
    const limit = parseInt(c.req.query('limit') || '100');
    
    const activities = await userService.getUserActivity(id, limit);
    
    return c.json({ activities });
  } catch (error) {
    console.error('Get user activity error:', error);
    return c.json({ error: error.message }, 500);
  }
});

export default app;
