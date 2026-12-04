import nodemailer from 'nodemailer';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createMailer(config) {
  const isConfigured = Boolean(config.smtpHost && config.smtpFrom);
  const transport = isConfigured
    ? nodemailer.createTransport({
        host: config.smtpHost,
        port: Number(config.smtpPort) || 587,
        secure: Number(config.smtpPort) === 465,
        auth: config.smtpUser ? { user: config.smtpUser, pass: config.smtpPass || '' } : undefined,
      })
    : null;

  async function sendMail({ to, subject, text, html, replyTo }) {
    if (!transport) return { sent: false, reason: 'smtp_unconfigured' };
    await transport.sendMail({
      from: config.smtpFrom,
      to,
      replyTo,
      subject,
      text,
      html,
    });
    return { sent: true };
  }

  return {
    isConfigured,
    sendVerificationEmail({ to, name, verifyUrl }) {
      const greeting = name ? `Hi ${name},` : 'Hi,';
      return sendMail({
        to,
        subject: 'Confirm your AnyToMarkdown email address',
        text: `${greeting}\n\nConfirm your email address by visiting:\n${verifyUrl}\n\nThis link expires in 24 hours.`,
        html: `<p>${esc(greeting)}</p><p>Confirm your AnyToMarkdown email address to enable account-linked passes and API keys:</p><p><a href="${esc(verifyUrl)}">Confirm Email Address</a></p><p>Or copy this link: ${esc(verifyUrl)}</p><p>This link expires in 24 hours.</p>`,
      });
    },
    sendPasswordResetEmail({ to, name, resetUrl }) {
      const greeting = name ? `Hi ${name},` : 'Hi,';
      return sendMail({
        to,
        subject: 'Reset your AnyToMarkdown password',
        text: `${greeting}\n\nReset your AnyToMarkdown password here (valid for 30 minutes):\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
        html: `<p>${esc(greeting)}</p><p>Reset your AnyToMarkdown password (link expires in 30 minutes):</p><p><a href="${esc(resetUrl)}">Reset Password</a></p><p>Or copy this link: ${esc(resetUrl)}</p><p>If you did not request a password reset, you can safely ignore this email.</p>`,
      });
    },
    sendContactMessage({ fromName, fromEmail, topic, message }) {
      const to = config.supportEmail || config.smtpUser;
      if (!transport || !to) return Promise.resolve({ sent: false, reason: 'smtp_unconfigured' });
      const cleanTopic = String(topic || 'General Support').slice(0, 80);
      const cleanName = String(fromName || '').slice(0, 120);
      const cleanEmail = String(fromEmail || '').slice(0, 180);
      const cleanBody = String(message || '').slice(0, 3000);
      return sendMail({
        to,
        replyTo: cleanEmail,
        subject: `[AnyToMarkdown Contact — ${cleanTopic}] from ${cleanName}`,
        text: `From: ${cleanName} <${cleanEmail}>\nTopic: ${cleanTopic}\n\n${cleanBody}`,
        html: `<p><strong>From:</strong> ${esc(cleanName)} &lt;${esc(cleanEmail)}&gt;</p><p><strong>Topic:</strong> ${esc(cleanTopic)}</p><hr><pre style="font-family:inherit;white-space:pre-wrap">${esc(cleanBody)}</pre>`,
      });
    },
  };
}
