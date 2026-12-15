import nodemailer from "nodemailer";

export function sameEmailAddress(first, second) {
  const normalize = (value) => {
    if (typeof value !== "string") return "";
    const parts = value.trim().toLowerCase().split("@");
    if (parts.length !== 2 || !parts[0] || !parts[1]) return "";
    const domain = parts[1] === "googlemail.com" ? "gmail.com" : parts[1];
    const local = domain === "gmail.com" ? parts[0].split("+")[0].replace(/\./g, "") : parts[0];
    return `${local}@${domain}`;
  };
  const left = normalize(first);
  return Boolean(left) && left === normalize(second);
}

export function createEmailNotifications(env = process.env, createTransport = nodemailer.createTransport) {
  const user = env.QUEUE_EMAIL_USER?.trim();
  const password = env.QUEUE_EMAIL_APP_PASSWORD?.replace(/\s/g, "");
  const configured = Boolean(user && password);
  const transport = configured ? createTransport({
    host: "smtp.gmail.com", port: 587, secure: false, requireTLS: true,
    auth: { user, pass: password }, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000,
  }) : null;
  const pending = [];
  let sending = false;
  async function next() {
    if (sending || !pending.length) return;
    sending = true;
    const { email, message, queueNumber, kind } = pending.shift();
    try {
      const title = { receipt: "Registrar queue receipt", reminder: "Registrar queue warning", call: "Your queue number has been called", completed: "Registrar transaction completed", absent: "Registrar queue number marked absent" }[kind] || "Registrar queue update";
      await transport.sendMail({ from: user, to: email, subject: queueNumber ? `${title} - ${queueNumber}` : title, text: message });
      console.log(`Queue ${kind || "update"} email accepted by Gmail. Check the recipient inbox and spam folder.`);
    } catch (error) {
      const reasons = {
        EAUTH: "Gmail rejected sign-in. Check that the app password belongs to the sender account and that 2-Step Verification is enabled.",
        EENVELOPE: "Gmail rejected an email address. Check the sender and recipient addresses.",
        ECONNECTION: "Could not connect to Gmail. Check the internet connection.",
        ETIMEDOUT: "The connection to Gmail timed out.",
        ETLS: "Could not establish a secure connection to Gmail.",
        ESOCKET: "The Gmail network connection failed.",
      };
      const code = typeof error?.code === "string" && /^[A-Z0-9_]+$/.test(error.code) ? error.code : "UNKNOWN";
      const gmailStatus = typeof error?.response === "string" ? error.response.match(/\b[245]\.\d{1,3}\.\d{1,3}\b/)?.[0] : undefined;
      console.error(`Could not send a queue email. ${reasons[code] || "Check the Gmail account, app password and internet connection."} (code: ${code}${gmailStatus ? `, Gmail status: ${gmailStatus}` : ""})`);
    } finally { sending = false; void next(); }
  }
  return {
    configured,
    isSender(email) { return sameEmailAddress(email, user); },
    notify(email, message, queueNumber, options = {}) {
      if (!configured || typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || sameEmailAddress(email, user) || typeof message !== "string") return;
      const kind = ["receipt", "reminder", "call", "completed", "absent"].includes(options.kind) ? options.kind : options.receipt ? "receipt" : "update";
      pending.push({ email, message, queueNumber: typeof queueNumber === "string" && /^REQ-\d+$/i.test(queueNumber) ? queueNumber : "", kind });
      void next();
    },
  };
}
