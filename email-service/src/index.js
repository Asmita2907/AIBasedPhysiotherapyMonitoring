import express from 'express';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import cors from 'cors';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// OTP storage (in-memory for simplicity - use Redis in production)
const otpStore = new Map();
const requestCounts = new Map(); // Track OTP requests per email
const attemptCounts = new Map(); // Track verification attempts per OTP

// Configuration
const OTP_EXPIRY_MINUTES = parseInt(process.env.OTP_EXPIRY_MINUTES || '10');
const MAX_OTP_REQUESTS_PER_HOUR = parseInt(process.env.MAX_OTP_REQUESTS_PER_HOUR || '3');
const MAX_VERIFICATION_ATTEMPTS = parseInt(process.env.MAX_VERIFICATION_ATTEMPTS || '5');

// Generate a 6-digit OTP
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Hash OTP for storage (simple approach - use bcrypt in production)
function hashOTP(otp) {
  return otp; // In production, use bcrypt.hash()
}

// Verify OTP hash
function verifyOTPHash(otp, hash) {
  return otp === hash; // In production, use bcrypt.compare()
}

// Clean up expired OTPs
function cleanupExpiredOTPs() {
  const now = Date.now();
  for (const [email, data] of otpStore.entries()) {
    if (data.expiresAt < now) {
      otpStore.delete(email);
      attemptCounts.delete(data.otp);
    }
  }
}

// Clean up old request counts (older than 1 hour)
function cleanupRequestCounts() {
  const oneHourAgo = Date.now() - (60 * 60 * 1000);
  for (const [email, data] of requestCounts.entries()) {
    if (data.timestamp < oneHourAgo) {
      requestCounts.delete(email);
    }
  }
}

// Run cleanup every 5 minutes
setInterval(() => {
  cleanupExpiredOTPs();
  cleanupRequestCounts();
}, 5 * 60 * 1000);

// Create email transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false, // true for 465, false for other ports
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD,
  },
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'email-otp-service' });
});

// Send OTP
app.post('/send-otp', async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  // Check rate limiting
  const now = Date.now();
  const requestData = requestCounts.get(email);

  if (requestData) {
    const requestsInLastHour = requestData.count;
    if (requestsInLastHour >= MAX_OTP_REQUESTS_PER_HOUR) {
      const timeUntilReset = requestData.timestamp + (60 * 60 * 1000) - now;
      const minutesRemaining = Math.ceil(timeUntilReset / (60 * 1000));
      return res.status(429).json({
        error: 'Too many OTP requests',
        message: `Please wait ${minutesRemaining} minutes before requesting another OTP`,
        retryAfter: minutesRemaining * 60
      });
    }
  }

  // Generate OTP
  const otp = generateOTP();
  const expiresAt = now + (OTP_EXPIRY_MINUTES * 60 * 1000);

  // Store OTP
  otpStore.set(email, {
    otp: hashOTP(otp),
    expiresAt,
    createdAt: now
  });

  // Update request count
  if (requestData) {
    requestCounts.set(email, {
      count: requestData.count + 1,
      timestamp: now
    });
  } else {
    requestCounts.set(email, {
      count: 1,
      timestamp: now
    });
  }

  // Send email
  try {
    const mailOptions = {
      from: process.env.SENDER_EMAIL,
      to: email,
      subject: 'PhysioAI - Email Verification Code',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #0d9488;">PhysioAI Email Verification</h2>
          <p>Your verification code is:</p>
          <div style="background: #f0fdf4; padding: 20px; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 5px; border-radius: 8px; margin: 20px 0;">
            ${otp}
          </div>
          <p>This code will expire in ${OTP_EXPIRY_MINUTES} minutes.</p>
          <p style="color: #64748b; font-size: 14px;">If you didn't request this code, please ignore this email.</p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;">
          <p style="color: #64748b; font-size: 12px;">This is an automated message from PhysioAI. Please do not reply.</p>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);

    res.json({
      success: true,
      message: 'OTP sent successfully',
      expiresIn: OTP_EXPIRY_MINUTES * 60
    });
  } catch (error) {
    console.error('Error sending email:', error);
    res.status(500).json({
      error: 'Failed to send email',
      message: error.message
    });
  }
});

