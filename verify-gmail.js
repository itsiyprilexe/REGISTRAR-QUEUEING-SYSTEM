import nodemailer from "nodemailer";

const user = process.env.QUEUE_EMAIL_USER?.trim();
const password = process.env.QUEUE_EMAIL_APP_PASSWORD?.replace(/\s/g, "");
if (!user || !password) {
  console.error("Gmail address or app password is missing.");
  process.exit(1);
}
const transport = nodemailer.createTransport({
  host: "smtp.gmail.com", port: 587, secure: false, requireTLS: true,
  auth: { user, pass: password }, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000,
});
try {
  await transport.verify();
  console.log("Gmail sign-in verified. No email was sent during this check.");
} catch (error) {
  const code = typeof error?.code === "string" && /^[A-Z0-9_]+$/.test(error.code) ? error.code : "UNKNOWN";
  if (code === "EAUTH") console.error("Gmail rejected sign-in. Confirm the address shown above is the Google account that created this app password.");
  else console.error(`Gmail connection check failed (${code}). Check the internet connection and try again.`);
  process.exitCode = 1;
} finally {
  transport.close();
}
