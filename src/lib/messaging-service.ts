/**
 * Multi-Channel Messaging Service
 * WhatsApp, Telegram, Email, SMS Integration
 */

import { projectId, publicAnonKey } from '/utils/supabase/info';

const API_BASE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-16fff41c`;

interface MessageOptions {
  channel: 'whatsapp' | 'telegram' | 'email' | 'sms';
  to: string;
  subject?: string;
  message: string;
  attachments?: Array<{ filename: string; url: string }>;
  priority?: 'low' | 'normal' | 'high';
}

interface MessageResponse {
  success: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Get auth token
 */
async function getAuthToken(): Promise<string> {
  const token = localStorage.getItem('supabase.auth.token');
  return token || publicAnonKey;
}

/**
 * Send WhatsApp message
 * Uses WhatsApp Business API or Twilio
 */
export async function sendWhatsApp(
  to: string,
  message: string,
  attachments?: Array<{ filename: string; url: string }>
): Promise<MessageResponse> {
  try {
    const token = await getAuthToken();
    
    const response = await fetch(`${API_BASE_URL}/send-whatsapp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        to,
        message,
        attachments
      })
    });

    const data = await response.json();
    return data;
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Send Telegram message
 * Uses Telegram Bot API
 */
export async function sendTelegram(
  chatId: string,
  message: string,
  parseMode: 'HTML' | 'Markdown' = 'HTML'
): Promise<MessageResponse> {
  try {
    const token = await getAuthToken();
    
    const response = await fetch(`${API_BASE_URL}/send-telegram`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        chat_id: chatId,
        message,
        parse_mode: parseMode
      })
    });

    const data = await response.json();
    return data;
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Send Email
 * Uses SMTP or SendGrid/Mailgun
 */
export async function sendEmail(
  to: string | string[],
  subject: string,
  htmlContent: string,
  attachments?: Array<{ filename: string; content: string; type: string }>
): Promise<MessageResponse> {
  try {
    const token = await getAuthToken();
    
    const response = await fetch(`${API_BASE_URL}/send-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        to: Array.isArray(to) ? to : [to],
        subject,
        html: htmlContent,
        attachments
      })
    });

    const data = await response.json();
    return data;
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Send SMS
 * Uses Twilio or local SMS provider
 */
export async function sendSMS(
  to: string,
  message: string
): Promise<MessageResponse> {
  try {
    const token = await getAuthToken();
    
    const response = await fetch(`${API_BASE_URL}/send-sms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        to,
        message
      })
    });

    const data = await response.json();
    return data;
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Send multi-channel message
 * Sends to all specified channels
 */
export async function sendMultiChannel(
  options: MessageOptions[]
): Promise<{ results: MessageResponse[] }> {
  try {
    const token = await getAuthToken();
    
    const response = await fetch(`${API_BASE_URL}/send-multi-channel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ messages: options })
    });

    const data = await response.json();
    return data;
  } catch (error: any) {
    return {
      results: [{
        success: false,
        error: error.message
      }]
    };
  }
}

/**
 * Schedule message for later delivery
 */
export async function scheduleMessage(
  options: MessageOptions,
  scheduledAt: Date
): Promise<MessageResponse> {
  try {
    const token = await getAuthToken();
    
    const response = await fetch(`${API_BASE_URL}/schedule-message`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        ...options,
        scheduled_at: scheduledAt.toISOString()
      })
    });

    const data = await response.json();
    return data;
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Send report via channels
 * Helper function to send report results
 */
export async function sendReport(
  channels: Array<'whatsapp' | 'telegram' | 'email' | 'sms'>,
  recipients: Record<string, string>,
  reportName: string,
  reportData: any,
  format: 'pdf' | 'excel' | 'csv' = 'pdf'
): Promise<{ results: MessageResponse[] }> {
  const messages: MessageOptions[] = channels.map(channel => {
    const to = recipients[channel];
    const message = `📊 ${reportName} raporu hazır!\n\nTarih: ${new Date().toLocaleString('tr-TR')}`;
    
    return {
      channel,
      to,
      subject: reportName,
      message,
      attachments: [{
        filename: `${reportName}.${format}`,
        url: reportData.downloadUrl || ''
      }]
    };
  });

  return sendMultiChannel(messages);
}

/**
 * Get message delivery status
 */
export async function getMessageStatus(messageId: string): Promise<{
  success: boolean;
  status?: 'pending' | 'sent' | 'delivered' | 'failed';
  deliveredAt?: string;
  error?: string;
}> {
  try {
    const token = await getAuthToken();
    
    const response = await fetch(`${API_BASE_URL}/message-status/${messageId}`, {
      headers: {
        'Authorization': `Bearer ${token}`,
      }
    });

    const data = await response.json();
    return data;
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}

export const MessagingService = {
  sendWhatsApp,
  sendTelegram,
  sendEmail,
  sendSMS,
  sendMultiChannel,
  scheduleMessage,
  sendReport,
  getMessageStatus
};