// Verify OTP
app.post('/verify-otp', (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({ error: 'Email and OTP are required' });
  }

  const storedData = otpStore.get(email);

  if (!storedData) {
    return res.status(400).json({
      error: 'Invalid or expired OTP',
      message: 'No OTP found for this email. Please request a new OTP.'
    });
  }

  // Check if expired
  if (storedData.expiresAt < Date.now()) {
    otpStore.delete(email);
    attemptCounts.delete(storedData.otp);
    return res.status(400).json({
      error: 'OTP expired',
      message: 'This OTP has expired. Please request a new OTP.'
    });
  }

  // Check attempt limit
  const attempts = attemptCounts.get(storedData.otp) || 0;
  if (attempts >= MAX_VERIFICATION_ATTEMPTS) {
    otpStore.delete(email);
    attemptCounts.delete(storedData.otp);
    return res.status(400).json({
      error: 'Too many attempts',
      message: 'Maximum verification attempts exceeded. Please request a new OTP.'
    });
  }

  // Verify OTP
  if (verifyOTPHash(otp, storedData.otp)) {
    // Clear OTP after successful verification
    otpStore.delete(email);
    attemptCounts.delete(storedData.otp);
    res.json({
      success: true,
      message: 'OTP verified successfully'
    });
  } else {
    // Increment attempt count
    attemptCounts.set(storedData.otp, attempts + 1);
    const remainingAttempts = MAX_VERIFICATION_ATTEMPTS - (attempts + 1);
    
    res.status(400).json({
      error: 'Invalid OTP',
      message: 'Incorrect OTP. Please try again.',
      remainingAttempts
    });
  }
});

// Resend OTP
app.post('/resend-otp', async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  // Check if there's a recent OTP (within 1 minute)
  const storedData = otpStore.get(email);
  if (storedData && (Date.now() - storedData.createdAt < 60000)) {
    const cooldownSeconds = Math.ceil((60000 - (Date.now() - storedData.createdAt)) / 1000);
    return res.status(429).json({
      error: 'Please wait',
      message: `Please wait ${cooldownSeconds} seconds before requesting another OTP`,
      retryAfter: cooldownSeconds
    });
  }

  // Generate new OTP
  const otp = generateOTP();
  const expiresAt = Date.now() + (OTP_EXPIRY_MINUTES * 60 * 1000);

  // Store new OTP
  otpStore.set(email, {
    otp: hashOTP(otp),
    expiresAt,
    createdAt: Date.now()
  });

  // Send email
  try {
    const mailOptions = {
      from: process.env.SENDER_EMAIL,
      to: email,
      subject: 'PhysioAI - New Verification Code',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #0d9488;">PhysioAI Email Verification</h2>
          <p>Your new verification code is:</p>
          <div style="background: #f0fdf4; padding: 20px; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 5px; border-radius: 8px; margin: 20px 0;">
            ${otp}
          </div>
          <p>This code will expire in ${OTP_EXPIRY_MINUTES} minutes.</p>
          <p style="color: #64748b; font-size: 14px;">If you didn't request this code, please ignore this email.</p>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);

    res.json({
      success: true,
      message: 'New OTP sent successfully',
      expiresIn: OTP_EXPIRY_MINUTES * 60
    });
  } catch (error) {
    console.error('Error sending email:', error);
    res.status(500).json({
      error: 'Failed to send email',
      message: error.message
    });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Email OTP service running on port ${PORT}`);
  console.log(`SMTP Host: ${process.env.SMTP_HOST}`);
  console.log(`SMTP Port: ${process.env.SMTP_PORT}`);
});
