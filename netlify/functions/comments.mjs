
import { getStore } from "@netlify/blobs";
import { randomUUID, randomBytes, createHash, timingSafeEqual } from "node:crypto";

const STORE_NAME = "newton-quarks-community-comments";
const STORE_KEY = "comments.json";
const MAX_COMMENTS = 500;
const MAX_MESSAGE_LENGTH = 1000;
const MIN_MESSAGE_LENGTH = 2;

const BLOCKED_TERMS = [
  "nigger", "nigga", "faggot", "tranny", "kike", "chink",
  "spic", "wetback", "retard"
];

// Modern Netlify functions require a Response object.
const json = (status, body) => {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
};

function hash(value) {
  return createHash("sha256").update(value).digest("hex");
}

function safeEqual(a, b) {
  if (!a || !b) return false;
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}

function normalizeMessage(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

function moderationReason(message) {
  const lower = message.toLowerCase();
  const words = lower.match(/[\p{L}\p{N}_']+/gu) || [];

  if (words.some(word => BLOCKED_TERMS.includes(word))) {
    return "Your comment contains prohibited language.";
  }

  if (/(.)\1{9,}/u.test(message)) {
    return "Your comment looks like spam.";
  }

  if (/(https?:\/\/|www\.)/i.test(message)) {
    return "Links are not allowed in comments.";
  }

  if (words.length > 0 && words.length < 3 && message.length > 80) {
    return "Your comment looks like spam.";
  }

  if ((message.match(/[!?]{5,}/g) || []).length > 0) {
    return "Please avoid disruptive repeated punctuation.";
  }

  return null;
}

async function readComments(store) {
  return (await store.get(STORE_KEY, { type: "json" })) || [];
}

export default async (request) => {
  try {
    const store = getStore(STORE_NAME);

    if (request.method === "GET") {
      const comments = await readComments(store);

      return json(200, {
        comments: comments
          .filter(item => !item.deleted)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
          .map(({ id, message, createdAt }) => ({
            id,
            message,
            createdAt
          }))
      });
    }

    if (request.method === "POST") {
      let body;

      try {
        body = await request.json();
      } catch {
        return json(400, { error: "Invalid request." });
      }

      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return json(400, { error: "Invalid request." });
      }

      // Honeypot field.
      if (body.website) {
        return json(400, { error: "Submission rejected." });
      }

      const message = normalizeMessage(body.message);

      if (message.length < MIN_MESSAGE_LENGTH) {
        return json(400, { error: "Please write a longer comment." });
      }

      if (message.length > MAX_MESSAGE_LENGTH) {
        return json(400, {
          error: "Comments must be 1000 characters or fewer."
        });
      }

      const reason = moderationReason(message);

      if (reason) {
        return json(400, { error: reason });
      }

      const comments = await readComments(store);
      const now = Date.now();

      const ip = request.headers.get("x-nf-client-connection-ip") || "unknown";
      const ipHash = hash(ip);

      const recentFromIp = comments.filter(item =>
        !item.deleted &&
        item.ipHash === ipHash &&
        now - new Date(item.createdAt).getTime() < 60 * 60 * 1000
      );

      if (recentFromIp.length >= 5) {
        return json(429, {
          error: "Posting limit reached. Please try again later."
        });
      }

      const id = randomUUID();
      const deleteToken = randomBytes(32).toString("hex");

      comments.push({
        id,
        message,
        createdAt: new Date(now).toISOString(),
        deleteTokenHash: hash(deleteToken),
        ipHash
      });

      await store.setJSON(STORE_KEY, comments.slice(-MAX_COMMENTS));

      return json(201, { id, deleteToken });
    }

    if (request.method === "DELETE") {
      let body;

      try {
        body = await request.json();
      } catch {
        return json(400, { error: "Invalid request." });
      }

      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return json(400, { error: "Invalid request." });
      }

      if (!body.id) {
        return json(400, { error: "Missing comment ID." });
      }

      const comments = await readComments(store);
      const target = comments.find(item =>
        item.id === body.id && !item.deleted
      );

      if (!target) {
        return json(404, { error: "Comment not found." });
      }

      const auth = request.headers.get("authorization") || "";
      const suppliedAdminToken = auth.startsWith("Bearer ")
        ? auth.slice(7)
        : "";

      const adminToken = process.env.COMMENTS_ADMIN_TOKEN || "";

      const isOwner =
        Boolean(adminToken) &&
        safeEqual(suppliedAdminToken, adminToken);

      const isOriginalAuthor =
        Boolean(body.deleteToken) &&
        safeEqual(
          hash(String(body.deleteToken)),
          target.deleteTokenHash
        );

      if (!isOwner && !isOriginalAuthor) {
        return json(403, {
          error: "Only the original commenter or site owner can delete this comment."
        });
      }

      target.deleted = true;
      target.message = "";
      target.deleteTokenHash = "";

      await store.setJSON(STORE_KEY, comments);

      return json(200, { success: true });
    }

    return json(405, { error: "Method not allowed." });

  } catch (error) {
    console.error("Community comments function error:", error);

    return json(500, {
      error: "The comments service encountered an internal error."
    });
  }
};
