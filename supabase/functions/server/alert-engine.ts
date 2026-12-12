import * as kv from './kv_store.tsx';
import { DatabaseConnector } from './database-connector.ts';

export interface Alert {
  id: string;
  name: string;
  description?: string;
  metric: string;
  condition: 'greater_than' | 'less_than' | 'equals' | 'not_equals' | 'between';
  threshold: number | [number, number];
  frequency: 'realtime' | 'hourly' | 'daily' | 'weekly' | 'monthly';
  channels: Array<'email' | 'sms' | 'slack' | 'teams' | 'webhook'>;
  recipients: string[];
  query: string;
  connectionName: string;
  enabled: boolean;
  lastTriggered?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface AlertTrigger {
  alertId: string;
  triggeredAt: Date;
  value: number;
  threshold: number | [number, number];
  message: string;
}

export class AlertEngine {
  async evaluateAlert(alert: Alert): Promise<boolean> {
    try {
      // Get database connection
      const connectionId = `connection:${alert.connectionName}`;
      const config = await kv.get(connectionId);
      
      if (!config) {
        console.error(`Connection not found: ${alert.connectionName}`);
        return false;
      }

      // Execute query
      const connector = new DatabaseConnector(config);
      const result = await connector.executeQuery(alert.query);

      if (result.rows.length === 0) {
        return false;
      }

      // Get metric value from first row
      const value = result.rows[0][alert.metric];
      
      if (value === undefined || value === null) {
        console.error(`Metric not found in query result: ${alert.metric}`);
        return false;
      }

      // Evaluate condition
      const triggered = this.evaluateCondition(value, alert.condition, alert.threshold);

      if (triggered) {
        await this.triggerAlert(alert, value);
      }

      return triggered;
    } catch (error) {
      console.error(`Alert evaluation error for ${alert.id}:`, error);
      return false;
    }
  }

  private evaluateCondition(
    value: number,
    condition: Alert['condition'],
    threshold: number | [number, number]
  ): boolean {
    switch (condition) {
      case 'greater_than':
        return value > (threshold as number);
      case 'less_than':
        return value < (threshold as number);
      case 'equals':
        return value === (threshold as number);
      case 'not_equals':
        return value !== (threshold as number);
      case 'between':
        const [min, max] = threshold as [number, number];
        return value >= min && value <= max;
      default:
        return false;
    }
  }

  private async triggerAlert(alert: Alert, value: number): Promise<void> {
    const trigger: AlertTrigger = {
      alertId: alert.id,
      triggeredAt: new Date(),
      value,
      threshold: alert.threshold,
      message: this.buildAlertMessage(alert, value),
    };

    // Save trigger history
    const historyKey = `alert_trigger:${alert.id}:${Date.now()}`;
    await kv.set(historyKey, trigger);

    // Update last triggered time
    alert.lastTriggered = new Date();
    await kv.set(`alert:${alert.id}`, alert);

    // Send notifications
    await this.sendNotifications(alert, trigger);
  }

  private buildAlertMessage(alert: Alert, value: number): string {
    let conditionText = '';
    
    switch (alert.condition) {
      case 'greater_than':
        conditionText = `exceeded ${alert.threshold}`;
        break;
      case 'less_than':
        conditionText = `dropped below ${alert.threshold}`;
        break;
      case 'equals':
        conditionText = `equals ${alert.threshold}`;
        break;
      case 'not_equals':
        conditionText = `does not equal ${alert.threshold}`;
        break;
      case 'between':
        const [min, max] = alert.threshold as [number, number];
        conditionText = `is between ${min} and ${max}`;
        break;
    }

    return `Alert: ${alert.name}\n\n` +
           `${alert.metric} = ${value} (${conditionText})\n\n` +
           `${alert.description || ''}\n\n` +
           `Triggered at: ${new Date().toLocaleString()}`;
  }

  private async sendNotifications(alert: Alert, trigger: AlertTrigger): Promise<void> {
    const promises = alert.channels.map(async (channel) => {
      try {
        switch (channel) {
          case 'email':
            await this.sendEmail(alert, trigger);
            break;
          case 'sms':
            await this.sendSMS(alert, trigger);
            break;
          case 'slack':
            await this.sendSlack(alert, trigger);
            break;
          case 'teams':
            await this.sendTeams(alert, trigger);
            break;
          case 'webhook':
            await this.sendWebhook(alert, trigger);
            break;
        }
      } catch (error) {
        console.error(`Failed to send ${channel} notification:`, error);
      }
    });

    await Promise.all(promises);
  }

