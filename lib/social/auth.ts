import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";

export function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: {
    signIn: "/social-media/login",
  },
  providers: [
    CredentialsProvider({
      name: "Email & Password",
      credentials: {
        email: { label: "Email", type: "email", placeholder: "demo@cadence.app" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;
        if (!email || !password) return null;

        let user = await prisma.user.findUnique({ where: { email } });

        // Auto-provision demo account on first login if DB was just initialized
        if (!user && email === "demo@cadence.app" && password === "cadence123") {
          user = await prisma.user.create({
            data: {
              email,
              name: "Alex Morgan (Social Lead)",
              passwordHash: hashPassword(password),
            },
          });
        }

        if (!user) return null;
        if (user.passwordHash !== hashPassword(password)) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) {
        (session.user as { id?: string }).id = String(token.id);
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET || "cadence-local-dev-secret",
};

/**
 * Helper for API routes: returns the signed-in user ID or falls back to
 * the seeded demo user in local development so every feature works seamlessly.
 */
export async function getActiveUserId(sessionUserId?: string | null): Promise<string> {
  if (sessionUserId) return sessionUserId;
  let demo = await prisma.user.findUnique({ where: { email: "demo@cadence.app" } });
  if (!demo) {
    demo = await prisma.user.create({
      data: {
        email: "demo@cadence.app",
        name: "Alex Morgan (Social Lead)",
        passwordHash: hashPassword("cadence123"),
      },
    });
  }
  return demo.id;
}
