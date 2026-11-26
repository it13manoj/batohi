const dns = require("dns");
dns.setDefaultResultOrder("ipv4first"); // Force Node to use IPv4 DNS resolution

const nodemailer = require("nodemailer");
const path = require("path");
const fs = require("fs");

require("dotenv").config({ path: path.resolve(process.cwd(), ".env") });

const { registrationTemplate, otpTemplate } = require("./email.template");

const getLogoPath = () => {
  const logoPath = path.resolve(process.cwd(), "Src", "public", "images", "logo.jpeg");
  return fs.existsSync(logoPath) ? logoPath : null;
};

const getSender = (preferGmail = false) => {
  if (preferGmail) {
    return process.env.EMAIL_USER;
  }
  return process.env.SENDER_EMAIL || process.env.EMAIL_USER || process.env.BREVO_USER;
};

/**
 * Send email via Brevo HTTP v3 API when BREVO_API_KEY is configured.
 */
const sendViaBrevoApi = async ({ to, subject, html, senderName, logoPath }) => {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    throw new Error("BREVO_API_KEY is not configured");
  }

  const payload = {
    sender: {
      name: senderName,
      email: getSender(false),
    },
    to: [{ email: to }],
    subject,
    htmlContent: html,
  };

  if (logoPath) {
    const base64Logo = fs.readFileSync(logoPath).toString("base64");
    payload.attachment = [
      {
        name: "batohi-logo.jpeg",
        content: base64Logo,
      },
    ];
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "api-key": apiKey,
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `Brevo API error (${response.status})`);
  }
  return { messageId: data.messageId || "brevo-api-sent", provider: "brevo-api", raw: data };
};

/**
 * Create a nodemailer transporter with timeouts to avoid hanging connections.
 */
const createSmtpTransport = ({ host, port, secure, user, pass }) => {
  return nodemailer.createTransport({
    host,
    port,
    secure,
    family: 4,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: { user, pass },
    tls: {
      rejectUnauthorized: false,
    },
  });
};

/**
 * Send email using configured transports with automatic fallback:
 * 1. Brevo HTTP API (if BREVO_API_KEY is set)
 * 2. Brevo SMTP (if BREVO_USER & BREVO_SMTP_KEY are set)
 * 3. Gmail SMTP port 587 (STARTTLS) then port 465 (SSL) (if EMAIL_USER & EMAIL_PASS are set)
 */
const sendWithFallback = async ({ to, subject, html, senderName }) => {
  const logoPath = getLogoPath();
  const attachments = logoPath
    ? [{ filename: "batohi-logo.jpeg", path: logoPath, cid: "batohi-logo" }]
    : [];

  const errors = [];

  // 1. Try Brevo HTTP API
  if (process.env.BREVO_API_KEY) {
    try {
      return await sendViaBrevoApi({ to, subject, html, senderName, logoPath });
    } catch (err) {
      errors.push(`Brevo API: ${err.message}`);
    }
  }

  // 2. Try Brevo SMTP Relay (port 587)
  if (process.env.BREVO_USER && process.env.BREVO_SMTP_KEY) {
    try {
      const brevoTransport = createSmtpTransport({
        host: "smtp-relay.brevo.com",
        port: 587,
        secure: false,
        user: process.env.BREVO_USER,
        pass: process.env.BREVO_SMTP_KEY,
      });
      return await brevoTransport.sendMail({
        from: `"${senderName}" <${getSender(false)}>`,
        to,
        subject,
        html,
        attachments,
      });
    } catch (err) {
      errors.push(`Brevo SMTP: ${err.message}`);
    }
  }

  // 3. Fallback to Gmail SMTP (port 587 STARTTLS, then port 465 SSL)
  if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    for (const cfg of [
      { port: 587, secure: false },
      { port: 465, secure: true },
    ]) {
      try {
        const gmailTransport = createSmtpTransport({
          host: "smtp.gmail.com",
          port: cfg.port,
          secure: cfg.secure,
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_PASS,
        });
        return await gmailTransport.sendMail({
          from: `"${senderName}" <${getSender(true)}>`,
          to,
          subject,
          html,
          attachments,
        });
      } catch (err) {
        errors.push(`Gmail(${cfg.port}): ${err.message}`);
      }
    }
  }

  throw new Error(errors.join(" | ") || "No email transport configured");
};

// ========================================
// REGISTRATION EMAIL
// ========================================
exports.sendRegistrationEmail = async (to, username) => {
  try {
    const info = await sendWithFallback({
      to,
      subject: "Welcome to Batohi Drive 🚗",
      html: registrationTemplate(username),
      senderName: "Batohi Drive",
    });

    console.log("✅ REGISTRATION EMAIL SENT:", info.messageId);
    return info;
  } catch (error) {
    console.error("❌ REGISTRATION EMAIL ERROR:", error.message);
    throw error;
  }
};

// ========================================
// OTP EMAIL
// ========================================
exports.sendOtpEmail = async (to, username, otp) => {
  try {
    const info = await sendWithFallback({
      to,
      subject: "Your Login OTP - Batohi Driver",
      html: otpTemplate(username, otp),
      senderName: "Batohi Driver",
    });

    console.log("✅ OTP EMAIL SENT:", info.messageId);
    return info;
  } catch (error) {
    console.error("❌ OTP EMAIL ERROR:", error.message);
    throw error;
  }
};