  private async sendEmail(alert: Alert, trigger: AlertTrigger): Promise<void> {
    // TODO: Integrate with email service (SendGrid, Mailgun, etc.)
    console.log(`Sending email for alert ${alert.id}`);
    
    for (const recipient of alert.recipients) {
      console.log(`  To: ${recipient}`);
      console.log(`  Subject: ${alert.name}`);
      console.log(`  Body: ${trigger.message}`);
    }
  }

  private async sendSMS(alert: Alert, trigger: AlertTrigger): Promise<void> {
    // TODO: Integrate with SMS service (Twilio, etc.)
    console.log(`Sending SMS for alert ${alert.id}`);
    
    for (const recipient of alert.recipients) {
      console.log(`  To: ${recipient}`);
      console.log(`  Message: ${trigger.message}`);
    }
  }

  private async sendSlack(alert: Alert, trigger: AlertTrigger): Promise<void> {
    // TODO: Integrate with Slack webhook
    console.log(`Sending Slack message for alert ${alert.id}`);
    
    const slackWebhook = Deno.env.get('SLACK_WEBHOOK_URL');
    if (!slackWebhook) {
      console.error('SLACK_WEBHOOK_URL not configured');
      return;
    }

    try {
      await fetch(slackWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `🚨 ${alert.name}`,
          blocks: [
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: trigger.message
              }
            }
          ]
        })
      });
    } catch (error) {
      console.error('Slack notification error:', error);
    }
  }

  private async sendTeams(alert: Alert, trigger: AlertTrigger): Promise<void> {
    // TODO: Integrate with Microsoft Teams webhook
    console.log(`Sending Teams message for alert ${alert.id}`);
    
    const teamsWebhook = Deno.env.get('TEAMS_WEBHOOK_URL');
    if (!teamsWebhook) {
      console.error('TEAMS_WEBHOOK_URL not configured');
      return;
    }

    try {
      await fetch(teamsWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          '@type': 'MessageCard',
          '@context': 'http://schema.org/extensions',
          'themeColor': 'FF0000',
          'summary': alert.name,
          'sections': [{
            'activityTitle': `🚨 ${alert.name}`,
            'text': trigger.message,
            'markdown': true
          }]
        })
      });
    } catch (error) {
      console.error('Teams notification error:', error);
    }
  }

  private async sendWebhook(alert: Alert, trigger: AlertTrigger): Promise<void> {
    // TODO: Send to custom webhook URLs
    console.log(`Sending webhook for alert ${alert.id}`);
    
    for (const url of alert.recipients) {
      try {
        await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            alert_id: alert.id,
            alert_name: alert.name,
            metric: alert.metric,
            value: trigger.value,
            threshold: alert.threshold,
            condition: alert.condition,
            triggered_at: trigger.triggeredAt,
            message: trigger.message
          })
        });
      } catch (error) {
        console.error(`Webhook notification error for ${url}:`, error);
      }
    }
  }

  async runScheduledAlerts(frequency: Alert['frequency']): Promise<void> {
    try {
      // Get all alerts
      const allAlerts = await kv.getByPrefix('alert:');
      
      // Filter by frequency and enabled status
      const alerts = allAlerts.filter(
        (alert: Alert) => alert.frequency === frequency && alert.enabled
      );

      console.log(`Running ${alerts.length} ${frequency} alerts`);

      // Evaluate all alerts in parallel
      const results = await Promise.all(
        alerts.map(alert => this.evaluateAlert(alert))
      );

      const triggeredCount = results.filter(r => r).length;
      console.log(`${triggeredCount} alerts triggered`);
    } catch (error) {
      console.error('Scheduled alerts error:', error);
    }
  }
}

// Cron job handlers for different frequencies
export async function runHourlyAlerts() {
  const engine = new AlertEngine();
  await engine.runScheduledAlerts('hourly');
}

export async function runDailyAlerts() {
  const engine = new AlertEngine();
  await engine.runScheduledAlerts('daily');
}

export async function runWeeklyAlerts() {
  const engine = new AlertEngine();
  await engine.runScheduledAlerts('weekly');
}

export async function runMonthlyAlerts() {
  const engine = new AlertEngine();
  await engine.runScheduledAlerts('monthly');
}

// Note: For Deno Deploy, use Deno.cron to schedule these functions
// Example:
// Deno.cron("run hourly alerts", "0 * * * *", runHourlyAlerts);
// Deno.cron("run daily alerts", "0 0 * * *", runDailyAlerts);
// Deno.cron("run weekly alerts", "0 0 * * 0", runWeeklyAlerts);
// Deno.cron("run monthly alerts", "0 0 1 * *", runMonthlyAlerts);
